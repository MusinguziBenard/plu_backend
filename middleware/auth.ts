import { Request, Response, NextFunction } from 'express'
import { verifyToken } from '../utils/jwt'
import { User } from '../models/User'

export interface AuthUser {
  id: string
  name?: string
  role?: string
  phone?: string
  [key: string]: any
}

declare global {
  namespace Express {
    interface Request {
      user?: any // AuthUser shape, set by requireAuth; any keeps per-route AuthRequest types compatible
    }
  }
}

/**
 * requireAuth — verifies the Bearer access token (HS256, JWT_SECRET) and loads the
 * user from the database so deleted accounts and role changes take effect immediately.
 */
export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' })
  }

  try {
    const payload = await verifyToken(authHeader.slice(7), 'access')
    const user = await User.findByPk(payload.sub as string, {
      attributes: ['id', 'name', 'phone', 'role', 'status'],
    })
    if (!user) return res.status(401).json({ error: 'Account no longer exists' })

    if ((user as any).status === 'suspended') {
      return res.status(403).json({ error: 'Account suspended', code: 'ACCOUNT_SUSPENDED' })
    }

    req.user = {
      id: user.id,
      name: user.name,
      phone: user.phone,
      role: user.role || 'user',
      status: (user as any).status || 'active',
    } as AuthUser
    return next()
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' })
  }
}

export default requireAuth
