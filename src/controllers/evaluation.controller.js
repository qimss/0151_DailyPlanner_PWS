const { Op } = require('sequelize');
const { Task, WeeklyGoal, WeeklyEvaluation, MonthlyEvaluation } = require('../models');
const { resolveWeekPeriod } = require('./goal.controller');
const { generateMonthlyEvaluation } = require('../services/gemini.service');

const TASK_COMPLETE_POINTS = 10;
const TASK_LATE_PENALTY = 3;
const TASK_UNSUBMITTED_PENALTY = 5;
const STUDY_COMPLETE_POINTS = 10;
const DEFAULT_ENTERTAINMENT_QUOTA_MINUTES = 60;
const MIN_MONTHS_FOR_EVALUATION = 2;

function toMinutes(timeStr) {
  const parts = String(timeStr).split(':').map(Number);
  return parts[0] * 60 + parts[1];
}

function getMonthDateRange(year, month) {
  const paddedMonth = String(month).padStart(2, '0');
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    startDate: `${year}-${paddedMonth}-01`,
    endDate: `${year}-${paddedMonth}-${String(lastDay).padStart(2, '0')}`,
  };
}

function roundTwo(value) {
  return Number(Number(value).toFixed(2));
}

function computeScoresFromTasks(
  tasks,
  entertainmentQuotaMinutes = DEFAULT_ENTERTAINMENT_QUOTA_MINUTES,
  runTargetMinutes = 0
) {
  if (tasks.length === 0) {
    return {
      completion_rate: 0,
      score_tugas: 0,
      score_belajar: 0,
      score_lari: 0,
      score_hiburan: 0,
      total_score: 0,
    };
  }

  let completedAll = 0;
  let tugasCompleted = 0;
  let tugasLate = 0;
  let tugasUnsubmitted = 0;
  let belajarCompleted = 0;
  let belajarLate = 0;
  let belajarUnsubmitted = 0;
  let runMinutes = 0;
  let entertainmentMinutes = 0;
  let overtimeMinutes = 0;

  for (const task of tasks) {
    if (task.status === 'Selesai') {
      completedAll += 1;
    }

    if (task.category === 'Tugas Kampus') {
      if (task.status === 'Selesai') tugasCompleted += 1;
      else if (task.status === 'Terlambat') tugasLate += 1;
      else if (task.status === 'Tidak Mengumpulkan') tugasUnsubmitted += 1;
    } else if (task.category === 'Belajar Mandiri') {
      if (task.status === 'Selesai') belajarCompleted += 1;
      else if (task.status === 'Terlambat') belajarLate += 1;
      else if (task.status === 'Tidak Mengumpulkan') belajarUnsubmitted += 1;
    } else if (task.category === 'Lari') {
      if (task.run_duration_minutes !== null && task.run_duration_minutes !== undefined) {
        runMinutes += Number(task.run_duration_minutes);
      } else if (task.status === 'Selesai' && task.start_time && task.end_time) {
        runMinutes += Math.max(0, toMinutes(task.end_time) - toMinutes(task.start_time));
      }
    } else if (task.category === 'Hiburan Pribadi') {
      if (task.start_time && task.end_time) {
        entertainmentMinutes += Math.max(0, toMinutes(task.end_time) - toMinutes(task.start_time));
      }
      overtimeMinutes += Number(task.overtime_minutes || 0);
    }
  }

  const scoreTugas = Math.max(
    0,
    tugasCompleted * TASK_COMPLETE_POINTS -
      tugasLate * TASK_LATE_PENALTY -
      tugasUnsubmitted * TASK_UNSUBMITTED_PENALTY
  );
  const scoreBelajar = Math.max(
    0,
    belajarCompleted * STUDY_COMPLETE_POINTS -
      belajarLate * TASK_LATE_PENALTY -
      belajarUnsubmitted * TASK_UNSUBMITTED_PENALTY
  );
  // Karma Lari: potong poin sebesar kekurangan dari target mingguan (min 0)
  const runShortfall = Math.max(0, runTargetMinutes - runMinutes);
  const scoreLari = Math.max(0, runMinutes - runShortfall);
  // Karma Hiburan: potong overtime per sesi + kelebihan total durasi dari kuota mingguan (min 0)
  const weeklyExcessEntertainment = Math.max(0, entertainmentMinutes - entertainmentQuotaMinutes);
  const scoreHiburan = Math.max(
    0,
    entertainmentQuotaMinutes - overtimeMinutes - weeklyExcessEntertainment
  );
  const totalScore = Math.max(0, scoreTugas + scoreBelajar + scoreLari + scoreHiburan);
  const completionRate = tasks.length === 0 ? 0 : (completedAll / tasks.length) * 100;

  return {
    completion_rate: roundTwo(completionRate),
    score_tugas: roundTwo(scoreTugas),
    score_belajar: roundTwo(scoreBelajar),
    score_lari: roundTwo(scoreLari),
    score_hiburan: roundTwo(scoreHiburan),
    total_score: roundTwo(totalScore),
  };
}

