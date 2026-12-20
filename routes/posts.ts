// // routes/posts.ts (updated)
// import { Router } from 'express'
// import { requireAuth } from '../middleware/auth'
// import { Post } from '../models/Post'
// import { PostLike } from '../models/PostLike'
// import { PostView } from '../models/PostView'
// import { pushService } from '../services/expoPushNotification'
// import { Op } from 'sequelize'
import { isStorageKey, signKey } from '../utils/mediaUrl'

// const router = Router()

// // =================================
// // 1. PUBLIC ROUTES
// // =================================
// router.get('/feed', async (req, res) => {
//   const { page = 1, limit = 20 } = req.query
//   const offset = (Number(page) - 1) * Number(limit)
  
//   const posts = await Post.findAll({
//     where: { status: 'posted' },
//     include: [{ 
//       model: require('../models/User').User, 
//       attributes: ['name', 'avatar_url', 'location'] 
//     }],
//     order: [['created_at', 'DESC']],
//     limit: Number(limit),
//     offset
//   })
//   res.json(posts)
// })

// // Add this after your existing routes, before the protectedRouter
// router.get('/:id/poll', async (req, res) => {
//   try {
//     const postId = req.params.id
//     const Poll = require('../models/Poll').Poll
//     const PollOption = require('../models/PollOption').PollOption
    
//     const poll = await Poll.findOne({
//       where: { post_id: postId, is_active: true },
//       include: [{ model: PollOption }]
//     })
    
//     if (!poll) {
//       return res.json({ hasPoll: false })
//     }
    
//     res.json({ hasPoll: true, poll })
//   } catch (error) {
//     console.error('Error fetching poll:', error)
//     res.status(500).json({ error: 'Failed to fetch poll' })
//   }
// })


// router.get('/:id', async (req, res) => {
//   const post = await Post.findByPk(req.params.id, {
//     include: [{ 
//       model: require('../models/User').User, 
//       attributes: ['name', 'avatar_url', 'location'] 
//     }]
//   })
  
//   if (!post) {
//     return res.status(404).json({ error: 'Post not found' })
//   }
  
//   res.json(post)
// })

// router.get('/:id/likes', async (req, res) => {
//   try {
//     const count = await PostLike.count({ where: { post_id: req.params.id } })
//     res.json({ post_id: req.params.id, likes: count })
//   } catch (err) {
//     console.error('Likes error:', err)
//     res.status(500).json({ error: 'Server error' })
//   }
// })

// // Track view
// router.post('/:id/view', async (req, res) => {
//   try {
//     const postId = req.params.id
//     const userId = req.user?.id
    
//     await Post.increment('views_count', { where: { id: postId } })
    
//     if (userId) {
//       await PostView.create({
//         user_id: userId,
//         post_id: postId,
//         viewed_at: new Date()
//       })
//     }
    
//     res.json({ success: true })
//   } catch (err) {
//     console.error('View tracking error:', err)
//     res.status(500).json({ error: 'Server error' })
//   }
// })

// // =================================
// // 2. PROTECTED ROUTES
// // =================================
// const protectedRouter = Router()
// protectedRouter.use(requireAuth)

// protectedRouter.post('/create', async (req: any, res) => {
//   const { title, description, media_url, media_type, category } = req.body
//   const userId = req.user.id

//   if (!title || !media_url || !category) {
//     return res.status(400).json({ error: 'Title, media, and category required' })
//   }

//   const validCategories = ['entertainment', 'community', 'service', 'poster', 'news', 'rally']
//   if (!validCategories.includes(category)) {
//     return res.status(400).json({ error: 'Invalid category' })
//   }

//   const post = await Post.create({
//     user_id: userId,
//     title,
//     description: description || '',
//     video_url: media_type === 'video' ? media_url : null,
//     photo_url: media_type !== 'video' ? media_url : null,
//     status: 'pending',
//     category,
//   })

