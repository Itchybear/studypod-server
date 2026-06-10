const router = require('express').Router();
const pool = require('../db');
const auth = require('../middleware/auth');

// Create or update goal
router.post('/', auth, async (req, res) => {
  const { title, category, target_date, daily_target_hours, topics } = req.body;
  try {
    const exists = await pool.query('SELECT id FROM goals WHERE user_id=$1', [req.user.id]);
    let result;
    if (exists.rows.length) {
      result = await pool.query(
        'UPDATE goals SET title=$1, category=$2, target_date=$3, daily_target_hours=$4, topics=$5 WHERE user_id=$6 RETURNING *',
        [title, category, target_date, daily_target_hours, topics, req.user.id]
      );
    } else {
      result = await pool.query(
        'INSERT INTO goals (user_id, title, category, target_date, daily_target_hours, topics) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
        [req.user.id, title, category, target_date, daily_target_hours, topics]
      );
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get user's goal
router.get('/:userId', auth, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM goals WHERE user_id=$1', [req.params.userId]);
    res.json(result.rows[0] || null);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;