const express = require('express');
const authenticateToken = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const {
  createGoalSchema,
  updateGoalSchema,
  listGoalQuerySchema,
} = require('../validators/goal.validators');
const {
  getGoals,
  getGoalById,
  createGoal,
  updateGoal,
  deleteGoal,
} = require('../controllers/goal.controller');

const router = express.Router();

router.use(authenticateToken);

router.get('/', validate(listGoalQuerySchema, 'query'), getGoals);
router.get('/:id', getGoalById);
router.post('/', validate(createGoalSchema), createGoal);
router.put('/:id', validate(updateGoalSchema), updateGoal);
router.delete('/:id', deleteGoal);

module.exports = router;
