const { Op } = require('sequelize');
const { Task, Routine, WeeklyGoal } = require('../models');
const { toSeconds } = require('../validators/task.validators');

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
    const { date, category, status, is_ai_recommended, search } = req.query;
    const where = { user_id: req.user.id };

    if (date) where.scheduled_date = date;
    if (category) where.category = category;
    if (status) where.status = status;
    if (is_ai_recommended !== undefined) where.is_ai_recommended = is_ai_recommended;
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
    const { title, category, sub_type, goal_id, scheduled_date, deadline, is_ai_recommended } = req.body;
    const start_time = normalizeTime(req.body.start_time);
    const end_time = normalizeTime(req.body.end_time);

    if (goal_id) {
      const goal = await WeeklyGoal.findOne({
        where: { id: goal_id, user_id: req.user.id },
      });
      if (!goal) {
        return res.status(404).json({
          success: false,
          message: 'Target mingguan tidak ditemukan.',
        });
      }
    }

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

    const task = await Task.create({
      user_id: req.user.id,
      goal_id: goal_id ?? null,
      title,
      category,
      sub_type: sub_type || null,
      scheduled_date,
      start_time,
      end_time,
      deadline: deadline ?? null,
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
    const nextDate = req.body.scheduled_date ?? task.scheduled_date;
    const nextStart = req.body.start_time ? normalizeTime(req.body.start_time) : task.start_time;
    const nextEnd = req.body.end_time ? normalizeTime(req.body.end_time) : task.end_time;
    const nextDeadline = req.body.deadline === undefined ? task.deadline : req.body.deadline;

    if (toSeconds(nextEnd) <= toSeconds(nextStart)) {
      return res.status(400).json({
        success: false,
        message: 'Jam selesai harus lebih besar dari jam mulai.',
      });
    }

    if (nextCategory === 'Tugas Kampus' && !nextDeadline) {
      return res.status(400).json({
        success: false,
        message: 'Deadline wajib diisi untuk Tugas Kampus.',
      });
    }

    if (req.body.goal_id) {
      const goal = await WeeklyGoal.findOne({
        where: { id: req.body.goal_id, user_id: req.user.id },
      });
      if (!goal) {
        return res.status(404).json({
          success: false,
          message: 'Target mingguan tidak ditemukan.',
        });
      }
    }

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
