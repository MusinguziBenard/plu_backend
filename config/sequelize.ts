import { Sequelize } from 'sequelize-typescript'
import { User } from '../models/User'
import { Post } from '../models/Post'
import { PostLike } from '../models/PostLike'
import { Comment } from '../models/Comment'
import { CommentLike } from '../models/CommentLike'
import { PostView } from '../models/PostView'
import { Notification } from '../models/Notification'
import { UserPushToken } from '../models/UserPushToken'
import { SavedPost } from '../models/SavedPost'
import { Follow } from '../models/Follow'
import { DirectMessage } from '../models/DirectMessage'
import { Report } from '../models/Report'
import { LiveEvent } from '../models/LiveEvent'
import { Poll } from '../models/Poll'
import { PollOption } from '../models/PollOption'
import { PollVote } from '../models/PollVote'
import { Tag } from '../models/Tag'
import { Invite } from '../models/Invite'
import { InteractionPreference } from '../models/InteractionPreference'
import { CallRoom } from '../models/CallRoom'
import { Block } from '../models/Block'
import { Advert } from '../models/Advert'

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required (Neon Postgres connection string)')
}

const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: process.env.NODE_ENV === 'development' ? console.log : false,
  // Import classes directly (not file paths) so this works for both ts-node (.ts) and compiled dist (.js)
  models: [
    User,
    Post,
    PostLike,
    Comment,
    CommentLike,
    PostView,
    Notification,
    UserPushToken,
    SavedPost,
    Follow,
    DirectMessage,
    Report,
    LiveEvent,
    Poll,
    PollOption,
    PollVote,
    Tag,
    Invite,
    InteractionPreference,
    CallRoom,
    Block,
    Advert,
  ],
  dialectOptions: {
    // SSL for Neon/remote DBs; skipped for a local Postgres (localhost / 127.0.0.1)
    ...(/@(localhost|127\.0\.0\.1)[:\/]/.test(process.env.DATABASE_URL)
      ? {}
      : { ssl: { require: true, rejectUnauthorized: false } }),
    connectTimeout: 30000,
  },
  pool: {
    max: 5,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
})

export default sequelize
