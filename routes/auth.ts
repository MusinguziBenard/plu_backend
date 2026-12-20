// routes/auth.ts — phone + password auth, bcrypt + JWT (no external auth provider)
import { Router, Request, Response } from 'express'
import bcrypt from 'bcryptjs'
import { UniqueConstraintError } from 'sequelize'
import { User } from '../models/User'
import { requireAuth } from '../middleware/auth'
import { deleteUserCascade } from '../utils/deleteUser'
import { signAccessToken, signRefreshToken, verifyToken } from '../utils/jwt'

const router = Router()

const BCRYPT_ROUNDS = 10
const MIN_PASSWORD_LENGTH = 8
// Used to keep login timing the same whether or not the phone exists
const DUMMY_HASH = bcrypt.hashSync('plu-dummy-password', BCRYPT_ROUNDS)

// ---- Simple in-memory brute-force protection (per IP + phone) ----
// Note: resets on restart and is per-process. Use Redis if you run multiple instances.
const MAX_FAILS = 10
const WINDOW_MS = 15 * 60 * 1000
const failures = new Map<string, { count: number; resetAt: number }>()

function limiterKey(req: Request, phone: string) {
  return `${req.ip}|${phone}`
}
function isLocked(key: string) {
  const f = failures.get(key)
  if (!f) return false
  if (Date.now() > f.resetAt) {
    failures.delete(key)
    return false
  }
  return f.count >= MAX_FAILS
}
function recordFailure(key: string) {
  const f = failures.get(key)
  if (!f || Date.now() > f.resetAt) {
    failures.set(key, { count: 1, resetAt: Date.now() + WINDOW_MS })
  } else {
    f.count++
  }
}

const cleanPhone = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

async function issueTokens(user: { id: string; role?: string }) {
  return {
    token: await signAccessToken(user),
    refreshToken: await signRefreshToken(user),
  }
}