function getRunTargetMinutes(goals) {
  const runGoal = goals.find((g) => g.category === 'Lari');
  if (!runGoal) return 0;

  const value = Number(runGoal.target_value || 0);
  if (runGoal.unit === 'jam') return Math.max(0, value * 60);
  if (runGoal.unit === 'menit') return Math.max(0, value);
  return 0;
}

function getEntertainmentQuotaMinutes(goals) {
  const entertainmentGoal = goals.find((g) => g.category === 'Hiburan Pribadi');
  if (!entertainmentGoal) return DEFAULT_ENTERTAINMENT_QUOTA_MINUTES;

  const value = Number(entertainmentGoal.target_value || 0);
  if (entertainmentGoal.unit === 'jam') return Math.max(0, value * 60);
  if (entertainmentGoal.unit === 'menit') return Math.max(0, value);
  return DEFAULT_ENTERTAINMENT_QUOTA_MINUTES;
}

function buildFallbackFeedback({ currentTotal, currentRate, previousEval, summaryCounts }) {
  let trendStatus = 'STABLE';
  if (previousEval) {
    const prevTotal = Number(previousEval.total_score || 0);
    if (currentTotal > prevTotal + 5) trendStatus = 'UP';
    else if (currentTotal < prevTotal - 5) trendStatus = 'DOWN';
  }

  const lines = [
    `Kondisi Umum:\nBulan ini tercatat ${summaryCounts.total} aktivitas dengan tingkat penyelesaian ${currentRate}% (total skor ${currentTotal}). Tren produktivitas berada pada status ${trendStatus}.`,
    `Kekuatan Utama:\nSebanyak ${summaryCounts.completed} aktivitas berhasil diselesaikan dan total durasi lari tercatat ${summaryCounts.runMinutes} menit.`,
    `Yang Perlu Diperbaiki:\nTerdapat ${summaryCounts.late} aktivitas terlambat, ${summaryCounts.unsubmitted} tugas tidak mengumpulkan, dan total overtime hiburan ${summaryCounts.overtimeMinutes} menit.`,
    `Saran Konkret Bulan Depan:\n1. Jadwalkan Tugas Kampus minimal H-2 deadline di jam produktif.\n2. Jaga konsistensi aktivitas Belajar Mandiri dan Lari tiap minggu.\n3. Pasang pengingat selesai 10 menit sebelum batas waktu hiburan.`,
  ];

  return {
    trend_status: trendStatus,
    ai_feedback: lines.join('\n\n'),
  };
}

function summarizeActivities(tasks) {
  let completed = 0;
  let late = 0;
  let unsubmitted = 0;
  let pending = 0;
  let runMinutes = 0;
  let overtimeMinutes = 0;

  for (const t of tasks) {
    if (t.status === 'Selesai') completed += 1;
    else if (t.status === 'Terlambat') late += 1;
    else if (t.status === 'Tidak Mengumpulkan') unsubmitted += 1;
    else pending += 1;

    if (t.category === 'Lari' && t.run_duration_minutes) {
      runMinutes += Number(t.run_duration_minutes);
    }
    if (t.category === 'Hiburan Pribadi' && t.overtime_minutes) {
      overtimeMinutes += Number(t.overtime_minutes);
    }
  }

  return {
    total: tasks.length,
    completed,
    late,
    unsubmitted,
    pending,
    runMinutes: roundTwo(runMinutes),
    overtimeMinutes,
  };
}

async function getDistinctMonthCount(userId) {
  const [tasks, monthlyEvals] = await Promise.all([
    Task.findAll({
      where: { user_id: userId },
      attributes: ['scheduled_date'],
    }),
    MonthlyEvaluation.findAll({
      where: { user_id: userId },
      attributes: ['year', 'month'],
    }),
  ]);

  const months = new Set();
  for (const t of tasks) {
    if (t.scheduled_date) months.add(String(t.scheduled_date).slice(0, 7));
  }
  for (const e of monthlyEvals) {
    months.add(`${e.year}-${String(e.month).padStart(2, '0')}`);
  }
  return months.size;
}

