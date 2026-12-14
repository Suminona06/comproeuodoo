import { query, execute } from '../config/database.js';

const USER_MATCH_WHERE = "(user_id = ? OR (JSON_VALID(data) AND JSON_EXTRACT(data, '$.userId') = ?))";

function parsePositiveUserId(userId) {
  const parsed = Number(userId);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export const sessionModel = {
  /**
   * Bind an authenticated user ID to an existing MySQL session row.
   * @param {string} sessionId
   * @param {number|string} userId
   * @returns {Promise<boolean>}
   */
  async bindSessionUser(sessionId, userId) {
    const parsedUserId = parsePositiveUserId(userId);
    if (!sessionId || !parsedUserId) return false;
    const result = await execute(
      'UPDATE sessions SET user_id = ? WHERE session_id = ?',
      [parsedUserId, sessionId]
    );
    return result.affectedRows > 0;
  },

  /**
   * Delete a single session row by its session ID.
   * @param {string} sessionId
   * @returns {Promise<boolean>}
   */
  async deleteBySessionId(sessionId) {
    if (!sessionId) return false;
    const result = await execute('DELETE FROM sessions WHERE session_id = ?', [sessionId]);
    return result.affectedRows > 0;
  },

  /**
   * Revoke all sessions belonging to a user, optionally keeping one active session.
   * @param {number|string} userId
   * @param {string|null} [excludeSessionId]
   * @returns {Promise<number>}
   */
  async deleteByUserId(userId, excludeSessionId = null) {
    const parsedUserId = parsePositiveUserId(userId);
    if (!parsedUserId) return 0;

    let sql = `DELETE FROM sessions WHERE ${USER_MATCH_WHERE}`;
    const params = [parsedUserId, parsedUserId];

    if (excludeSessionId) {
      sql += ' AND session_id <> ?';
      params.push(excludeSessionId);
    }

    const result = await execute(sql, params);
    return result.affectedRows;
  },

  /**
   * Count active session rows associated with a user ID.
   * @param {number|string} userId
   * @returns {Promise<number>}
   */
  async countByUserId(userId) {
    const parsedUserId = parsePositiveUserId(userId);
    if (!parsedUserId) return 0;

    const rows = await query(
      `SELECT COUNT(*) AS total FROM sessions WHERE ${USER_MATCH_WHERE}`,
      [parsedUserId, parsedUserId]
    );
    return rows[0] ? parseInt(rows[0].total, 10) : 0;
  }
};

export default sessionModel;
