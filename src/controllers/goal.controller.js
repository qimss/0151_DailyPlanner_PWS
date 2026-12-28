const { Op } = require('sequelize');
const { WeeklyGoal, Task } = require('../models');

function formatDateUTC(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getMondaySundayRange(baseDate) {
  const d = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth(), baseDate.getUTCDate()));
  const day = d.getUTCDay(); // 0=Minggu, 1=Senin..6=Sabtu
  const diffToMonday = day === 0 ? -6 : 1 - day;

  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  return {
    week_start_date: formatDateUTC(monday),
    week_end_date: formatDateUTC(sunday),
  };
}

function resolveWeekPeriod({ period, weekStartDate }) {
  if (weekStartDate) {
    const [y, m, d] = weekStartDate.split('-').map(Number);
    return getMondaySundayRange(new Date(Date.UTC(y, m - 1, d)));
  }

  const now = new Date();
  const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (period === 'next_week') {
    base.setUTCDate(base.getUTCDate() + 7);
  }
  return getMondaySundayRange(base);
}

function getDefaultUnitForCategory(category) {
  switch (category) {
    case 'Lari':
      return 'menit';
    case 'Hiburan Pribadi':
      return 'menit';
    case 'Tugas Kampus':
    case 'Belajar Mandiri':
    default:
      return 'task';
  }
}

async function getGoals(req, res, next) {
  try {
    const { week_start, category, search } = req.query;
    const where = { user_id: req.user.id };

    if (week_start) where.week_start_date = week_start;
    if (category) where.category = category;
    if (search) {
      where.title = { [Op.iLike]: `%${search}%` };
    }

    const goals = await WeeklyGoal.findAll({
      where,
      include: [
        {
          model: Task,
          attributes: ['id', 'title', 'status', 'scheduled_date', 'start_time', 'end_time'],
          required: false,
        },
      ],
      order: [
        ['week_start_date', 'DESC'],
        ['createdAt', 'DESC'],
      ],
    });

    return res.json({
      success: true,
      message: goals.length === 0 ? 'Data Tidak Ditemukan' : 'Daftar target mingguan berhasil diambil.',
      data: goals,
    });
  } catch (error) {
    return next(error);
  }
}

async function getGoalById(req, res, next) {
  try {
    const goalId = Number(req.params.id);
    if (!Number.isInteger(goalId)) {
      return res.status(400).json({
        success: false,
        message: 'ID target tidak valid.',
      });
    }

    const goal = await WeeklyGoal.findOne({
      where: { id: goalId, user_id: req.user.id },
      include: [
        {
          model: Task,
          required: false,
        },
      ],
      order: [[Task, 'scheduled_date', 'ASC'], [Task, 'start_time', 'ASC']],
    });

    if (!goal) {
      return res.status(404).json({
        success: false,
        message: 'Target mingguan tidak ditemukan.',
      });
    }

    return res.json({
      success: true,
      message: 'Detail target mingguan berhasil diambil.',
      data: goal,
    });
  } catch (error) {
    return next(error);
  }
}

async function createGoal(req, res, next) {
  try {
    const { title, category, target_value, unit, period, week_start_date } = req.body;
    const { week_start_date: start, week_end_date: end } = resolveWeekPeriod({
      period,
      weekStartDate: week_start_date,
    });

    const goal = await WeeklyGoal.create({
      user_id: req.user.id,
      title,
      category,
      target_value,
      current_value: 0,
      unit: unit || getDefaultUnitForCategory(category),
      week_start_date: start,
      week_end_date: end,
    });

    return res.status(201).json({
      success: true,
      message: 'Target Mingguan Berhasil Dibuat',
      data: goal,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateGoal(req, res, next) {
  try {
    const goalId = Number(req.params.id);
    if (!Number.isInteger(goalId)) {
      return res.status(400).json({
        success: false,
        message: 'ID target tidak valid.',
      });
    }

    const goal = await WeeklyGoal.findOne({
      where: { id: goalId, user_id: req.user.id },
    });

    if (!goal) {
      return res.status(404).json({
        success: false,
        message: 'Target mingguan tidak ditemukan.',
      });
    }

    let nextStart = goal.week_start_date;
    let nextEnd = goal.week_end_date;
    if (req.body.period || req.body.week_start_date) {
      const range = resolveWeekPeriod({
        period: req.body.period,
        weekStartDate: req.body.week_start_date,
      });
      nextStart = range.week_start_date;
      nextEnd = range.week_end_date;
    }

    const nextCategory = req.body.category ?? goal.category;

    await goal.update({
      title: req.body.title ?? goal.title,
      category: nextCategory,
      target_value: req.body.target_value ?? goal.target_value,
      current_value: req.body.current_value ?? goal.current_value,
      unit: req.body.unit ?? goal.unit,
      week_start_date: nextStart,
      week_end_date: nextEnd,
    });

    return res.json({
      success: true,
      message: 'Target Berhasil Diperbarui',
      data: goal,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteGoal(req, res, next) {
  try {
    const goalId = Number(req.params.id);
    if (!Number.isInteger(goalId)) {
      return res.status(400).json({
        success: false,
        message: 'ID target tidak valid.',
      });
    }

    const goal = await WeeklyGoal.findOne({
      where: { id: goalId, user_id: req.user.id },
    });

    if (!goal) {
      return res.status(404).json({
        success: false,
        message: 'Target mingguan tidak ditemukan.',
      });
    }

    await goal.destroy();

    return res.json({
      success: true,
      message: 'Target Berhasil Dihapus',
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getGoals,
  getGoalById,
  createGoal,
  updateGoal,
  deleteGoal,
  resolveWeekPeriod,
};