async function getWeeklyEvaluations(req, res, next) {
  try {
    const { week_start, month, year } = req.query;
    const where = { user_id: req.user.id };

    if (week_start) {
      const range = resolveWeekPeriod({ weekStartDate: week_start });
      where.week_start_date = range.week_start_date;
    } else if (month && year) {
      const { startDate, endDate } = getMonthDateRange(Number(year), Number(month));
      where.week_start_date = { [Op.between]: [startDate, endDate] };
    }

    const evaluations = await WeeklyEvaluation.findAll({
      where,
      order: [['week_start_date', 'DESC']],
    });

    return res.json({
      success: true,
      message: evaluations.length === 0 ? 'Data Tidak Ditemukan' : 'Daftar evaluasi mingguan berhasil diambil.',
      data: evaluations,
    });
  } catch (error) {
    return next(error);
  }
}

async function calculateWeeklyEvaluation(req, res, next) {
  try {
    const weekStartInput = req.query.week_start || req.body?.week_start;
    const { week_start_date, week_end_date } = resolveWeekPeriod({ weekStartDate: weekStartInput });

    const [tasks, goals] = await Promise.all([
      Task.findAll({
        where: {
          user_id: req.user.id,
          scheduled_date: { [Op.between]: [week_start_date, week_end_date] },
        },
        order: [['scheduled_date', 'ASC'], ['start_time', 'ASC']],
      }),
      WeeklyGoal.findAll({
        where: {
          user_id: req.user.id,
          week_start_date,
        },
      }),
    ]);

    const quotaMinutes = getEntertainmentQuotaMinutes(goals);
    const runTargetMinutes = getRunTargetMinutes(goals);
    const scores = computeScoresFromTasks(tasks, quotaMinutes, runTargetMinutes);

    const [evaluation, created] = await WeeklyEvaluation.findOrCreate({
      where: {
        user_id: req.user.id,
        week_start_date,
        week_end_date,
      },
      defaults: {
        user_id: req.user.id,
        week_start_date,
        week_end_date,
        ...scores,
      },
    });

    if (!created) {
      await evaluation.update(scores);
    }

    return res.status(created ? 201 : 200).json({
      success: true,
      message: 'Evaluasi mingguan berhasil dihitung.',
      data: evaluation,
    });
  } catch (error) {
    return next(error);
  }
}

async function getMonthlyEvaluations(req, res, next) {
  try {
    const { month, year, search } = req.query;
    const where = { user_id: req.user.id };

    if (month) where.month = Number(month);
    if (year) where.year = Number(year);
    if (search) {
      where[Op.or] = [
        { ai_feedback: { [Op.iLike]: `%${search}%` } },
        { trend_status: { [Op.iLike]: `%${search}%` } },
      ];
    }

    const evaluations = await MonthlyEvaluation.findAll({
      where,
      order: [
        ['year', 'DESC'],
        ['month', 'DESC'],
      ],
    });

    return res.json({
      success: true,
      message: evaluations.length === 0 ? 'Data Tidak Ditemukan' : 'Arsip evaluasi bulanan berhasil diambil.',
      data: evaluations,
    });
  } catch (error) {
    return next(error);
  }
}

