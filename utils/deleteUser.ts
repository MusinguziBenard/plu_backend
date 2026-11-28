import sequelize from '../config/sequelize'
import { QueryTypes } from 'sequelize'

/**
 * Permanently deletes a user and everything that blocks the delete.
 *
 * Several tables reference users/posts/comments with ON DELETE NO ACTION (or SET NULL on a
 * NOT NULL column), so a plain `user.destroy()` fails with a foreign-key error as soon as the
 * user has invites, tags, blocks, polls, events, etc. Everything runs in one transaction.
 */
export async function deleteUserCascade(userId: string): Promise<boolean> {
  return sequelize.transaction(async (t) => {
    const run = (sql: string) =>
      sequelize.query(sql, { replacements: { id: userId }, transaction: t })

    const userPosts = `(SELECT id FROM posts WHERE user_id = :id)`
    const userComments = `(SELECT id FROM comments WHERE user_id = :id)`

    // Rows from OTHER users that point at this user's posts/comments
    await run(`DELETE FROM comment_likes WHERE comment_id IN ${userComments}`)
    await run(`DELETE FROM comment_likes WHERE comment_id IN (SELECT id FROM comments WHERE post_id IN ${userPosts})`)
    await run(`DELETE FROM saved_posts WHERE post_id IN ${userPosts}`)
    await run(`DELETE FROM tags WHERE post_id IN ${userPosts}`)

    // Rows owned by / involving this user
    await run(`DELETE FROM tags WHERE tagger_id = :id OR tagged_id = :id`)
    await run(`DELETE FROM invites WHERE inviter_id = :id OR invitee_id = :id`)
    await run(`DELETE FROM blocks WHERE blocker_id = :id OR blocked_id = :id`)
    await run(`DELETE FROM interaction_preferences WHERE user_id = :id`)
    await run(`DELETE FROM polls WHERE created_by = :id`)
    await run(`DELETE FROM live_events WHERE created_by = :id`)
    await run(`DELETE FROM call_rooms WHERE caller_id = :id`)
    await run(`DELETE FROM direct_messages WHERE sender_id = :id OR receiver_id = :id`)

    // Remaining tables cascade (posts, comments, likes, follows, reports, tokens, ...)
    const [, meta]: any = await sequelize.query(`DELETE FROM users WHERE id = :id`, {
      replacements: { id: userId },
      transaction: t,
    })
    return (meta?.rowCount ?? 0) > 0
  })
}
