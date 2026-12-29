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
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Format JSON tidak valid.',
    });
  }
  console.error('Unhandled error:', err);
  const status = err.status || 500;
  const message =
    status >= 500 && process.env.NODE_ENV === 'production'
      ? 'Terjadi kesalahan internal server.'
      : err.message || 'Terjadi kesalahan internal server.';
  return res.status(status).json({
    success: false,
    message,
  });
});

module.exports = app;