async function getMonthlyEvaluationById(req, res, next) {
  try {
    const evalId = Number(req.params.id);
    if (!Number.isInteger(evalId)) {
      return res.status(400).json({
        success: false,
        message: 'ID evaluasi bulanan tidak valid.',
      });
    }

    const evaluation = await MonthlyEvaluation.findOne({
      where: { id: evalId, user_id: req.user.id },
    });

    if (!evaluation) {
      return res.status(404).json({
        success: false,
        message: 'Evaluasi bulanan tidak ditemukan.',
      });
    }

    return res.json({
      success: true,
      message: 'Detail evaluasi bulanan berhasil diambil.',
      data: evaluation,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteMonthlyEvaluation(req, res, next) {
  try {
    const evalId = Number(req.params.id);
    if (!Number.isInteger(evalId)) {
      return res.status(400).json({
        success: false,
        message: 'ID evaluasi bulanan tidak valid.',
      });
    }

    const evaluation = await MonthlyEvaluation.findOne({
      where: { id: evalId, user_id: req.user.id },
    });

    if (!evaluation) {
      return res.status(404).json({
        success: false,
        message: 'Evaluasi bulanan tidak ditemukan.',
      });
    }

    await evaluation.destroy();

    return res.json({
      success: true,
      message: 'Evaluasi bulanan berhasil dihapus.',
    });
  } catch (error) {
    return next(error);
  }
}

async function getCurrentMonthlyEvaluation(req, res, next) {
  try {
    const now = new Date();
    const year = Number(req.query.year) || now.getUTCFullYear();
    const month = Number(req.query.month) || now.getUTCMonth() + 1;
    const { startDate, endDate } = getMonthDateRange(year, month);

    const [activities, weeklyEvaluations, distinctMonthsCount] = await Promise.all([
      Task.findAll({
        where: {
          user_id: req.user.id,
          scheduled_date: { [Op.between]: [startDate, endDate] },
        },
        order: [['scheduled_date', 'ASC'], ['start_time', 'ASC']],
      }),
      WeeklyEvaluation.findAll({
        where: {
          user_id: req.user.id,
          week_start_date: { [Op.between]: [startDate, endDate] },
        },
        order: [['week_start_date', 'ASC']],
      }),
      getDistinctMonthCount(req.user.id),
    ]);

    const summary = summarizeActivities(activities);

    if (distinctMonthsCount < MIN_MONTHS_FOR_EVALUATION) {
      return res.json({
        success: true,
        message: 'Evaluasi Butuh Minimal 2 Bulan Data',
        data: {
          eligible: false,
          from_cache: false,
          month,
          year,
          evaluation: null,
          weekly_evaluations: weeklyEvaluations,
          activity_summary: summary,
          activities,
        },
      });
    }

    const cached = await MonthlyEvaluation.findOne({
      where: { user_id: req.user.id, year, month },
    });

    const history3Months = await MonthlyEvaluation.findAll({
      where: {
        user_id: req.user.id,
        [Op.or]: [
          { year: { [Op.lt]: year } },
          { year, month: { [Op.lte]: month } },
        ],
      },
      order: [
        ['year', 'DESC'],
        ['month', 'DESC'],
      ],
      limit: 3,
    });

    if (cached) {
      return res.json({
        success: true,
        message: 'Evaluasi bulanan dimuat dari cache.',
        data: {
          eligible: true,
          from_cache: true,
          used_fallback: false,
          month,
          year,
          evaluation: cached,
          weekly_evaluations: weeklyEvaluations,
          history_3_months: history3Months,
          activity_summary: summary,
          activities,
        },
      });
    }

    const scores =
      weeklyEvaluations.length > 0
        ? {
            score_tugas: roundTwo(weeklyEvaluations.reduce((s, w) => s + Number(w.score_tugas), 0)),
            score_belajar: roundTwo(weeklyEvaluations.reduce((s, w) => s + Number(w.score_belajar), 0)),
            score_lari: roundTwo(weeklyEvaluations.reduce((s, w) => s + Number(w.score_lari), 0)),
            score_hiburan: roundTwo(weeklyEvaluations.reduce((s, w) => s + Number(w.score_hiburan), 0)),
            total_score: roundTwo(weeklyEvaluations.reduce((s, w) => s + Number(w.total_score), 0)),
            completion_rate: roundTwo(
              weeklyEvaluations.reduce((s, w) => s + Number(w.completion_rate), 0) / weeklyEvaluations.length
            ),
          }
        : computeScoresFromTasks(activities);

    const previousEval = history3Months[0] || null;

    // Hanya kirim metadata agregat & judul singkat tanpa PII
    const aiPayload = {
      period: { year, month },
      current_metrics: scores,
      activity_summary: summary,
      recent_history: history3Months.map((h) => ({
        year: h.year,
        month: h.month,
        total_score: Number(h.total_score),
        completion_rate: Number(h.completion_rate),
        trend_status: h.trend_status,
      })),
    };

    let aiOutput;
    let usedFallback = false;
    try {
      aiOutput = await generateMonthlyEvaluation(aiPayload);
    } catch (err) {
      console.warn('Gemini evaluation fallback:', err.message);
      usedFallback = true;
      aiOutput = buildFallbackFeedback({
        currentTotal: scores.total_score,
        currentRate: scores.completion_rate,
        previousEval,
        summaryCounts: summary,
      });
    }

    const evaluation = await MonthlyEvaluation.create({
      user_id: req.user.id,
      month,
      year,
      completion_rate: scores.completion_rate,
      score_tugas: scores.score_tugas,
      score_belajar: scores.score_belajar,
      score_lari: scores.score_lari,
      score_hiburan: scores.score_hiburan,
      total_score: scores.total_score,
      trend_status: aiOutput.trend_status,
      ai_feedback: aiOutput.ai_feedback,
    });

    const updatedHistory = [evaluation, ...history3Months].slice(0, 3);

    return res.status(201).json({
      success: true,
      message: usedFallback
        ? 'Evaluasi bulanan berhasil dibuat (fallback lokal).'
        : 'Evaluasi bulanan AI berhasil dibuat.',
      data: {
        eligible: true,
        from_cache: false,
        used_fallback: usedFallback,
        month,
        year,
        evaluation,
        weekly_evaluations: weeklyEvaluations,
        history_3_months: updatedHistory,
        activity_summary: summary,
        activities,
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getWeeklyEvaluations,
  calculateWeeklyEvaluation,
  getMonthlyEvaluations,
  getMonthlyEvaluationById,
  getCurrentMonthlyEvaluation,
  deleteMonthlyEvaluation,
  computeScoresFromTasks,
};
