const { Op } = require('sequelize');
const { Task, Routine, WeeklyGoal } = require('../models');
const { toSeconds } = require('../validators/task.validators');
const { resolveWeekPeriod } = require('./goal.controller');

const INDONESIAN_DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function normalizeTime(timeStr) {
  return timeStr.length === 5 ? `${timeStr}:00` : timeStr;
}

function getDayNameFromDate(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return INDONESIAN_DAYS[date.getUTCDay()];
}

async function findTimeCollision({ userId, scheduledDate, startTime, endTime, excludeTaskId = null }) {
  const dayOfWeek = getDayNameFromDate(scheduledDate);

  const routineConflict = await Routine.findOne({
    where: {
      user_id: userId,
      day_of_week: dayOfWeek,
      start_time: { [Op.lt]: endTime },
      end_time: { [Op.gt]: startTime },
    },
  });

  if (routineConflict) {
    return { type: 'routine', item: routineConflict };
  }

  const taskWhere = {
    user_id: userId,
    scheduled_date: scheduledDate,
    start_time: { [Op.lt]: endTime },
    end_time: { [Op.gt]: startTime },
  };

  if (excludeTaskId !== null) {
    taskWhere.id = { [Op.ne]: excludeTaskId };
  }

  const taskConflict = await Task.findOne({ where: taskWhere });
  if (taskConflict) {
    return { type: 'task', item: taskConflict };
  }

  return null;
}

async function getTasks(req, res, next) {
  try {
    const { date, category, status, is_ai_recommended, unscheduled, goal_id, search } = req.query;
    const where = { user_id: req.user.id };

    if (date) where.scheduled_date = date;
    if (category) where.category = category;
    if (status) where.status = status;
    if (is_ai_recommended !== undefined) where.is_ai_recommended = is_ai_recommended;
    if (unscheduled === true) where.scheduled_date = { [Op.is]: null };
    else if (unscheduled === false && !date) where.scheduled_date = { [Op.ne]: null };
    if (goal_id) where.goal_id = Number(goal_id);
    if (search) {
      where.title = { [Op.iLike]: `%${search}%` };
    }

    const tasks = await Task.findAll({
      where,
      order: [
        ['scheduled_date', 'ASC'],
        ['start_time', 'ASC'],
      ],
    });

    return res.json({
      success: true,
      message: tasks.length === 0 ? 'Belum ada aktivitas pada kriteria ini.' : 'Daftar aktivitas berhasil diambil.',
      data: tasks,
    });
  } catch (error) {
    return next(error);
  }
}

async function getTimeline(req, res, next) {
  try {
    const { date } = req.query;
    const dayOfWeek = getDayNameFromDate(date);

    const [routines, tasks] = await Promise.all([
      Routine.findAll({
        where: { user_id: req.user.id, day_of_week: dayOfWeek },
        order: [['start_time', 'ASC']],
      }),
      Task.findAll({
        where: { user_id: req.user.id, scheduled_date: date },
        order: [['start_time', 'ASC']],
      }),
    ]);

    const items = [
      ...routines.map((r) => ({ item_type: 'routine', ...r.toJSON() })),
      ...tasks.map((t) => ({ item_type: 'task', ...t.toJSON() })),
    ].sort((a, b) => toSeconds(a.start_time) - toSeconds(b.start_time));

    return res.json({
      success: true,
      message: items.length === 0 ? 'Belum ada jadwal pada tanggal ini.' : 'Linimasa harian berhasil diambil.',
      data: {
        date,
        day_of_week: dayOfWeek,
        routines,
        tasks,
        items,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function getTaskById(req, res, next) {
  try {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId)) {
      return res.status(400).json({
        success: false,
        message: 'ID aktivitas tidak valid.',
      });
    }

    const task = await Task.findOne({
      where: { id: taskId, user_id: req.user.id },
    });

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Aktivitas tidak ditemukan.',
      });
    }

    return res.json({
      success: true,
      message: 'Detail aktivitas berhasil diambil.',
      data: task,
    });
  } catch (error) {
    return next(error);
  }
}

