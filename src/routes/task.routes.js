const express = require('express');
const authenticateToken = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const {
  createTaskSchema,
  updateTaskSchema,
  completeTaskSchema,
  listTaskQuerySchema,
} = require('../validators/task.validators');
const {
  getTasks,
  getTaskById,
  createTask,
  updateTask,
  completeTask,
  deleteTask,
} = require('../controllers/task.controller');

const router = express.Router();

router.use(authenticateToken);

router.get('/', validate(listTaskQuerySchema, 'query'), getTasks);
router.get('/:id', getTaskById);
router.post('/', validate(createTaskSchema), createTask);
router.put('/:id', validate(updateTaskSchema), updateTask);
router.patch('/:id/complete', validate(completeTaskSchema), completeTask);
router.delete('/:id', deleteTask);

module.exports = router;
