const router = require('express').Router();
const pool = require('../db');
const auth = require('../middleware/auth');

// Weekly pod leaderboard by category
router.get('/pods', auth, async (req, res) => {
  const { category } = req.query;
  try {
    let query = `
      SELECT p.id, p.name, p.goal_category,
        COALESCE(SUM(c.hours_studied), 0) as weekly_hours,
        COUNT(DISTINCT pm.user_id) as member_count
      FROM pods p
      LEFT JOIN pod_members pm ON p.id = pm.pod_id
      LEFT JOIN checkins c ON p.id = c.pod_id AND c.date >= DATE_TRUNC('week', CURRENT_DATE)
      WHERE 1=1
    `;
    const params = [];
    if (category) { params.push(category); query += ` AND p.goal_category = $${params.length}`; }
    query += ' GROUP BY p.id ORDER BY weekly_hours DESC LIMIT 20';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Within-pod member ranking
router.get('/:podId', auth, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT u.id, u.name, pm.current_streak,
        COALESCE(SUM(c.hours_studied), 0) as weekly_hours,
        COUNT(c.id) as total_checkins
      FROM pod_members pm
      JOIN users u ON pm.user_id = u.id
      LEFT JOIN checkins c ON c.user_id = u.id AND c.pod_id = $1 AND c.date >= DATE_TRUNC('week', CURRENT_DATE)
      WHERE pm.pod_id = $1
      GROUP BY u.id, u.name, pm.current_streak
      ORDER BY weekly_hours DESC
    `, [req.params.podId]);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;