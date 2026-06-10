const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth', require('./routes/auth'));
app.use('/api/goals', require('./routes/goals'));
app.use('/api/pods', require('./routes/pods'));
app.use('/api/checkins', require('./routes/checkins'));
app.use('/api/leaderboard', require('./routes/leaderboard'));

app.get('/', (req, res) => res.json({ message: 'StudyPod API running' }));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));