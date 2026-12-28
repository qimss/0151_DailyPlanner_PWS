const { Op } = require('sequelize');
const { sequelize, User, Routine } = require('../models');
const { toSeconds } = require('../validators/routine.validators');

function normalizeTime(timeStr) {
  return timeStr.length === 5 ? `${timeStr}:00` : timeStr;
}

async function findConflictingRoutine({ userId, dayOfWeek, startTime, endTime, excludeId = null, transaction = undefined }) {
  const where = {
    user_id: userId,
    day_of_week: dayOfWeek,
    start_time: { [Op.lt]: endTime },
    end_time: { [Op.gt]: startTime },
  };

  if (excludeId !== null) {
    where.id = { [Op.ne]: excludeId };
  }

  return Routine.findOne({ where, transaction });
}

async function getRoutines(req, res, next) {
  try {
    const { day_of_week, category, search } = req.query;
    const where = { user_id: req.user.id };

    if (day_of_week) where.day_of_week = day_of_week;
    if (category) where.category = category;
    if (search) {
      where.title = { [Op.iLike]: `%${search}%` };
    }

    const routines = await Routine.findAll({
      where,
      order: [['start_time', 'ASC']],
    });

    return res.json({
      success: true,
      message: routines.length === 0 ? 'Belum ada jadwal rutin.' : 'Daftar rutinitas berhasil diambil.',
      data: routines,
    });
  } catch (error) {
    return next(error);
  }
}

async function getRoutineById(req, res, next) {
  try {
    const routineId = Number(req.params.id);
    if (!Number.isInteger(routineId)) {
      return res.status(400).json({
        success: false,
        message: 'ID rutinitas tidak valid.',
      });
    }

    const routine = await Routine.findOne({
      where: { id: routineId, user_id: req.user.id },
    });

    if (!routine) {
      return res.status(404).json({
        success: false,
        message: 'Jadwal rutin tidak ditemukan.',
      });
    }

    return res.json({
      success: true,
      message: 'Detail rutinitas berhasil diambil.',
      data: routine,
    });
  } catch (error) {
    return next(error);
  }
}

async function createRoutine(req, res, next) {
  try {
    const { title, category, day_of_week, location } = req.body;
    const start_time = normalizeTime(req.body.start_time);
    const end_time = normalizeTime(req.body.end_time);

    const result = await sequelize.transaction(async (transaction) => {
      // Lock the user's row to serialize concurrent schedule conflict checks
      await User.findByPk(req.user.id, { transaction, lock: transaction.LOCK.UPDATE });

      const conflict = await findConflictingRoutine({
        userId: req.user.id,
        dayOfWeek: day_of_week,
        startTime: start_time,
        endTime: end_time,
        transaction,
      });

      if (conflict) {
        return { conflict: true };
      }

      const routine = await Routine.create(
        {
          user_id: req.user.id,
          title,
          category,
          day_of_week,
          start_time,
          end_time,
          location: location || null,
        },
        { transaction }
      );

      return { conflict: false, routine };
    });

    if (result.conflict) {
      return res.status(409).json({
        success: false,
        message: 'Jadwal bentrok dengan agenda lain',
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Jadwal rutin berhasil ditambahkan.',
      data: result.routine,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateRoutine(req, res, next) {
  try {
    const routineId = Number(req.params.id);
    if (!Number.isInteger(routineId)) {
      return res.status(400).json({
        success: false,
        message: 'ID rutinitas tidak valid.',
      });
    }

    const result = await sequelize.transaction(async (transaction) => {
      // Lock the user's row to serialize concurrent schedule conflict checks
      await User.findByPk(req.user.id, { transaction, lock: transaction.LOCK.UPDATE });

      const routine = await Routine.findOne({
        where: { id: routineId, user_id: req.user.id },
        transaction,
      });

      if (!routine) {
        return { notFound: true };
      }

      const nextDay = req.body.day_of_week ?? routine.day_of_week;
      const nextStart = req.body.start_time ? normalizeTime(req.body.start_time) : routine.start_time;
      const nextEnd = req.body.end_time ? normalizeTime(req.body.end_time) : routine.end_time;

      if (toSeconds(nextEnd) <= toSeconds(nextStart)) {
        return { invalidTime: true };
      }

      const conflict = await findConflictingRoutine({
        userId: req.user.id,
        dayOfWeek: nextDay,
        startTime: nextStart,
        endTime: nextEnd,
        excludeId: routine.id,
        transaction,
      });

      if (conflict) {
        return { conflict: true };
      }

      await routine.update(
        {
          title: req.body.title ?? routine.title,
          category: req.body.category ?? routine.category,
          day_of_week: nextDay,
          start_time: nextStart,
          end_time: nextEnd,
          location: req.body.location === undefined ? routine.location : req.body.location || null,
        },
        { transaction }
      );

      return { routine };
    });

    if (result.notFound) {
      return res.status(404).json({
        success: false,
        message: 'Jadwal rutin tidak ditemukan.',
      });
    }

    if (result.invalidTime) {
      return res.status(400).json({
        success: false,
        message: 'Jam selesai harus lebih besar dari jam mulai.',
      });
    }

    if (result.conflict) {
      return res.status(409).json({
        success: false,
        message: 'Jadwal bentrok dengan agenda lain',
      });
    }

    return res.json({
      success: true,
      message: 'Jadwal rutin berhasil diperbarui.',
      data: result.routine,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteRoutine(req, res, next) {
  try {
    const routineId = Number(req.params.id);
    if (!Number.isInteger(routineId)) {
      return res.status(400).json({
        success: false,
        message: 'ID rutinitas tidak valid.',
      });
    }

    const routine = await Routine.findOne({
      where: { id: routineId, user_id: req.user.id },
    });

    if (!routine) {
      return res.status(404).json({
        success: false,
        message: 'Jadwal rutin tidak ditemukan.',
      });
    }

    await routine.destroy();

    return res.json({
      success: true,
      message: 'Jadwal rutin berhasil dihapus.',
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getRoutines,
  getRoutineById,
  createRoutine,
  updateRoutine,
  deleteRoutine,
};
