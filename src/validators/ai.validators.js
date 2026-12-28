const Joi = require('joi');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_CATEGORIES = ['Tugas Kampus', 'Belajar Mandiri', 'Lari', 'Hiburan Pribadi'];

const dateField = Joi.string().pattern(DATE_REGEX).messages({
  'string.pattern.base': 'Format tanggal harus YYYY-MM-DD (contoh: 2026-12-28).',
  'any.required': 'Tanggal wajib diisi.',
  'string.empty': 'Tanggal wajib diisi.',
});

const recommendSlotsSchema = Joi.object({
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
  scheduled_date: dateField.required(),
  duration_minutes: Joi.number().integer().min(15).max(480).required().messages({
    'number.min': 'Durasi minimal 15 menit.',
    'number.max': 'Durasi maksimal 480 menit (8 jam).',
    'any.required': 'Durasi wajib diisi.',
  }),
  deadline: Joi.date().iso().allow(null).optional().messages({
    'date.format': 'Format deadline harus ISO date.',
  }),
});

const ALLOWED_STATUSES = ['Belum Selesai', 'Selesai', 'Terlambat', 'Tidak Mengumpulkan'];

const listAiTasksQuerySchema = Joi.object({
  date: dateField.optional(),
  category: Joi.string()
    .valid(...ALLOWED_CATEGORIES)
    .optional(),
  status: Joi.string()
    .valid(...ALLOWED_STATUSES)
    .optional(),
  search: Joi.string().trim().max(100).allow('').optional(),
});

const rescheduleSchema = Joi.object({
  task_id: Joi.number().integer().positive().required().messages({
    'number.base': 'task_id harus berupa angka.',
    'any.required': 'task_id wajib diisi.',
  }),
  target_date: dateField.optional(),
  reason: Joi.string().trim().max(200).allow('', null).optional().messages({
    'string.max': 'Alasan maksimal 200 karakter.',
  }),
});

module.exports = {
  recommendSlotsSchema,
  rescheduleSchema,
  listAiTasksQuerySchema,
};
