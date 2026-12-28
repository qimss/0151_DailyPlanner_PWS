const { Op } = require('sequelize');
const { User, Routine, Task } = require('../models');
const { recommendOrRescheduleSlots } = require('../services/gemini.service');
const { getDayNameFromDate } = require('./task.controller');

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;

function toMinutes(timeStr) {
  const parts = String(timeStr).split(':').map(Number);
  return parts[0] * 60 + parts[1];
}

function minutesToTime(totalMinutes) {
  const clamped = Math.max(0, Math.min(1439, Math.round(totalMinutes)));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}:00`;
}

function formatShortTime(timeStr) {
  return String(timeStr).slice(0, 5);
}

function getNowInWIB() {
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
  const roundedMinutes = Math.ceil((hour * 60 + minute) / 5) * 5;

  return {
    date,
    time,
    iso: `${date}T${time}:00+07:00`,
    roundedMinutes,
  };
}

function computeFreeSlots({ wakeTime, sleepTime, busyBlocks, durationMinutes, minStartMinutes = null }) {
  const wakeMinutes = toMinutes(wakeTime);
  const dayStart = minStartMinutes !== null ? Math.max(wakeMinutes, minStartMinutes) : wakeMinutes;
  const dayEnd = toMinutes(sleepTime) > wakeMinutes ? toMinutes(sleepTime) : 1439;

  if (dayStart >= dayEnd || dayEnd - dayStart < durationMinutes) {
    return [];
  }

  const sortedBusy = busyBlocks
    .map((b) => ({
      start: Math.max(dayStart, toMinutes(b.start_time)),
      end: Math.min(dayEnd, toMinutes(b.end_time)),
    }))
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start);

  const merged = [];
  for (const block of sortedBusy) {
    if (merged.length === 0 || block.start > merged[merged.length - 1].end) {
      merged.push({ ...block });
    } else {
      merged[merged.length - 1].end = Math.max(merged[merged.length - 1].end, block.end);
    }
  }

  const freeSlots = [];
  let cursor = dayStart;
  for (const block of merged) {
    if (block.start - cursor >= durationMinutes) {
      freeSlots.push({
        start_time: minutesToTime(cursor),
        end_time: minutesToTime(block.start),
        available_minutes: block.start - cursor,
      });
    }
    cursor = Math.max(cursor, block.end);
  }

  if (dayEnd - cursor >= durationMinutes) {
    freeSlots.push({
      start_time: minutesToTime(cursor),
      end_time: minutesToTime(dayEnd),
      available_minutes: dayEnd - cursor,
    });
  }

  return freeSlots;
}

function isSlotValidAndFree(option, freeSlots, durationMinutes) {
  if (!option || !TIME_REGEX.test(String(option.start_time || '')) || !TIME_REGEX.test(String(option.end_time || ''))) {
    return false;
  }
  const s = toMinutes(option.start_time);
  const e = toMinutes(option.end_time);
  if (e - s !== durationMinutes) return false;
  return freeSlots.some((slot) => s >= toMinutes(slot.start_time) && e <= toMinutes(slot.end_time));
}

function normalizeOptions(aiResult, freeSlots, durationMinutes, maxOptions = 3) {
  const rawOptions = Array.isArray(aiResult?.recommendations)
    ? aiResult.recommendations
    : Array.isArray(aiResult?.options)
      ? aiResult.options
      : [];

  const valid = [];
  const seen = new Set();

  for (const opt of rawOptions) {
    if (valid.length >= maxOptions) break;
    if (!isSlotValidAndFree(opt, freeSlots, durationMinutes)) continue;

    const start = minutesToTime(toMinutes(opt.start_time));
    const end = minutesToTime(toMinutes(opt.end_time));
    const key = `${start}-${end}`;
    if (seen.has(key)) continue;

    seen.add(key);
    valid.push({
      start_time: start,
      end_time: end,
      ai_reasoning: String(opt.ai_reasoning || 'Slot kosong sesuai preferensi jam aktif pengguna.').trim(),
    });
  }

  // Fallback deterministik: lengkapi dari slot kosong nyata bila AI gagal / mengembalikan < 3 opsi valid
  for (const slot of freeSlots) {
    if (valid.length >= maxOptions) break;
    const slotStart = toMinutes(slot.start_time);
    const slotEnd = toMinutes(slot.end_time);
    const startMin = slotStart;
    const endMin = startMin + durationMinutes;
    if (endMin > slotEnd) continue;

    const start = minutesToTime(startMin);
    const end = minutesToTime(endMin);
    const key = `${start}-${end}`;
    if (seen.has(key)) continue;

    seen.add(key);
    valid.push({
      start_time: start,
      end_time: end,
      ai_reasoning: `Slot kosong tersedia ${formatShortTime(start)}–${formatShortTime(end)} tanpa bentrok jadwal.`,
    });
  }

  return valid;
}

async function generateSlotOptions(payload, mode, freeSlots, durationMinutes) {
  try {
    const aiResult = await recommendOrRescheduleSlots(payload, mode);
    return {
      options: normalizeOptions(aiResult, freeSlots, durationMinutes, 3),
      usedFallback: false,
    };
  } catch (err) {
    console.warn(`Gemini fallback (${mode}):`, err.message);
    return {
      options: normalizeOptions(null, freeSlots, durationMinutes, 3),
      usedFallback: true,
    };
  }
}

async function getAiTasks(req, res, next) {
  try {
    const { date, category, status, search } = req.query;
    const where = {
      user_id: req.user.id,
      is_ai_recommended: true,
    };

    if (date) where.scheduled_date = date;
    if (category) where.category = category;
    if (status) where.status = status;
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
      message:
        tasks.length === 0
          ? 'Belum ada jadwal rekomendasi AI.'
          : 'Daftar jadwal rekomendasi AI berhasil diambil.',
      data: tasks,
    });
  } catch (error) {
    return next(error);
  }
}

async function recommendSlots(req, res, next) {
  try {
    const { title, category, scheduled_date, duration_minutes, deadline } = req.body;
    const dayOfWeek = getDayNameFromDate(scheduled_date);

    const [user, routines, tasks] = await Promise.all([
      User.findByPk(req.user.id),
      Routine.findAll({
        where: { user_id: req.user.id, day_of_week: dayOfWeek },
        order: [['start_time', 'ASC']],
      }),
      Task.findAll({
        where: { user_id: req.user.id, scheduled_date },
        order: [['start_time', 'ASC']],
      }),
    ]);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Pengguna tidak ditemukan.',
      });
    }

    const nowWib = getNowInWIB();
    if (scheduled_date < nowWib.date) {
      return res.status(400).json({
        success: false,
        message: 'Tanggal yang dipilih sudah terlewat. Pilih hari ini atau tanggal mendatang.',
      });
    }

    const busyBlocks = [
      ...routines.map((r) => ({ start_time: r.start_time, end_time: r.end_time })),
      ...tasks.map((t) => ({ start_time: t.start_time, end_time: t.end_time })),
    ];

    const freeSlots = computeFreeSlots({
      wakeTime: user.wake_time,
      sleepTime: user.sleep_time,
      busyBlocks,
      durationMinutes: duration_minutes,
      minStartMinutes: scheduled_date === nowWib.date ? nowWib.roundedMinutes : null,
    });

    if (freeSlots.length === 0) {
      return res.status(409).json({
        success: false,
        message:
          scheduled_date === nowWib.date
            ? 'Tidak ada slot waktu kosong yang tersisa untuk hari ini.'
            : 'Tidak ada slot waktu kosong yang cukup pada tanggal ini.',
      });
    }

    // Hanya metadata jadwal tanpa PII (tanpa nama lengkap/email)
    const payload = {
      title,
      category,
      scheduled_date,
      day_of_week: dayOfWeek,
      current_time_wib: nowWib.iso,
      duration_minutes,
      deadline: deadline || null,
      active_hours: {
        wake_time: formatShortTime(user.wake_time),
        sleep_time: formatShortTime(user.sleep_time),
      },
      productive_hours: {
        start: formatShortTime(user.productive_start),
        end: formatShortTime(user.productive_end),
      },
      free_slots: freeSlots.map((s) => ({
        start_time: formatShortTime(s.start_time),
        end_time: formatShortTime(s.end_time),
        available_minutes: s.available_minutes,
      })),
    };

    const { options, usedFallback } = await generateSlotOptions(
      payload,
      'recommend',
      freeSlots,
      duration_minutes
    );

    return res.json({
      success: true,
      message: usedFallback
        ? 'Rekomendasi slot waktu berhasil dibuat (fallback jadwal kosong).'
        : 'Rekomendasi 3 slot waktu AI berhasil dibuat.',
      data: {
        scheduled_date,
        day_of_week: dayOfWeek,
        duration_minutes,
        used_fallback: usedFallback,
        options,
        free_slots: freeSlots,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function rescheduleTask(req, res, next) {
  try {
    const { task_id, target_date, reason } = req.body;

    const task = await Task.findOne({
      where: { id: task_id, user_id: req.user.id },
    });

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Aktivitas tidak ditemukan.',
      });
    }

    const durationMinutes = Math.max(15, toMinutes(task.end_time) - toMinutes(task.start_time));
    const nextDate = target_date || task.scheduled_date;
    const dayOfWeek = getDayNameFromDate(nextDate);

    const [user, routines, otherTasks] = await Promise.all([
      User.findByPk(req.user.id),
      Routine.findAll({
        where: { user_id: req.user.id, day_of_week: dayOfWeek },
        order: [['start_time', 'ASC']],
      }),
      Task.findAll({
        where: {
          user_id: req.user.id,
          scheduled_date: nextDate,
          id: { [Op.ne]: task.id },
        },
        order: [['start_time', 'ASC']],
      }),
    ]);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Pengguna tidak ditemukan.',
      });
    }

    const nowWib = getNowInWIB();
    if (nextDate < nowWib.date) {
      return res.status(400).json({
        success: false,
        message: 'Tanggal tujuan penjadwalan ulang sudah terlewat.',
      });
    }

    const busyBlocks = [
      ...routines.map((r) => ({ start_time: r.start_time, end_time: r.end_time })),
      ...otherTasks.map((t) => ({ start_time: t.start_time, end_time: t.end_time })),
    ];

    const freeSlots = computeFreeSlots({
      wakeTime: user.wake_time,
      sleepTime: user.sleep_time,
      busyBlocks,
      durationMinutes,
      minStartMinutes: nextDate === nowWib.date ? nowWib.roundedMinutes : null,
    });

    if (freeSlots.length === 0) {
      return res.status(409).json({
        success: false,
        message:
          nextDate === nowWib.date
            ? 'Tidak ada slot waktu kosong yang tersisa untuk hari ini.'
            : 'Tidak ada slot waktu kosong yang cukup untuk penjadwalan ulang pada tanggal ini.',
      });
    }

    const payload = {
      title: task.title,
      category: task.category,
      status: task.status,
      current_time_wib: nowWib.iso,
      previous_schedule: {
        date: task.scheduled_date,
        start_time: formatShortTime(task.start_time),
        end_time: formatShortTime(task.end_time),
      },
      target_date: nextDate,
      day_of_week: dayOfWeek,
      duration_minutes: durationMinutes,
      deadline: task.deadline || null,
      reason: reason || null,
      active_hours: {
        wake_time: formatShortTime(user.wake_time),
        sleep_time: formatShortTime(user.sleep_time),
      },
      productive_hours: {
        start: formatShortTime(user.productive_start),
        end: formatShortTime(user.productive_end),
      },
      free_slots: freeSlots.map((s) => ({
        start_time: formatShortTime(s.start_time),
        end_time: formatShortTime(s.end_time),
        available_minutes: s.available_minutes,
      })),
    };

    const { options, usedFallback } = await generateSlotOptions(
      payload,
      'reschedule',
      freeSlots,
      durationMinutes
    );

    return res.json({
      success: true,
      message: usedFallback
        ? 'Rekomendasi penjadwalan ulang berhasil dibuat (fallback jadwal kosong).'
        : 'Rekomendasi penjadwalan ulang AI berhasil dibuat.',
      data: {
        task,
        target_date: nextDate,
        day_of_week: dayOfWeek,
        duration_minutes: durationMinutes,
        used_fallback: usedFallback,
        options,
        free_slots: freeSlots,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteAiTask(req, res, next) {
  try {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId)) {
      return res.status(400).json({
        success: false,
        message: 'ID aktivitas AI tidak valid.',
      });
    }

    const task = await Task.findOne({
      where: {
        id: taskId,
        user_id: req.user.id,
        is_ai_recommended: true,
      },
    });

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Jadwal rekomendasi AI tidak ditemukan.',
      });
    }

    await task.destroy();

    return res.json({
      success: true,
      message: 'Jadwal AI Berhasil Dihapus',
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAiTasks,
  recommendSlots,
  rescheduleTask,
  deleteAiTask,
};
