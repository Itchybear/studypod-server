const router = require('express').Router();
const pool = require('../db');
const auth = require('../middleware/auth');

// Get all pods (with search/filter)
router.get('/', auth, async (req, res) => {
  const { category, search } = req.query;
  try {
    let query = `
      SELECT p.*, u.name as creator_name,
        COUNT(pm.user_id) as member_count
      FROM pods p
      LEFT JOIN users u ON p.creator_id = u.id
      LEFT JOIN pod_members pm ON p.id = pm.pod_id
      WHERE 1=1
    `;
    const params = [];
    if (category) { params.push(category); query += ` AND p.goal_category = $${params.length}`; }
    if (search) { params.push(`%${search}%`); query += ` AND p.name ILIKE $${params.length}`; }
    query += ' GROUP BY p.id, u.name HAVING COUNT(pm.user_id) < p.max_members ORDER BY p.created_at DESC';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create pod
router.post('/', auth, async (req, res) => {
  const { name, goal_category, topic_tags } = req.body;
  try {
    const pod = await pool.query(
      'INSERT INTO pods (name, goal_category, topic_tags, creator_id) VALUES ($1,$2,$3,$4) RETURNING *',
      [name, goal_category, topic_tags, req.user.id]
    );
    await pool.query(
      'INSERT INTO pod_members (pod_id, user_id, role) VALUES ($1,$2,$3)',
      [pod.rows[0].id, req.user.id, 'creator']
    );
    res.json(pod.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get pod details
router.get('/:id', auth, async (req, res) => {
  try {
    const pod = await pool.query('SELECT * FROM pods WHERE id=$1', [req.params.id]);
    if (!pod.rows.length) return res.status(404).json({ error: 'Pod not found' });
    const members = await pool.query(`
      SELECT u.id, u.name, pm.role, pm.current_streak, pm.joined_at,
        (SELECT COUNT(*) FROM checkins c WHERE c.user_id = u.id AND c.pod_id = $1 AND c.date = CURRENT_DATE) as checked_in_today
      FROM pod_members pm
      JOIN users u ON pm.user_id = u.id
      WHERE pm.pod_id = $1
    `, [req.params.id]);
    res.json({ ...pod.rows[0], members: members.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Request to join
router.post('/:id/request', auth, async (req, res) => {
  try {
    const pod = await pool.query('SELECT * FROM pods WHERE id=$1', [req.params.id]);
    if (!pod.rows.length) return res.status(404).json({ error: 'Pod not found' });
    const memberCount = await pool.query('SELECT COUNT(*) FROM pod_members WHERE pod_id=$1', [req.params.id]);
    if (parseInt(memberCount.rows[0].count) >= pod.rows[0].max_members)
      return res.status(400).json({ error: 'Pod is full' });
    const result = await pool.query(
      'INSERT INTO join_requests (pod_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING *',
      [req.params.id, req.user.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Accept or reject join request
router.patch('/:id/request', auth, async (req, res) => {
  const { request_id, status } = req.body;
  try {
    const request = await pool.query('UPDATE join_requests SET status=$1 WHERE id=$2 RETURNING *', [status, request_id]);
    if (status === 'accepted') {
      await pool.query(
        'INSERT INTO pod_members (pod_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',
        [req.params.id, request.rows[0].user_id]
      );
    }
    res.json(request.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get join requests for a pod (creator only)
router.get('/:id/requests', auth, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT jr.*, u.name, u.email FROM join_requests jr
      JOIN users u ON jr.user_id = u.id
      WHERE jr.pod_id = $1 AND jr.status = 'pending'
    `, [req.params.id]);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;