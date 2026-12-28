const Joi = require('joi');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_CATEGORIES = ['Tugas Kampus', 'Belajar Mandiri', 'Lari', 'Hiburan Pribadi'];
const ALLOWED_UNITS = ['task', 'menit', 'jam'];
const ALLOWED_PERIODS = ['this_week', 'next_week'];

const dateField = Joi.string().pattern(DATE_REGEX).messages({
  'string.pattern.base': 'Format tanggal harus YYYY-MM-DD (contoh: 2026-12-28).',
});

const createGoalSchema = Joi.object({
  title: Joi.string().trim().min(1).max(100).required().messages({
    'string.max': 'Judul target maksimal 100 karakter.',
    'any.required': 'Judul target wajib diisi.',
    'string.empty': 'Judul target wajib diisi.',
  }),
  category: Joi.string()
    .valid(...ALLOWED_CATEGORIES)
    .required()
    .messages({
      'any.only': 'Kategori harus Tugas Kampus, Belajar Mandiri, Lari, atau Hiburan Pribadi.',
      'any.required': 'Kategori wajib dipilih.',
    }),
  target_value: Joi.number().positive().max(999999).required().messages({
    'number.positive': 'Nominal target harus lebih besar dari 0.',
    'any.required': 'Nominal target wajib diisi.',
  }),
  unit: Joi.string()
    .valid(...ALLOWED_UNITS)
    .optional()
    .messages({
      'any.only': 'Satuan harus task, menit, atau jam.',
    }),
  period: Joi.string()
    .valid(...ALLOWED_PERIODS)
    .optional()
    .messages({
      'any.only': 'Periode harus this_week atau next_week.',
    }),
  week_start_date: dateField.optional(),
});

const updateGoalSchema = Joi.object({
  title: Joi.string().trim().min(1).max(100).optional().messages({
    'string.max': 'Judul target maksimal 100 karakter.',
    'string.empty': 'Judul target tidak boleh kosong.',
  }),
  category: Joi.string()
    .valid(...ALLOWED_CATEGORIES)
    .optional()
    .messages({
      'any.only': 'Kategori harus Tugas Kampus, Belajar Mandiri, Lari, atau Hiburan Pribadi.',
    }),
  target_value: Joi.number().positive().max(999999).optional().messages({
    'number.positive': 'Nominal target harus lebih besar dari 0.',
  }),
  current_value: Joi.number().min(0).max(999999).optional().messages({
    'number.min': 'Progres saat ini minimal 0.',
  }),
  unit: Joi.string()
    .valid(...ALLOWED_UNITS)
    .optional()
    .messages({
      'any.only': 'Satuan harus task, menit, atau jam.',
    }),
  period: Joi.string()
    .valid(...ALLOWED_PERIODS)
    .optional()
    .messages({
      'any.only': 'Periode harus this_week atau next_week.',
    }),
  week_start_date: dateField.optional(),
}).min(1).messages({
  'object.min': 'Minimal satu data harus dikirim untuk diperbarui.',
});

const listGoalQuerySchema = Joi.object({
  week_start: dateField.optional(),
  category: Joi.string()
    .valid(...ALLOWED_CATEGORIES)
    .optional(),
  search: Joi.string().trim().max(100).allow('').optional(),
});

module.exports = {
  createGoalSchema,
  updateGoalSchema,
  listGoalQuerySchema,
};