//   // Notify admins about new post
//   const admins = await require('../models/User').User.findAll({
//     where: { role: 'admin' }
//   })
  
//   for (const admin of admins) {
//     await pushService.createAndSend(
//       admin.id,
//       'new_post',
//       post.id,
//       'New Post Needs Review',
//       `${req.user.name || 'A user'} submitted: "${title.substring(0, 50)}"`,
//       media_url,
//       { postId: post.id, action: 'review' }
//     )
//   }

//   res.json({
//     success: true,
//     message: 'Post submitted!',
//     post: { id: post.id, title: post.title, status: post.status }
//   })
// })

// // ADMIN ROUTES
// const isAdmin = (req: any) => 
//   req.user.role === 'admin' || req.user.user_metadata?.role === 'admin'

// protectedRouter.post('/approve/:id', async (req: any, res) => {
//   if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' })
  
//   const post = await Post.findByPk(req.params.id, {
//     include: [{ model: require('../models/User').User }]
//   })
  
//   if (!post) return res.status(404).json({ error: 'Not found' })
  
//   post.status = 'posted'
//   await post.save()
  
//   // Notify post owner
//   await pushService.createAndSend(
//     post.user_id,
//     'post_approved',
//     post.id,
//     'Your Post is Live! 🎉',
//     `"${post.title}" has been approved and is now visible to everyone`,
//     post.photo_url || undefined,
//     { postId: post.id, action: 'view' }
//   )
  
//   res.json({ success: true, message: 'LIVE!' })
// })

// protectedRouter.post('/reject/:id', async (req: any, res) => {
//   if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' })
  
//   const { reason } = req.body
//   const post = await Post.findByPk(req.params.id)
  
//   if (!post) return res.status(404).json({ error: 'Not found' })
  
//   post.status = 'rejected'
//   await post.save()
  
//   // Notify post owner
//   await pushService.createAndSend(
//     post.user_id,
//     'post_rejected',
//     post.id,
//     'Post Not Approved',
//     reason || 'Your post was not approved. Please check the guidelines and try again.',
//     undefined,
//     { postId: post.id }
//   )
  
//   res.json({ success: true, message: 'Rejected' })
// })

// protectedRouter.delete('/admin/delete/:id', async (req: any, res) => {
//   if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' })
//   const post = await Post.findByPk(req.params.id)
//   if (!post) return res.status(404).json({ error: 'Not found' })
//   await post.destroy()
//   res.json({ success: true })
// })

// protectedRouter.get('/admin/pending', async (req: any, res) => {
//   if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' })
//   const posts = await Post.findAll({
//     where: { status: 'pending' },
//     include: [{ model: require('../models/User').User, attributes: ['name', 'phone'] }],
//     order: [['created_at', 'DESC']]
//   })
//   res.json(posts)
// })

// protectedRouter.patch('/update/:id', async (req: any, res) => {
//   if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' })
  
//   const { title, category, media_url, description } = req.body
//   const post = await Post.findByPk(req.params.id)
//   if (!post) return res.status(404).json({ error: 'Not found' })

//   if (title !== undefined) post.title = title
//   if (category !== undefined) post.category = category
//   if (media_url !== undefined) post.photo_url = media_url
//   if (description !== undefined) post.description = description

//   await post.save()
//   res.json({ success: true })
// })

// router.use(protectedRouter)

// export default router


// routes/posts.ts - WITH BROADCAST NOTIFICATIONS ON POST APPROVAL
import { Router } from 'express'
import { requireAuth } from '../middleware/auth'
import { Post } from '../models/Post'
import { PostLike } from '../models/PostLike'
import { PostView } from '../models/PostView'
import { pushService } from '../services/expoPushNotification'
import { Op } from 'sequelize'

const router = Router()

