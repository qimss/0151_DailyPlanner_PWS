const Joi = require('joi');

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;
const ALLOWED_CATEGORIES = ['Kuliah', 'Praktikum', 'Lainnya'];
const ALLOWED_DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

function toSeconds(timeStr) {
  const parts = timeStr.split(':').map(Number);
  return parts[0] * 3600 + parts[1] * 60 + (parts[2] || 0);
}

const timeField = Joi.string().pattern(TIME_REGEX).messages({
  'string.pattern.base': 'Format jam harus HH:MM atau HH:MM:SS (contoh: 08:00 atau 08:00:00).',
  'any.required': 'Jam wajib diisi.',
  'string.empty': 'Jam wajib diisi.',
});

const createRoutineSchema = Joi.object({
  title: Joi.string().trim().min(1).max(100).required().messages({
    'string.max': 'Judul rutinitas maksimal 100 karakter.',
    'any.required': 'Judul rutinitas wajib diisi.',
    'string.empty': 'Judul rutinitas wajib diisi.',
  }),
  category: Joi.string()
    .valid(...ALLOWED_CATEGORIES)
    .required()
    .messages({
      'any.only': 'Kategori harus Kuliah, Praktikum, atau Lainnya.',
      'any.required': 'Kategori wajib dipilih.',
    }),
  day_of_week: Joi.string()
    .valid(...ALLOWED_DAYS)
    .required()
    .messages({
      'any.only': 'Hari harus Senin sampai Minggu.',
      'any.required': 'Hari wajib dipilih.',
    }),
  start_time: timeField.required(),
  end_time: timeField.required(),
  location: Joi.string().trim().max(100).allow('', null).optional().messages({
    'string.max': 'Lokasi maksimal 100 karakter.',
  }),
}).custom((value, helpers) => {
  if (toSeconds(value.end_time) <= toSeconds(value.start_time)) {
    return helpers.message('Jam selesai harus lebih besar dari jam mulai.');
  }
  return value;
});

const updateRoutineSchema = Joi.object({
  title: Joi.string().trim().min(1).max(100).optional().messages({
    'string.max': 'Judul rutinitas maksimal 100 karakter.',
    'string.empty': 'Judul rutinitas tidak boleh kosong.',
  }),
  category: Joi.string()
    .valid(...ALLOWED_CATEGORIES)
    .optional()
    .messages({
      'any.only': 'Kategori harus Kuliah, Praktikum, atau Lainnya.',
    }),
  day_of_week: Joi.string()
    .valid(...ALLOWED_DAYS)
    .optional()
    .messages({
      'any.only': 'Hari harus Senin sampai Minggu.',
    }),
  start_time: timeField.optional(),
  end_time: timeField.optional(),
  location: Joi.string().trim().max(100).allow('', null).optional().messages({
    'string.max': 'Lokasi maksimal 100 karakter.',
  }),
}).min(1).messages({
  'object.min': 'Minimal satu data harus dikirim untuk diperbarui.',
});

const listRoutineQuerySchema = Joi.object({
  day_of_week: Joi.string()
    .valid(...ALLOWED_DAYS)
    .optional(),
  category: Joi.string()
    .valid(...ALLOWED_CATEGORIES)
    .optional(),
  search: Joi.string().trim().max(100).allow('').optional(),
});

module.exports = {
  createRoutineSchema,
  updateRoutineSchema,
  listRoutineQuerySchema,
  toSeconds,
};
