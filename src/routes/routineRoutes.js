const express = require('express');
const authenticateToken = require('../middleware/authMiddleware');
const validate = require('../middleware/validateMiddleware');
const {
  createRoutineSchema,
  updateRoutineSchema,
  listRoutineQuerySchema,
} = require('../validators/routineValidators');
const {
  getRoutines,
  getRoutineById,
  createRoutine,
  updateRoutine,
  deleteRoutine,
} = require('../controllers/routineController');

const router = express.Router();

router.use(authenticateToken);

router.get('/', validate(listRoutineQuerySchema, 'query'), getRoutines);
router.get('/:id', getRoutineById);
router.post('/', validate(createRoutineSchema), createRoutine);
router.put('/:id', validate(updateRoutineSchema), updateRoutine);
router.delete('/:id', deleteRoutine);

module.exports = router;
