const { Op } = require('sequelize');
const {
  User,
  Routine,
  Task,
  WeeklyGoal,
  WeeklyEvaluation,
  MonthlyEvaluation,
} = require('../src/models');

function getNowWIB() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = Number(map.hour === '24' ? '00' : map.hour);
  const minute = Number(map.minute);
  const date = `${map.year}-${map.month}-${map.day}`;
  const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  const weekday = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
  }).format(now);

  return {
    date,
    time,
    weekday,
    iso: `${date}T${time}:00+07:00`,
  };
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

async function buildUserContext(userId) {
  const nowWib = getNowWIB();
  const weekAhead = addDays(nowWib.date, 7);
  const weekBehind = addDays(nowWib.date, -7);

  const [
    user,
    routines,
    recentTasks,
    pendingTasks,
    weeklyGoals,
    weeklyEvaluations,
    monthlyEvaluations,
  ] = await Promise.all([
    User.findByPk(userId, {
      attributes: [
        'id',
        'nickname',
        'wake_time',
        'sleep_time',
        'productive_start',
        'productive_end',
      ],
    }),
    Routine.findAll({
      where: { user_id: userId },
      attributes: ['title', 'category', 'day_of_week', 'start_time', 'end_time', 'location'],
      order: [
        ['day_of_week', 'ASC'],
        ['start_time', 'ASC'],
      ],
    }),
    Task.findAll({
      where: {
        user_id: userId,
        scheduled_date: { [Op.between]: [weekBehind, weekAhead] },
      },
      attributes: [
        'title',
        'category',
        'scheduled_date',
        'start_time',
        'end_time',
        'deadline',
        'status',
        'is_ai_recommended',
      ],
      order: [
        ['scheduled_date', 'ASC'],
        ['start_time', 'ASC'],
      ],
      limit: 40,
    }),
    Task.findAll({
      where: {
        user_id: userId,
        status: { [Op.in]: ['Belum Selesai', 'Terlambat'] },
      },
      attributes: ['title', 'category', 'scheduled_date', 'start_time', 'end_time', 'deadline', 'status'],
      order: [['scheduled_date', 'ASC']],
      limit: 20,
    }),
    WeeklyGoal.findAll({
      where: { user_id: userId },
      attributes: ['title', 'category', 'target_value', 'current_value', 'unit', 'week_start_date', 'week_end_date'],
      order: [['week_start_date', 'DESC']],
      limit: 15,
    }),
    WeeklyEvaluation.findAll({
      where: { user_id: userId },
      attributes: ['week_start_date', 'completion_rate', 'total_score'],
      order: [['week_start_date', 'DESC']],
      limit: 4,
    }),
    MonthlyEvaluation.findAll({
      where: { user_id: userId },
      attributes: ['month', 'year', 'completion_rate', 'total_score', 'trend_status', 'ai_feedback'],
      order: [
        ['year', 'DESC'],
        ['month', 'DESC'],
      ],
      limit: 3,
    }),
  ]);

  if (!user) {
    return null;
  }

  return {
    current_time_wib: nowWib,
    user: user.get({ plain: true }),
    summary: {
      routines: routines.length,
      recent_tasks: recentTasks.length,
      pending_tasks: pendingTasks.length,
      weekly_goals: weeklyGoals.length,
      weekly_evaluations: weeklyEvaluations.length,
      monthly_evaluations: monthlyEvaluations.length,
    },
    routines: routines.map((r) => r.get({ plain: true })),
    tasks_window: recentTasks.map((t) => t.get({ plain: true })),
    pending_tasks: pendingTasks.map((t) => t.get({ plain: true })),
    weekly_goals: weeklyGoals.map((g) => g.get({ plain: true })),
    weekly_evaluations: weeklyEvaluations.map((e) => e.get({ plain: true })),
    monthly_evaluations: monthlyEvaluations.map((e) => e.get({ plain: true })),
  };
}

module.exports = {
  getNowWIB,
  buildUserContext,
};
