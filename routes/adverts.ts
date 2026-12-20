// routes/adverts.ts — BUBU banners (admin creates, everyone can view active ones)
import { Router, Request, Response } from 'express'
import { Op } from 'sequelize'
import { requireAuth } from '../middleware/auth'
import { Advert } from '../models/Advert'
import { User } from '../models/User'

const router = Router()

interface AuthRequest extends Request {
  user?: {
    id: string
    name?: string
    role?: string
    user_metadata?: { role?: string }
  }
}

const isAdmin = (req: AuthRequest): boolean => {
  if (!req.user) return false
  return req.user.role === 'admin' || req.user.user_metadata?.role === 'admin'
}

const getParam = (params: any, key: string): string => {
  const value = params[key]
  if (Array.isArray(value)) return String(value[0])
  return String(value || '')
}

/** Helper: is this advert currently live? */
function isCurrentlyLive(ad: Advert): boolean {
  if (!ad.is_active) return false
  const now = new Date()
  if (ad.starts_at && new Date(ad.starts_at) > now) return false
  if (ad.ends_at && new Date(ad.ends_at) < now) return false
  return true
}

// ============================================================
// PUBLIC / AUTHENTICATED — get active BUBU banners
// ============================================================

/**
 * GET /api/adverts
 * Returns currently live adverts, ordered by priority DESC then created_at DESC.
 * Optional query: ?limit=10
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 20, 50)
    const now = new Date()

    const adverts = await Advert.findAll({
      where: {
        is_active: true,
        [Op.and]: [
          { [Op.or]: [{ starts_at: null }, { starts_at: { [Op.lte]: now } }] },
          { [Op.or]: [{ ends_at: null }, { ends_at: { [Op.gte]: now } }] },
        ],
      },
      attributes: [
        'id',
        'title',
        'description',
        'image_url',
        'link_url',
        'action_label',
        'product_type',
        'campaign',
        'priority',
        'starts_at',
        'ends_at',
        'created_at',
      ],
      order: [
        ['priority', 'DESC'],
        ['created_at', 'DESC'],
      ],
      limit,
    })

    return res.json({ adverts, count: adverts.length })
  } catch (error) {
    console.error('Get adverts error:', error)
    return res.status(500).json({ error: 'Failed to fetch adverts' })
  }
})

/**
 * POST /api/adverts/:id/click
 * Increment click counter (fire-and-forget from client)
 */
router.post('/:id/click', async (req: AuthRequest, res: Response) => {
  try {
    const id = getParam(req.params, 'id')
    const ad = await Advert.findByPk(id)
    if (!ad) return res.status(404).json({ error: 'Advert not found' })

    await ad.increment('click_count')
    return res.json({ success: true })
  } catch (error) {
    console.error('Advert click error:', error)
    return res.status(500).json({ error: 'Failed to record click' })
  }
})

/**
 * POST /api/adverts/:id/impression
 * Increment impression counter
 */
router.post('/:id/impression', async (req: AuthRequest, res: Response) => {
  try {
    const id = getParam(req.params, 'id')
    const ad = await Advert.findByPk(id)
    if (!ad) return res.status(404).json({ error: 'Advert not found' })

    await ad.increment('impression_count')
    return res.json({ success: true })
  } catch (error) {
    console.error('Advert impression error:', error)
    return res.status(500).json({ error: 'Failed to record impression' })
  }
})

// ============================================================
// ADMIN ONLY — CRUD
// ============================================================

router.use(requireAuth)

/**
 * GET /api/adverts/admin/all
 * Admin: list all adverts (including inactive / scheduled)
 */
router.get('/admin/all', async (req: AuthRequest, res: Response) => {
  try {
    if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' })

    const page = Math.max(1, Number(req.query.page) || 1)
    const limit = Math.min(Number(req.query.limit) || 30, 100)

    const { count, rows } = await Advert.findAndCountAll({
      include: [
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'name'],
        },
      ],
      order: [
        ['priority', 'DESC'],
        ['created_at', 'DESC'],
      ],
      limit,
      offset: (page - 1) * limit,
    })

    return res.json({
      adverts: rows,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    })
  } catch (error) {
    console.error('Admin list adverts error:', error)
    return res.status(500).json({ error: 'Failed to list adverts', details: (error as Error).message })
  }
})