async function createTask(req, res, next) {
  try {
    const { title, category, sub_type, goal_id, scheduled_date, is_ai_recommended } = req.body;
    const hasSchedule = Boolean(scheduled_date && req.body.start_time && req.body.end_time);
    const start_time = hasSchedule ? normalizeTime(req.body.start_time) : null;
    const end_time = hasSchedule ? normalizeTime(req.body.end_time) : null;
    let deadline = req.body.deadline ?? null;

    let linkedGoal = null;
    if (goal_id) {
      linkedGoal = await WeeklyGoal.findOne({
        where: { id: goal_id, user_id: req.user.id },
      });
      if (!linkedGoal) {
        return res.status(404).json({
          success: false,
          message: 'Target mingguan tidak ditemukan.',
        });
      }
    }

    if (category === 'Belajar Mandiri' && !deadline) {
      const weekEnd = linkedGoal
        ? linkedGoal.week_end_date
        : resolveWeekPeriod({ weekStartDate: scheduled_date || undefined }).week_end_date;
      deadline = `${weekEnd}T23:59:00+07:00`;
    }

    if (hasSchedule) {
      const conflict = await findTimeCollision({
        userId: req.user.id,
        scheduledDate: scheduled_date,
        startTime: start_time,
        endTime: end_time,
      });

      if (conflict) {
        return res.status(409).json({
          success: false,
          message: 'Waktu bertabrakan dengan jadwal yang ada',
        });
      }
    }

    const task = await Task.create({
      user_id: req.user.id,
      goal_id: goal_id ?? null,
      title,
      category,
      sub_type: sub_type || null,
      scheduled_date: hasSchedule ? scheduled_date : null,
      start_time,
      end_time,
      deadline,
      status: 'Belum Selesai',
      is_ai_recommended: Boolean(is_ai_recommended),
    });

    return res.status(201).json({
      success: true,
      message: 'Aktivitas Berhasil Ditambahkan',
      data: task,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateTask(req, res, next) {
  try {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId)) {
      return res.status(400).json({
        success: false,
        message: 'ID aktivitas tidak valid.',
      });
    }

    const task = await Task.findOne({
      where: { id: taskId, user_id: req.user.id },
    });

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Aktivitas tidak ditemukan.',
      });
    }

    const nextCategory = req.body.category ?? task.category;
    const nextDate = req.body.scheduled_date === undefined ? task.scheduled_date : req.body.scheduled_date;
    const nextStart = req.body.start_time === undefined
      ? task.start_time
      : req.body.start_time
        ? normalizeTime(req.body.start_time)
        : null;
    const nextEnd = req.body.end_time === undefined
      ? task.end_time
      : req.body.end_time
        ? normalizeTime(req.body.end_time)
        : null;
    let nextDeadline = req.body.deadline === undefined ? task.deadline : req.body.deadline;

    const hasAnySchedule = Boolean(nextDate || nextStart || nextEnd);
    const hasAllSchedule = Boolean(nextDate && nextStart && nextEnd);
    if (hasAnySchedule && !hasAllSchedule) {
      return res.status(400).json({
        success: false,
        message: 'Jika dijadwalkan, tanggal, jam mulai, dan jam selesai wajib diisi semua.',
      });
    }

    if (hasAllSchedule && toSeconds(nextEnd) <= toSeconds(nextStart)) {
      return res.status(400).json({
        success: false,
        message: 'Jam selesai harus lebih besar dari jam mulai.',
      });
    }

    let linkedGoal = null;
    if (req.body.goal_id) {
      linkedGoal = await WeeklyGoal.findOne({
        where: { id: req.body.goal_id, user_id: req.user.id },
      });
      if (!linkedGoal) {
        return res.status(404).json({
          success: false,
          message: 'Target mingguan tidak ditemukan.',
        });
      }
    }

    if (nextCategory === 'Tugas Kampus' && !nextDeadline) {
      return res.status(400).json({
        success: false,
        message: 'Deadline wajib diisi untuk Tugas Kampus.',
      });
    }

    if (nextCategory === 'Belajar Mandiri' && !nextDeadline) {
      const weekEnd = linkedGoal
        ? linkedGoal.week_end_date
        : resolveWeekPeriod({ weekStartDate: nextDate || undefined }).week_end_date;
      nextDeadline = `${weekEnd}T23:59:00+07:00`;
    }

    if (hasAllSchedule) {
      const conflict = await findTimeCollision({
        userId: req.user.id,
        scheduledDate: nextDate,
        startTime: nextStart,
        endTime: nextEnd,
        excludeTaskId: task.id,
      });

      if (conflict) {
        return res.status(409).json({
          success: false,
          message: 'Waktu bertabrakan dengan jadwal yang ada',
        });
      }
    }

    await task.update({
      title: req.body.title ?? task.title,
      category: nextCategory,
      sub_type: req.body.sub_type === undefined ? task.sub_type : req.body.sub_type || null,
      goal_id: req.body.goal_id === undefined ? task.goal_id : req.body.goal_id,
      scheduled_date: nextDate,
      start_time: nextStart,
      end_time: nextEnd,
      deadline: nextDeadline,
      status: req.body.status ?? task.status,
      is_ai_recommended: req.body.is_ai_recommended ?? task.is_ai_recommended,
    });

    return res.json({
      success: true,
      message: 'Aktivitas Berhasil Diperbarui',
      data: task,
    });
  } catch (error) {
    return next(error);
  }
}