// ============ HELPER: BROADCAST TO ALL USERS ============
async function broadcastToAllUsers(
  io: any,
  post: any,
  user: any,
  excludeUserId?: string
) {
  try {
    const { User: UserModel } = require('../models/User');
    const { Notification } = require('../models/Notification');
    const { UserPushToken } = require('../models/UserPushToken');
    
    const broadcastMessage = `${user?.name || 'Someone'} just posted: "${post.title.substring(0, 50)}"`;
    
    console.log(`📢 Broadcasting new post to all users: ${post.id}`);
    
    if (io) {
      // Socket broadcast to all connected users
      io.emit('new_post_broadcast', {
        postId: post.id,
        postTitle: post.title,
        postPhoto: post.photo_url,
        userName: user?.name || 'Someone',
        message: broadcastMessage,
        timestamp: Date.now()
      });
    }
    
    // Create in-app notifications for all users (except post owner)
    const allUsers = await UserModel.findAll({
      where: excludeUserId ? { id: { [Op.ne]: excludeUserId } } : {},
      attributes: ['id']
    });
    
    if (allUsers.length > 0) {
      const notificationTemplate = {
        type: 'new_post_broadcast',
        reference_id: post.id,
        title: 'New Post Alert',
        message: broadcastMessage,
        read: false,
        push_sent: false,
        data: JSON.stringify({
          postId: post.id,
          postTitle: post.title,
          postPhoto: post.photo_url,
          userName: user?.name,
          action: 'view_post'
        })
      };
      
      const batchSize = 100;
      for (let i = 0; i < allUsers.length; i += batchSize) {
        const batch = allUsers.slice(i, i + batchSize);
        const notificationBatch = batch.map((u: any) => ({
          user_id: u.id,
          ...notificationTemplate
        }));
        await Notification.bulkCreate(notificationBatch, { ignoreDuplicates: true });
      }
      console.log(`📝 Created ${allUsers.length} in-app notifications for new post`);
    }
    
    // Send push notifications to all users
    const activeTokens = await UserPushToken.findAll({
      where: { is_active: true },
      include: [{ model: UserModel, attributes: ['id'] }]
    });
    
    const tokensToSend = excludeUserId
      ? activeTokens.filter((token: any) => token.user_id !== excludeUserId)
      : activeTokens;
    
    if (tokensToSend.length > 0) {
      console.log(`📱 Sending push to ${tokensToSend.length} users for new post`);
      for (const token of tokensToSend) {
        pushService.sendPushNotification(
          token.expo_push_token,
          'New Post Alert',
          broadcastMessage,
          { postId: post.id, screen: 'Feed', type: 'new_post' }
        ).catch(err => console.error('Push failed:', err.message));
      }
    }
  } catch (error) {
    console.error('Broadcast error:', error);
  }
}
// ============ END HELPER ============

