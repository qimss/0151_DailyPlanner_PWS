const express = require('express');
const authenticateToken = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const {
  createRoutineSchema,
  updateRoutineSchema,
  listRoutineQuerySchema,
} = require('../validators/routine.validators');
const {
  getRoutines,
  getRoutineById,
  createRoutine,
  updateRoutine,
  deleteRoutine,
} = require('../controllers/routine.controller');

const router = express.Router();

router.use(authenticateToken);

router.get('/', validate(listRoutineQuerySchema, 'query'), getRoutines);
router.get('/:id', getRoutineById);
router.post('/', validate(createRoutineSchema), createRoutine);
router.put('/:id', validate(updateRoutineSchema), updateRoutine);
router.delete('/:id', deleteRoutine);

module.exports = router;
