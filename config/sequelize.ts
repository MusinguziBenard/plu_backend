import { Sequelize } from 'sequelize-typescript'
import path from 'path'

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required (Neon Postgres connection string)')
}

const modelsDir = path.join(__dirname, '../models')

const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: process.env.NODE_ENV === 'development' ? console.log : false,
  models: [
    path.join(modelsDir, 'User.ts'),
    path.join(modelsDir, 'Post.ts'),
    path.join(modelsDir, 'PostLike.ts'),
    path.join(modelsDir, 'Comment.ts'),
    path.join(modelsDir, 'CommentLike.ts'),
    path.join(modelsDir, 'PostView.ts'),
    path.join(modelsDir, 'Notification.ts'),
    path.join(modelsDir, 'UserPushToken.ts'),
    path.join(modelsDir, 'SavedPost.ts'),
    path.join(modelsDir, 'Follow.ts'),
    path.join(modelsDir, 'DirectMessage.ts'),
    path.join(modelsDir, 'Report.ts'),
    path.join(modelsDir, 'LiveEvent.ts'),
    path.join(modelsDir, 'Poll.ts'),
    path.join(modelsDir, 'PollOption.ts'),
    path.join(modelsDir, 'PollVote.ts'),
    path.join(modelsDir, 'Tag.ts'),
    path.join(modelsDir, 'Invite.ts'),
    path.join(modelsDir, 'InteractionPreference.ts'),
    path.join(modelsDir, 'CallRoom.ts'),
    path.join(modelsDir, 'Block.ts'),
  ],
  dialectOptions: {
    ssl: {
      require: true,
      rejectUnauthorized: false,
    },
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
