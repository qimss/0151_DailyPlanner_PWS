const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/auth.routes');
const routineRoutes = require('./routes/routine.routes');
const taskRoutes = require('./routes/task.routes');
const aiRoutes = require('./routes/ai.routes');
const goalRoutes = require('./routes/goal.routes');
const evaluationRoutes = require('./routes/evaluation.routes');
const authenticateToken = require('./middleware/auth.middleware');
const validate = require('./middleware/validate.middleware');
const { timelineQuerySchema } = require('./validators/task.validators');
const { getTimeline } = require('./controllers/task.controller');
const { setupSwagger } = require('./docs/swagger');

const app = express();

app.use(cors());
app.use(express.json());

setupSwagger(app);

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'DailyPlanner API is running',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/routines', routineRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/goals', goalRoutes);
app.use('/api/evaluations', evaluationRoutes);
app.get('/api/timeline', authenticateToken, validate(timelineQuerySchema, 'query'), getTimeline);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Endpoint tidak ditemukan.',
  });
});

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Terjadi kesalahan internal server.',
  });
});

module.exports = app;
