const express = require('express');
const authenticateToken = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const {
  weeklyQuerySchema,
  calculateWeeklySchema,
  monthlyQuerySchema,
} = require('../validators/evaluation.validators');
const {
  getWeeklyEvaluations,
  calculateWeeklyEvaluation,
  getMonthlyEvaluations,
  getMonthlyEvaluationById,
  getCurrentMonthlyEvaluation,
  deleteMonthlyEvaluation,
} = require('../controllers/evaluation.controller');

const router = express.Router();

router.use(authenticateToken);

router.get('/weekly', validate(weeklyQuerySchema, 'query'), getWeeklyEvaluations);
router.post('/weekly/calculate', validate(calculateWeeklySchema, 'query'), calculateWeeklyEvaluation);

router.get('/monthly', validate(monthlyQuerySchema, 'query'), getMonthlyEvaluations);
router.get('/monthly/current', validate(monthlyQuerySchema, 'query'), getCurrentMonthlyEvaluation);
router.get('/monthly/:id', getMonthlyEvaluationById);
router.delete('/monthly/:id', deleteMonthlyEvaluation);

module.exports = router;
