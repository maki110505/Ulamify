import { randomUUID } from 'node:crypto';
import { HttpError } from '../middleware/errors.js';
import { publicUser } from './mysql-store.js';
import { recordDecision } from './decisions.js';

export function createModeration(store) {
  const {pool, transaction} = store;
  async function report(type, id, userId, input) {
    return transaction(async connection => {
      const sql = type === 'recipe'
        ? `SELECT id,LEFT(CONCAT_WS(CHAR(10),title,
            IF(regional_variation='',NULL,CONCAT('Regional variation: ',regional_variation)),
            IF(serving_suggestion='',NULL,CONCAT('Serving suggestion: ',serving_suggestion)),
            IF(note='',NULL,CONCAT('Kitchen note: ',note))),2000) AS excerpt
            FROM recipes WHERE id=? FOR UPDATE`
        : 'SELECT id,body AS excerpt FROM reviews WHERE id=? FOR UPDATE';
      const [[target]] = await connection.execute(sql, [id]);
      if (!target) throw new HttpError(404, 'This content is no longer here.');
      const reportId = randomUUID();
      await connection.execute(
        'INSERT INTO reports(id,reporter_id,target_type,target_id,target_excerpt,recipe_id,review_id,reason,details) VALUES(?,?,?,?,?,?,?,?,?)',
        [reportId, userId, type, id, target.excerpt, type === 'recipe' ? id : null,
          type === 'review' ? id : null, input.reason, input.details],
      );
      return {id: reportId};
    });
  }
  async function reports(status, page) {
    const where = status === 'all' ? '' : 'WHERE p.status=?';
    const params = status === 'all' ? [] : [status];
    const [[{total}]] = await pool.execute('SELECT COUNT(*) AS total FROM reports p ' + where, params);
    const [rows] = await pool.execute(`SELECT p.*, u.username AS reporter_username,
      u.display_name AS reporter_name, m.display_name AS moderator_name,
      COALESCE(r.author_id,v.user_id) AS author_id, COALESCE(r.id,v.recipe_id) AS live_recipe_id,
      a.username AS author_username,a.display_name AS author_name,COALESCE(r.title,parent.title) AS recipe_title
      FROM reports p
      LEFT JOIN users u ON u.id=p.reporter_id
      LEFT JOIN users m ON m.id=p.moderator_id
      LEFT JOIN recipes r ON r.id=p.recipe_id
      LEFT JOIN reviews v ON v.id=p.review_id
      LEFT JOIN recipes parent ON parent.id=v.recipe_id
      LEFT JOIN users a ON a.id=COALESCE(r.author_id,v.user_id)
      ${where} ORDER BY p.created_at ${status === 'open' ? 'ASC' : 'DESC'},p.id LIMIT 20 OFFSET ${(page - 1) * 20}`, params);
    return {total, page, pageSize: 20, items: rows.map(row => ({
      id: row.id, targetType: row.target_type, targetId: row.target_id,
      excerpt: row.target_excerpt, reason: row.reason, details: row.details, status: row.status,
      createdAt: row.created_at, resolvedAt: row.resolved_at,
      moderatorNote: row.moderator_note, moderatorName: row.moderator_name,
      reporter: row.reporter_id ? {username: row.reporter_username, displayName: row.reporter_name} : null,
      author: row.author_id ? {id: row.author_id, username: row.author_username, displayName: row.author_name} : null,
      contentExists: Boolean(row.recipe_id || row.review_id),
      recipeId: row.live_recipe_id, recipeTitle: row.recipe_title,
    }))};
  }
  async function resolve(id, actor, input) {
    const [[initial]] = await pool.execute('SELECT target_type,target_id FROM reports WHERE id=?', [id]);
    if (!initial) throw new HttpError(404, 'This report could not be found.');
    return transaction(async connection => {
      const table = initial.target_type === 'recipe' ? 'recipes' : 'reviews';
      // Lock the target before the report so simultaneous decisions about the
      // same content serialize before foreign-key updates touch other reports.
      const [[target]] = await connection.execute(initial.target_type === 'recipe'
        ? 'SELECT author_id AS subjectId,title AS recipeTitle FROM recipes WHERE id=? FOR UPDATE'
        : 'SELECT v.user_id AS subjectId,r.title AS recipeTitle FROM reviews v JOIN recipes r ON r.id=v.recipe_id WHERE v.id=? FOR UPDATE', [initial.target_id]);
      const [[row]] = await connection.execute('SELECT * FROM reports WHERE id=? FOR UPDATE', [id]);
      if (!row) throw new HttpError(404, 'This report could not be found.');
      const status = input.decision === 'remove' ? 'removed' : 'dismissed';
      if (row.status !== 'open') {
        if (row.status === status && row.moderator_note === input.note) return {id, status};
        throw new HttpError(409, 'This report has already been resolved. Refresh the queue.');
      }
      if (input.decision === 'remove') await connection.execute('DELETE FROM ' + table + ' WHERE id=?', [row.target_id]);
      await recordDecision(connection, {id, action: status, type: row.target_type, targetId: row.target_id,
        subjectId: target?.subjectId ?? null, actor, label: row.target_excerpt, recipeTitle: target?.recipeTitle,
        reason: input.note || row.reason});
      await connection.execute('UPDATE reports SET status=?,moderator_id=?,moderator_note=?,resolved_at=CURRENT_TIMESTAMP(3) WHERE id=?',
        [status, actor.id, input.note, id]);
      return {id, status};
    });
  }
  async function users(q, page) {
    const [[{total}]] = await pool.execute('SELECT COUNT(*) AS total FROM users WHERE LOCATE(?,username)>0 OR LOCATE(?,display_name)>0', [q, q]);
    const [rows] = await pool.execute(`SELECT id,username,display_name,location,bio,role,is_banned FROM users
      WHERE LOCATE(?,username)>0 OR LOCATE(?,display_name)>0
      ORDER BY username LIMIT 20 OFFSET ${(page - 1) * 20}`, [q, q]);
    return {total, page, pageSize: 20, items: rows.map(u => ({...publicUser(u), isBanned: Boolean(u.is_banned)}))};
  }
  async function history(page, subjectId) {
    const where = subjectId ? ' WHERE subject_user_id=?' : '';
    const args = subjectId ? [subjectId] : [];
    const [[{total}]] = await pool.execute('SELECT COUNT(*) AS total FROM moderation_decisions' + where, args);
    const [items] = await pool.execute(`SELECT id,action,target_type AS targetType,subject_label AS label,
      moderator_name AS moderator,recipe_title AS recipeTitle,reason,decided_at AS decidedAt
      FROM moderation_decisions ${where} ORDER BY decided_at DESC,id DESC LIMIT 20 OFFSET ${(page - 1) * 20}`, args);
    return {items, total, page, pageSize: 20};
  }
  async function overview() {
    const queue = await reports('open', 1);
    const latest = await history(1);
    return {openCount: queue.total, oldestAt: queue.items[0]?.createdAt ?? null,
      nextReports: queue.items.slice(0, 5), latestDecision: latest.items[0] ?? null};
  }
  async function ban(id, isBanned, actor, reason) {
    return transaction(async connection => {
      const [rows] = await connection.execute('SELECT * FROM users WHERE id IN (?,?) ORDER BY id FOR UPDATE', [id, actor.id]);
      const currentActor = rows.find(row => row.id === actor.id);
      if (!currentActor || currentActor.role !== 'admin' || currentActor.is_banned) throw new HttpError(403, 'Administrator access is required.');
      const user = rows.find(row => row.id === id);
      if (!user) throw new HttpError(404, 'This account could not be found.');
      if (id === actor.id && isBanned) throw new HttpError(400, 'Use another administrator account to manage a ban on your own account.');
      if (Boolean(user.is_banned) === isBanned) return {...publicUser(user), isBanned};
      await connection.execute('UPDATE users SET is_banned=?,auth_version=auth_version+? WHERE id=?', [isBanned, isBanned ? 1 : 0, id]);
      if (isBanned) await connection.execute('DELETE FROM sessions WHERE user_id=?', [id]);
      await recordDecision(connection, {action: isBanned ? 'banned' : 'unbanned', type: 'account',
        targetId: id, subjectId: id, actor, label: '@' + user.username, reason});
      return {...publicUser(user), isBanned};
    });
  }
  return {report, reports, resolve, users, ban, overview, history};
}
