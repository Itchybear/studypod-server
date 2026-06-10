const router = require('express').Router();
const pool = require('../db');
const auth = require('../middleware/auth');

// Log check-in
router.post('/', auth, async (req, res) => {
  const { pod_id, hours_studied, topic_covered, note } = req.body;
  try {
    const existing = await pool.query(
      'SELECT id FROM checkins WHERE user_id=$1 AND pod_id=$2 AND date=CURRENT_DATE',
      [req.user.id, pod_id]
    );
    if (existing.rows.length) return res.status(400).json({ error: 'Already checked in today' });

    const result = await pool.query(
      'INSERT INTO checkins (user_id, pod_id, hours_studied, topic_covered, note) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [req.user.id, pod_id, hours_studied, topic_covered, note]
    );

    // Update streak
    const yesterday = await pool.query(
      `SELECT id FROM checkins WHERE user_id=$1 AND pod_id=$2 AND date=CURRENT_DATE - INTERVAL '1 day'`,
      [req.user.id, pod_id]
    );
    const newStreak = yesterday.rows.length
      ? await pool.query(
          'UPDATE pod_members SET current_streak = current_streak + 1 WHERE user_id=$1 AND pod_id=$2 RETURNING current_streak',
          [req.user.id, pod_id]
        )
      : await pool.query(
          'UPDATE pod_members SET current_streak = 1 WHERE user_id=$1 AND pod_id=$2 RETURNING current_streak',
          [req.user.id, pod_id]
        );

    res.json({ ...result.rows[0], streak: newStreak.rows[0].current_streak });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get pod check-in history
router.get('/pod/:podId', auth, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT c.*, u.name FROM checkins c
      JOIN users u ON c.user_id = u.id
      WHERE c.pod_id = $1
      ORDER BY c.date DESC, c.created_at DESC
    `, [req.params.podId]);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get user check-in history
router.get('/user/:userId', auth, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM checkins WHERE user_id=$1 ORDER BY date DESC',
      [req.params.userId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;