async function completeTask(req, res, next) {
  try {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId)) {
      return res.status(400).json({
        success: false,
        message: 'ID aktivitas tidak valid.',
      });
    }

    const task = await Task.findOne({
      where: { id: taskId, user_id: req.user.id },
    });

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Aktivitas tidak ditemukan.',
      });
    }

    const prevStatus = task.status;
    const {
      is_submitted,
      run_distance_km,
      run_pace,
      overtime_minutes,
      actual_end_time,
      proof_photo_path,
    } = req.body;

    let nextStatus = req.body.status ?? 'Selesai';
    if (task.category === 'Tugas Kampus' && is_submitted === false && !req.body.status) {
      nextStatus = 'Tidak Mengumpulkan';
    }

    let nextRunDuration = task.run_duration_minutes;
    if (task.category === 'Lari' && run_distance_km !== undefined && run_pace !== undefined) {
      nextRunDuration = Number((run_distance_km * run_pace).toFixed(2));
    }

    let nextOvertime = task.overtime_minutes;
    if (overtime_minutes !== undefined) {
      nextOvertime = overtime_minutes;
    } else if (task.category === 'Hiburan Pribadi' && actual_end_time) {
      const diffSec = toSeconds(normalizeTime(actual_end_time)) - toSeconds(task.end_time);
      nextOvertime = Math.max(0, Math.round(diffSec / 60));
    }

    await task.update({
      status: nextStatus,
      is_submitted: is_submitted === undefined ? task.is_submitted : is_submitted,
      run_distance_km: run_distance_km === undefined ? task.run_distance_km : run_distance_km,
      run_pace: run_pace === undefined ? task.run_pace : run_pace,
      run_duration_minutes: nextRunDuration,
      overtime_minutes: nextOvertime,
      proof_photo_path: proof_photo_path === undefined ? task.proof_photo_path : proof_photo_path || null,
    });

    if (task.goal_id && prevStatus !== 'Selesai' && nextStatus === 'Selesai') {
      const goal = await WeeklyGoal.findOne({
        where: { id: task.goal_id, user_id: req.user.id },
      });
      if (goal) {
        let delta = 0;
        if (goal.unit === 'task') {
          delta = 1;
        } else if (goal.unit === 'menit') {
          const durationMinutes =
            nextRunDuration !== null
              ? Number(nextRunDuration)
              : Math.max(0, (toSeconds(task.end_time) - toSeconds(task.start_time)) / 60);
          delta = durationMinutes;
        } else if (goal.unit === 'jam') {
          const durationMinutes = Math.max(0, (toSeconds(task.end_time) - toSeconds(task.start_time)) / 60);
          delta = Number((durationMinutes / 60).toFixed(2));
        }

        const updatedValue = Number((Number(goal.current_value) + delta).toFixed(2));
        await goal.update({ current_value: updatedValue });
      }
    }

    return res.json({
      success: true,
      message: 'Status aktivitas berhasil diperbarui.',
      data: task,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteTask(req, res, next) {
  try {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId)) {
      return res.status(400).json({
        success: false,
        message: 'ID aktivitas tidak valid.',
      });
    }

    const task = await Task.findOne({
      where: { id: taskId, user_id: req.user.id },
    });

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Aktivitas tidak ditemukan.',
      });
    }

    await task.destroy();

    return res.json({
      success: true,
      message: 'Aktivitas Berhasil Dihapus',
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getTasks,
  getTimeline,
  getTaskById,
  createTask,
  updateTask,
  completeTask,
  deleteTask,
  findTimeCollision,
  getDayNameFromDate,
};
