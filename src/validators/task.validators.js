const Joi = require('joi');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;
const ALLOWED_CATEGORIES = ['Tugas Kampus', 'Belajar Mandiri', 'Lari', 'Hiburan Pribadi'];
const ALLOWED_STATUSES = ['Belum Selesai', 'Selesai', 'Terlambat', 'Tidak Mengumpulkan'];

function toSeconds(timeStr) {
  const parts = timeStr.split(':').map(Number);
  return parts[0] * 3600 + parts[1] * 60 + (parts[2] || 0);
}

const dateField = Joi.string().pattern(DATE_REGEX).messages({
  'string.pattern.base': 'Format tanggal harus YYYY-MM-DD (contoh: 2026-12-28).',
  'any.required': 'Tanggal wajib diisi.',
  'string.empty': 'Tanggal wajib diisi.',
});

const timeField = Joi.string().pattern(TIME_REGEX).messages({
  'string.pattern.base': 'Format jam harus HH:MM atau HH:MM:SS (contoh: 08:00 atau 08:00:00).',
  'any.required': 'Jam wajib diisi.',
  'string.empty': 'Jam wajib diisi.',
});

const createTaskSchema = Joi.object({
  title: Joi.string().trim().min(1).max(100).required().messages({
    'string.max': 'Judul aktivitas maksimal 100 karakter.',
    'any.required': 'Judul aktivitas wajib diisi.',
    'string.empty': 'Judul aktivitas wajib diisi.',
  }),
  category: Joi.string()
    .valid(...ALLOWED_CATEGORIES)
    .required()
    .messages({
      'any.only': 'Kategori harus Tugas Kampus, Belajar Mandiri, Lari, atau Hiburan Pribadi.',
      'any.required': 'Kategori wajib dipilih.',
    }),
  sub_type: Joi.string().trim().max(30).allow('', null).optional().messages({
    'string.max': 'Sub-tipe maksimal 30 karakter.',
  }),
  goal_id: Joi.number().integer().positive().allow(null).optional().messages({
    'number.base': 'goal_id harus berupa angka.',
  }),
  scheduled_date: dateField.allow(null).optional(),
  start_time: timeField.allow(null).optional(),
  end_time: timeField.allow(null).optional(),
  deadline: Joi.when('category', {
    is: 'Tugas Kampus',
    then: Joi.date().iso().required().messages({
      'any.required': 'Deadline wajib diisi untuk Tugas Kampus.',
      'date.format': 'Format deadline harus ISO date (contoh: 2026-12-30T23:59:00Z).',
    }),
    otherwise: Joi.date().iso().allow(null).optional().messages({
      'date.format': 'Format deadline harus ISO date.',
    }),
  }),
  is_ai_recommended: Joi.boolean().optional(),
}).custom((value, helpers) => {
  const hasAnySchedule = Boolean(value.scheduled_date || value.start_time || value.end_time);
  const hasAllSchedule = Boolean(value.scheduled_date && value.start_time && value.end_time);
  if (hasAnySchedule && !hasAllSchedule) {
    return helpers.message('Jika dijadwalkan, tanggal, jam mulai, dan jam selesai wajib diisi semua.');
  }
  if (hasAllSchedule && toSeconds(value.end_time) <= toSeconds(value.start_time)) {
    return helpers.message('Jam selesai harus lebih besar dari jam mulai.');
  }
  return value;
});

const updateTaskSchema = Joi.object({
  title: Joi.string().trim().min(1).max(100).optional().messages({
    'string.max': 'Judul aktivitas maksimal 100 karakter.',
    'string.empty': 'Judul aktivitas tidak boleh kosong.',
  }),
  category: Joi.string()
    .valid(...ALLOWED_CATEGORIES)
    .optional()
    .messages({
      'any.only': 'Kategori harus Tugas Kampus, Belajar Mandiri, Lari, atau Hiburan Pribadi.',
    }),
  sub_type: Joi.string().trim().max(30).allow('', null).optional().messages({
    'string.max': 'Sub-tipe maksimal 30 karakter.',
  }),
  goal_id: Joi.number().integer().positive().allow(null).optional(),
  scheduled_date: dateField.allow(null).optional(),
  start_time: timeField.allow(null).optional(),
  end_time: timeField.allow(null).optional(),
  deadline: Joi.date().iso().allow(null).optional().messages({
    'date.format': 'Format deadline harus ISO date.',
  }),
  status: Joi.string()
    .valid(...ALLOWED_STATUSES)
    .optional()
    .messages({
      'any.only': 'Status harus Belum Selesai, Selesai, Terlambat, atau Tidak Mengumpulkan.',
    }),
  is_ai_recommended: Joi.boolean().optional(),
}).min(1).messages({
  'object.min': 'Minimal satu data harus dikirim untuk diperbarui.',
});

const completeTaskSchema = Joi.object({
  status: Joi.string()
    .valid('Selesai', 'Terlambat', 'Tidak Mengumpulkan')
    .optional()
    .messages({
      'any.only': 'Status penyelesaian harus Selesai, Terlambat, atau Tidak Mengumpulkan.',
    }),
  is_submitted: Joi.boolean().optional(),
  run_distance_km: Joi.number().positive().max(500).optional().messages({
    'number.positive': 'Jarak lari harus lebih besar dari 0.',
  }),
  run_pace: Joi.number().positive().max(60).optional().messages({
    'number.positive': 'Pace lari harus lebih besar dari 0.',
  }),
  overtime_minutes: Joi.number().integer().min(0).max(1440).optional(),
  actual_end_time: timeField.optional(),
  proof_photo_path: Joi.string().trim().allow('', null).optional(),
});

const listTaskQuerySchema = Joi.object({
  date: dateField.optional(),
  category: Joi.string()
    .valid(...ALLOWED_CATEGORIES)
    .optional(),
  status: Joi.string()
    .valid(...ALLOWED_STATUSES)
    .optional(),
  is_ai_recommended: Joi.boolean().optional(),
  unscheduled: Joi.boolean().optional(),
  goal_id: Joi.number().integer().positive().optional(),
  search: Joi.string().trim().max(100).allow('').optional(),
});

const timelineQuerySchema = Joi.object({
  date: dateField.required(),
});

module.exports = {
  createTaskSchema,
  updateTaskSchema,
  completeTaskSchema,
  listTaskQuerySchema,
  timelineQuerySchema,
  toSeconds,
};