// =================================
// 1. PUBLIC ROUTES
// =================================
// ULTRA SIMPLE PUBLIC FEED
// NOTE: must stay above any '/:id' route, or Express treats "public-feed" as an id
router.get('/public-feed', async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const offset = (Number(page) - 1) * Number(limit);

  try {
    const posts = await Post.findAll({
      where: { status: 'posted' },
      order: [['created_at', 'DESC']],
      limit: Number(limit),
      offset: offset
    });
    res.json(posts);
  } catch (error: any) {
    console.error('Public feed error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

router.get('/feed', async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query
    const offset = (Number(page) - 1) * Number(limit)

    const posts = await Post.findAll({
      where: { status: 'posted' },
      include: [{
        model: require('../models/User').User,
        attributes: ['id', 'name', 'avatar_url', 'location']
      }],
      order: [['created_at', 'DESC']],
      limit: Number(limit),
      offset
    })
    res.json(posts)
  } catch (error: any) {
    console.error('Feed error:', error.message)
    res.status(500).json({ error: 'Failed to load feed' })
  }
})

// Get poll for a post
router.get('/:id/poll', async (req, res) => {
  try {
    const postId = req.params.id
    const Poll = require('../models/Poll').Poll
    const PollOption = require('../models/PollOption').PollOption
    
    const poll = await Poll.findOne({
      where: { post_id: postId, is_active: true },
      include: [{ model: PollOption }]
    })
    
    if (!poll) {
      return res.json({ hasPoll: false })
    }
    
    res.json({ hasPoll: true, poll })
  } catch (error) {
    console.error('Error fetching poll:', error)
    res.status(500).json({ error: 'Failed to fetch poll' })
  }
})

// Get single post
router.get('/:id', async (req, res) => {
  const post = await Post.findByPk(req.params.id, {
    include: [{ 
      model: require('../models/User').User, 
      attributes: ['name', 'avatar_url', 'location'] 
    }]
  })
  
  if (!post) {
    return res.status(404).json({ error: 'Post not found' })
  }
  
  res.json(post)
})

// Get post likes count
router.get('/:id/likes', async (req, res) => {
  try {
    const count = await PostLike.count({ where: { post_id: req.params.id } })
    res.json({ post_id: req.params.id, likes: count })
  } catch (err) {
    console.error('Likes error:', err)
    res.status(500).json({ error: 'Server error' })
  }
})

// Track view
router.post('/:id/view', async (req, res) => {
  try {
    const postId = req.params.id
    const userId = req.user?.id
    
    await Post.increment('views_count', { where: { id: postId } })
    
    if (userId) {
      await PostView.create({
        user_id: userId,
        post_id: postId,
        viewed_at: new Date()
      })
    }
    
    const io = req.app.get('io')
    if (io) {
      io.to(`post:${postId}`).emit('view_count_updated', {
        postId,
        viewsCount: (await Post.findByPk(postId, { attributes: ['views_count'] }))?.views_count || 0,
        timestamp: Date.now()
      })
    }
    
    res.json({ success: true })
  } catch (err) {
    console.error('View tracking error:', err)
    res.status(500).json({ error: 'Server error' })
  }
})

// 2. PROTECTED ROUTES
// =================================
const protectedRouter = Router()
protectedRouter.use(requireAuth)

// Create post
protectedRouter.post('/create', async (req: any, res) => {
  const { title, description, media_url, media_type, category } = req.body
  const userId = req.user.id

  if (!title || !media_url || !category) {
    return res.status(400).json({ error: 'Title, media, and category required' })
  }

  const validCategories = ['entertainment', 'community', 'service', 'poster', 'news', 'rally']
  if (!validCategories.includes(category)) {
    return res.status(400).json({ error: 'Invalid category' })
  }

  const post = await Post.create({
    user_id: userId,
    title,
    description: description || '',
    video_url: media_type === 'video' ? media_url : null,
    photo_url: media_type !== 'video' ? media_url : null,
    status: 'pending',
    category,
  })

  const admins = await require('../models/User').User.findAll({
    where: { role: 'admin' }
  })
  
  for (const admin of admins) {
    await pushService.createAndSend(
      admin.id,
      'new_post',
      post.id,
      'New Post Needs Review',
      `${req.user.name || 'A user'} submitted: "${title.substring(0, 50)}"`,
      isStorageKey(media_url) ? await signKey(media_url).catch(() => undefined) : media_url,
      { postId: post.id, action: 'review' }
    )
  }

  const io = req.app.get('io')
  if (io) {
    io.to('admins').emit('new_post_submitted', {
      postId: post.id,
      title,
      userId,
      timestamp: Date.now()
    })
    io.to(`user:${userId}`).emit('post_created', {
      postId: post.id,
      title,
      message: 'Post submitted for review',
      timestamp: Date.now()
    })
  }

  res.json({
    success: true,
    message: 'Post submitted!',
    post: { id: post.id, title: post.title, status: post.status }
  })
})

// ADMIN ROUTES
const isAdmin = (req: any) => 
  req.user.role === 'admin' || req.user.user_metadata?.role === 'admin'

// Approve post - UPDATED WITH BROADCAST TO ALL USERS
protectedRouter.post('/approve/:id', async (req: any, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' })
  
  const post = await Post.findByPk(req.params.id, {
    include: [{ model: require('../models/User').User }]
  })
  
  if (!post) return res.status(404).json({ error: 'Not found' })
  
  post.status = 'posted'
  await post.save()
  
  const postOwner = post.user;
  const io = req.app.get('io')
  
  // 1. Notify post owner (original code)
  await pushService.createAndSend(
    post.user_id,
    'post_approved',
    post.id,
    'Your Post is Live!',
    `"${post.title}" has been approved and is now visible to everyone`,
    post.photo_url || undefined,
    { postId: post.id, action: 'view' }
  )
  
  // 2. BROADCAST TO ALL OTHER USERS (NEW FEATURE)
  await broadcastToAllUsers(io, post, postOwner, post.user_id);
  
  // 3. Socket.IO updates (original code)
  if (io) {
    io.emit('feed_new_post', { post: post.toJSON(), timestamp: Date.now() })
    io.to(`user:${post.user_id}`).emit('post_approved', {
      postId: post.id,
      title: post.title,
      message: 'Your post is now live!',
      timestamp: Date.now()
    })
    io.to('admins').emit('post_moderated', {
      postId: post.id,
      action: 'approved',
      timestamp: Date.now()
    })
  }
  
  res.json({ 
    success: true, 
    message: 'Post approved and broadcasted to all users!' 
  })
})

// Reject post
protectedRouter.post('/reject/:id', async (req: any, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' })
  
  const { reason } = req.body
  const post = await Post.findByPk(req.params.id)
  
  if (!post) return res.status(404).json({ error: 'Not found' })
  
  post.status = 'rejected'
  await post.save()
  
  await pushService.createAndSend(
    post.user_id,
    'post_rejected',
    post.id,
    'Post Not Approved',
    reason || 'Your post was not approved. Please check the guidelines and try again.',
    undefined,
    { postId: post.id }
  )
  
  const io = req.app.get('io')
  if (io) {
    io.to(`user:${post.user_id}`).emit('post_rejected', {
      postId: post.id,
      reason: reason || 'Not specified',
      timestamp: Date.now()
    })
  }
  
  res.json({ success: true, message: 'Rejected' })
})

// Admin delete post
protectedRouter.delete('/admin/delete/:id', async (req: any, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' })
  
  const post = await Post.findByPk(req.params.id)
  if (!post) return res.status(404).json({ error: 'Not found' })
  
  const postId = post.id
  const postUserId = post.user_id
  await post.destroy()
  
  const io = req.app.get('io')
  if (io) {
    io.to(`post:${postId}`).emit('post_removed', { postId, timestamp: Date.now() })
    io.to(`user:${postUserId}`).emit('post_deleted_admin', {
      postId,
      message: 'Your post was removed by admin',
      timestamp: Date.now()
    })
  }
  
  res.json({ success: true })
})

// Get pending posts
protectedRouter.get('/admin/pending', async (req: any, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' })
  const posts = await Post.findAll({
    where: { status: 'pending' },
    include: [{ model: require('../models/User').User, attributes: ['name', 'phone'] }],
    order: [['created_at', 'DESC']]
  })
  res.json(posts)
})

// Update post
protectedRouter.patch('/update/:id', async (req: any, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: 'Admin only' })
  
  const { title, category, media_url, description } = req.body
  const post = await Post.findByPk(req.params.id)
  if (!post) return res.status(404).json({ error: 'Not found' })

  if (title !== undefined) post.title = title
  if (category !== undefined) post.category = category
  if (media_url !== undefined) post.photo_url = media_url
  if (description !== undefined) post.description = description

  await post.save()
  
  const io = req.app.get('io')
  if (io) {
    io.to(`post:${post.id}`).emit('post_updated', {
      postId: post.id,
      type: 'content_update',
      timestamp: Date.now()
    })
  }
  
  res.json({ success: true })
})

router.use(protectedRouter)

export default router