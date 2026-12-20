// routes/upload.ts — Neon Object Storage (private bucket + presigned URLs)
import { Router, Request, Response, NextFunction } from 'express'
import multer from 'multer'
import { requireAuth } from '../middleware/auth'
import { User } from '../models/User'
import { uploadBuffer, getPresignedUrl, deleteObject } from '../utils/s3'
import { isStorageKey, signKey } from '../utils/mediaUrl'

const router = Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(new Error('Only image files are allowed'))
      return
    }
    cb(null, true)
  },
})

// Post media: photos and videos, up to 60MB (memory storage — keep an eye on RAM on small plans)
const uploadMediaFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 60 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/') && !file.mimetype.startsWith('video/')) {
      cb(new Error('Only image or video files are allowed'))
      return
    }
    cb(null, true)
  },
})

interface AuthRequest extends Request {
  user?: {
    id: string
    name?: string
    role?: string
  }
  file?: Express.Multer.File
}

/**
 * POST /upload/avatar
 * Uploads image to Neon Object Storage (private), stores the object KEY in users.avatar_url,
 * and returns a short-lived presigned URL the client can use immediately.
 */
router.post(
  '/avatar',
  requireAuth,
  upload.single('avatar'),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' })
      }
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' })
      }

      const userId = req.user.id

      // Optional: delete previous avatar if we stored a key (starts with uploads/ or similar)
      const existing = await User.findByPk(userId, { attributes: ['avatar_url'] })
      if (existing?.avatar_url && !existing.avatar_url.startsWith('http')) {
        try {
          await deleteObject(existing.avatar_url)
        } catch (e) {
          console.warn('Could not delete old avatar key:', existing.avatar_url)
        }
      }

      const { key } = await uploadBuffer(req.file.buffer, {
        folder: 'avatars',
        filename: req.file.originalname || 'avatar.jpg',
        contentType: req.file.mimetype,
        userId,
      })

      // Store the KEY (not a permanent public URL) in the database
      await User.update({ avatar_url: key }, { where: { id: userId } })

      // Give the client a temporary URL so the image can be shown right away
      const signedUrl = await getPresignedUrl(key, 3600) // 1 hour

      const user = await User.findByPk(userId, {
        attributes: ['id', 'name', 'avatar_url'],
      })

      // Socket.IO events
      const io = req.app.get('io')
      if (io && user) {
        io.to(`user:${userId}`).emit('avatar_updated', {
          userId,
          avatarUrl: signedUrl, // temporary
          avatarKey: key,
          timestamp: Date.now(),
        })
        io.to('admins').emit('user_avatar_updated', {
          userId,
          userName: user.name,
          avatarUrl: signedUrl,
          timestamp: Date.now(),
        })
      }

      return res.json({
        success: true,
        key, // store this long-term
        url: signedUrl, // use this for immediate display (expires)
        expiresIn: 3600,
      })
    } catch (error) {
      console.error('Avatar upload error:', error)
      return res.status(500).json({
        error: 'Upload failed',
        details: (error as Error).message,
      })
    }
  }
)

/**
 * POST /upload/media
 * Upload post images to Neon Object Storage (private).
 * Returns { key, url, expiresIn }. Store `key` in posts.photo_url.
 */
router.post(
  '/media',
  requireAuth,
  uploadMediaFile.single('file'),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' })
      }
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' })
      }

      const userId = req.user.id
      const { key } = await uploadBuffer(req.file.buffer, {
        folder: 'uploads',
        filename: req.file.originalname || 'media.jpg',
        contentType: req.file.mimetype,
        userId,
      })

      const signedUrl = await getPresignedUrl(key, 3600)

      return res.json({
        success: true,
        key,
        url: signedUrl,
        expiresIn: 3600,
      })
    } catch (error) {
      console.error('Media upload error:', error)
      return res.status(500).json({
        error: 'Upload failed',
        details: (error as Error).message,
      })
    }
  }
)

/**
 * GET /upload/signed-url?key=avatars/userid/xxx.jpg
 * Returns a fresh presigned GET URL for any private object the caller is allowed to see.
 * In production you should also check ownership / permissions against the DB.
 */
router.get('/signed-url', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const key = req.query.key as string
    if (!key) {
      return res.status(400).json({ error: 'key query parameter is required' })
    }

    // Basic safety: only allow keys under avatars/ or uploads/
    if (!isStorageKey(key)) {
      return res.status(403).json({ error: 'Invalid key' })
    }

    const expiresIn = Math.min(Number(req.query.expires) || 3600, 86400)
    const url = await getPresignedUrl(key, expiresIn)

    return res.json({ success: true, url, expiresIn })
  } catch (error) {
    console.error('Signed URL error:', error)
    return res.status(500).json({
      error: 'Could not generate signed URL',
      details: (error as Error).message,
    })
  }
})

/**
 * GET /upload/file?key=uploads/<user>/<uuid>.jpg   (PUBLIC)
 * 302-redirects to a presigned URL. Lets <Image source={{ uri }}> work with just a storage key,
 * e.g. for responses cached on a device before signing existed. Keys are unguessable UUID paths and
 * the feed is public anyway; only upload prefixes are served.
 */
router.get('/file', async (req: Request, res: Response) => {
  try {
    const key = String(req.query.key || '').replace(/^\/+/, '')
    if (!key || key.includes('..') || !isStorageKey(key)) {
      return res.status(400).json({ error: 'Invalid key' })
    }
    const url = await signKey(key)
    res.set('Cache-Control', 'public, max-age=3600')
    return res.redirect(302, url)
  } catch (error) {
    console.error('File redirect error:', error)
    return res.status(500).json({ error: 'Could not resolve file' })
  }
})

// Multer error handler
router.use((err: any, _req: Request, res: Response, next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large (avatars max 10MB, post media max 60MB).' })
    }
    return res.status(400).json({ error: err.message })
  }
  if (err.message === 'Only image files are allowed' || err.message === 'Only image or video files are allowed') {
    return res.status(400).json({ error: err.message })
  }
  next(err)
})

export default router