// JOIN — Register new user
router.post('/join', async (req: Request, res: Response) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
  const phone = cleanPhone(req.body?.phone)
  const password = req.body?.password

  if (!name || !phone || !password || typeof password !== 'string') {
    return res.status(400).json({ error: 'Name, phone, and password required' })
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return res
      .status(400)
      .json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` })
  }

  try {
    const existing = await User.findOne({ where: { phone } })
    if (existing) {
      return res.status(400).json({ error: 'Phone already registered' })
    }

    const password_hash = await bcrypt.hash(password, BCRYPT_ROUNDS)
    const user = await User.create({ name, phone, password_hash, role: 'user' })
    const tokens = await issueTokens(user)

    const io = req.app.get('io')
    if (io) {
      const userData = { userId: user.id, name, phone, timestamp: Date.now() }
      io.to('admins').emit('user_registered', userData)
      io.to(`user:${user.id}`).emit('welcome', {
        ...userData,
        message: 'Welcome to PLU! Your account has been created.',
      })
    }

    return res.json({
      success: true,
      message: 'Welcome to PLU! You can now log in.',
      ...tokens,
      user: { id: user.id, name, phone, role: 'user' },
    })
  } catch (err: any) {
    if (err instanceof UniqueConstraintError) {
      return res.status(400).json({ error: 'Phone already registered' })
    }
    console.error('Join error:', err)
    return res.status(500).json({ error: 'Failed to register' })
  }
})

// LOGIN — phone + password
router.post('/login', async (req: Request, res: Response) => {
  const phone = cleanPhone(req.body?.phone)
  const password = req.body?.password

  if (!phone || !password || typeof password !== 'string') {
    return res.status(400).json({ error: 'Phone and password required' })
  }

  const key = limiterKey(req, phone)
  if (isLocked(key)) {
    return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' })
  }

  try {
    const user = await User.scope('withPassword').findOne({ where: { phone } })
    // Always run a compare so response time doesn't reveal whether the phone exists
    const ok = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH)

    if (!user || !user.password_hash || !ok) {
      recordFailure(key)
      return res.status(401).json({ error: 'Invalid phone or password' })
    }

    if ((user as any).status === 'suspended') {
      return res.status(403).json({ error: 'Account suspended', code: 'ACCOUNT_SUSPENDED' })
    }

    failures.delete(key)

    const userInfo = {
      id: user.id,
      name: user.name,
      phone: user.phone,
      role: user.role || 'user',
      status: (user as any).status || 'active',
    }

    const io = req.app.get('io')
    if (io) {
      const loginData = { userId: userInfo.id, ...userInfo, timestamp: Date.now() }
      if (userInfo.role === 'admin') io.to('admins').emit('admin_logged_in', loginData)
      io.to(`user:${userInfo.id}`).emit('login_success', {
        ...loginData,
        message: 'Login successful',
      })
    }

    return res.json({ success: true, ...(await issueTokens(userInfo)), user: userInfo })
  } catch (err: any) {
    console.error('Login error:', err)
    return res.status(500).json({ error: 'Failed to login' })
  }
})

// LOGOUT — tokens are stateless; the client discards them. Emits a socket event if a valid token is sent.
router.post('/logout', async (req: Request, res: Response) => {
  try {
    const header = req.headers.authorization
    if (header?.startsWith('Bearer ')) {
      try {
        const payload = await verifyToken(header.slice(7), 'access')
        const io = req.app.get('io')
        if (io) {
          io.to(`user:${payload.sub}`).emit('logged_out', {
            userId: payload.sub,
            message: 'You have been logged out',
            timestamp: Date.now(),
          })
        }
      } catch {
        /* expired token — still fine to log out */
      }
    }
    return res.json({ success: true, message: 'Logged out successfully' })
  } catch (err: any) {
    console.error('Logout error:', err)
    return res.status(500).json({ error: 'Failed to logout' })
  }
})

// REFRESH — exchange a refresh token for a new access + refresh token
router.post('/refresh', async (req: Request, res: Response) => {
  const refreshToken = req.body?.refreshToken
  if (!refreshToken || typeof refreshToken !== 'string') {
    return res.status(400).json({ error: 'refreshToken required' })
  }
  try {
    const payload = await verifyToken(refreshToken, 'refresh')
    const user = await User.findByPk(payload.sub as string, { attributes: ['id', 'role', 'status'] })
    if (!user) return res.status(401).json({ error: 'Account no longer exists' })
    if ((user as any).status === 'suspended') {
      return res.status(403).json({ error: 'Account suspended', code: 'ACCOUNT_SUSPENDED' })
    }
    return res.json({ success: true, ...(await issueTokens(user)) })
  } catch {
    return res.status(401).json({ error: 'Session expired, please login again' })
  }
})

// GET CURRENT USER
router.get('/me', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: ['id', 'name', 'phone', 'avatar_url', 'role', 'followers_count', 'following_count'],
    })
    if (!user) return res.status(404).json({ error: 'User not found' })
    return res.json({
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        role: user.role || 'user',
        avatar_url: user.avatar_url,
        followers_count: user.followers_count || 0,
        following_count: user.following_count || 0,
      },
    })
  } catch (err: any) {
    console.error('Get user error:', err)
    return res.status(500).json({ error: 'Failed to get user' })
  }
})

// CHANGE PASSWORD
router.post('/change-password', requireAuth, async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body || {}
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    return res.status(400).json({ error: 'currentPassword and newPassword required' })
  }
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return res
      .status(400)
      .json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` })
  }
  try {
    const user = await User.scope('withPassword').findByPk(req.user.id)
    if (!user || !user.password_hash || !(await bcrypt.compare(currentPassword, user.password_hash))) {
      return res.status(401).json({ error: 'Current password is incorrect' })
    }
    user.password_hash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS)
    await user.save()
    return res.json({ success: true, message: 'Password updated' })
  } catch (err: any) {
    console.error('Change password error:', err)
    return res.status(500).json({ error: 'Failed to change password' })
  }
})

// DELETE ACCOUNT
router.delete('/delete-account', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user.id
    await deleteUserCascade(userId)

    const io = req.app.get('io')
    if (io) {
      io.to('admins').emit('user_deleted_account', { userId, timestamp: Date.now() })
    }
    return res.json({ success: true, message: 'Account deleted successfully' })
  } catch (err: any) {
    console.error('Delete account error:', err)
    return res.status(500).json({ error: 'Failed to delete account' })
  }
})

export default router
