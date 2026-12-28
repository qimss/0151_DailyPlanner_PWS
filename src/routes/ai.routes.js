const express = require('express');
const authenticateToken = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const {
  recommendSlotsSchema,
  rescheduleSchema,
  listAiTasksQuerySchema,
} = require('../validators/ai.validators');
const {
  getAiTasks,
  recommendSlots,
  rescheduleTask,
  deleteAiTask,
} = require('../controllers/ai.controller');

const router = express.Router();

router.use(authenticateToken);

router.get('/tasks', validate(listAiTasksQuerySchema, 'query'), getAiTasks);
router.post('/recommend-slots', validate(recommendSlotsSchema), recommendSlots);
router.put('/reschedule', validate(rescheduleSchema), rescheduleTask);
router.delete('/tasks/:id', deleteAiTask);

module.exports = router;