/**
 * POST /api/adverts
 * Admin: create a new BUBU banner
 */
router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    if (!isAdmin(req) || !req.user) return res.status(403).json({ error: 'Admin only' })

    const {
      title,
      description,
      image_url,
      link_url,
      action_label,
      product_type = 'product',
      priority = 0,
      starts_at,
      ends_at,
      is_active = true,
    } = req.body

    if (!title || typeof title !== 'string' || title.trim().length < 2) {
      return res.status(400).json({ error: 'title is required (min 2 chars)' })
    }
    if (!image_url || typeof image_url !== 'string') {
      return res.status(400).json({ error: 'image_url is required' })
    }

    const validTypes = ['app', 'software', 'product', 'service', 'other']
    if (!validTypes.includes(product_type)) {
      return res.status(400).json({ error: `product_type must be one of: ${validTypes.join(', ')}` })
    }

    const advert = await Advert.create({
      title: title.trim(),
      description: description?.trim() || null,
      image_url,
      link_url: link_url?.trim() || null,
      action_label: action_label?.trim() || null,
      product_type,
      campaign: 'BUBU',
      priority: Number(priority) || 0,
      starts_at: starts_at ? new Date(starts_at) : null,
      ends_at: ends_at ? new Date(ends_at) : null,
      is_active: Boolean(is_active),
      created_by: req.user.id,
    })

    const io = req.app.get('io')
    if (io) {
      const payload = {
        advert: advert.toJSON(),
        timestamp: Date.now(),
      }
      // Broadcast to everyone so feed can show the new banner immediately
      io.emit('advert_created', payload)
      io.to('admins').emit('admin_advert_created', payload)
    }

    return res.status(201).json({ success: true, advert })
  } catch (error) {
    console.error('Create advert error:', error)
    return res.status(500).json({ error: 'Failed to create advert', details: (error as Error).message })
  }
})

/**
 * PATCH /api/adverts/:id
 * Admin: update an advert
 */
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  try {
    if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' })

    const id = getParam(req.params, 'id')
    const advert = await Advert.findByPk(id)
    if (!advert) return res.status(404).json({ error: 'Advert not found' })

    const allowed = [
      'title',
      'description',
      'image_url',
      'link_url',
      'action_label',
      'product_type',
      'priority',
      'starts_at',
      'ends_at',
      'is_active',
    ] as const

    const updates: Record<string, any> = {}
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key]
      }
    }

    if (updates.product_type) {
      const validTypes = ['app', 'software', 'product', 'service', 'other']
      if (!validTypes.includes(updates.product_type)) {
        return res.status(400).json({ error: `product_type must be one of: ${validTypes.join(', ')}` })
      }
    }

    if (updates.starts_at) updates.starts_at = new Date(updates.starts_at)
    if (updates.ends_at) updates.ends_at = new Date(updates.ends_at)
    if (updates.priority !== undefined) updates.priority = Number(updates.priority) || 0
    if (updates.is_active !== undefined) updates.is_active = Boolean(updates.is_active)

    await advert.update(updates)
    await advert.reload()

    const io = req.app.get('io')
    if (io) {
      const payload = {
        advert: advert.toJSON(),
        timestamp: Date.now(),
      }
      io.emit('advert_updated', payload)
      io.to('admins').emit('admin_advert_updated', payload)
    }

    return res.json({ success: true, advert })
  } catch (error) {
    console.error('Update advert error:', error)
    return res.status(500).json({ error: 'Failed to update advert', details: (error as Error).message })
  }
})

/**
 * DELETE /api/adverts/:id
 * Admin: permanently delete an advert
 */
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' })

    const id = getParam(req.params, 'id')
    const advert = await Advert.findByPk(id)
    if (!advert) return res.status(404).json({ error: 'Advert not found' })

    await advert.destroy()

    const io = req.app.get('io')
    if (io) {
      const payload = { advertId: id, timestamp: Date.now() }
      io.emit('advert_deleted', payload)
      io.to('admins').emit('admin_advert_deleted', payload)
    }

    return res.json({ success: true, message: 'Advert deleted' })
  } catch (error) {
    console.error('Delete advert error:', error)
    return res.status(500).json({ error: 'Failed to delete advert', details: (error as Error).message })
  }
})

export default router
