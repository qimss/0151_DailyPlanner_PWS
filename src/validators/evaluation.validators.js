const Joi = require('joi');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const weekStartField = Joi.string().pattern(DATE_REGEX).messages({
  'string.pattern.base': 'Format week_start harus YYYY-MM-DD (contoh: 2026-12-28).',
});

const monthField = Joi.number().integer().min(1).max(12).messages({
  'number.min': 'Bulan harus antara 1 sampai 12.',
  'number.max': 'Bulan harus antara 1 sampai 12.',
});

const yearField = Joi.number().integer().min(2020).max(2100).messages({
  'number.min': 'Tahun tidak valid.',
  'number.max': 'Tahun tidak valid.',
});

const weeklyQuerySchema = Joi.object({
  week_start: weekStartField.optional(),
  month: monthField.optional(),
  year: yearField.optional(),
})
  .and('month', 'year')
  .messages({
    'object.and': 'Parameter month dan year harus dikirim bersamaan.',
  });

const calculateWeeklySchema = Joi.object({
  week_start: weekStartField.optional(),
});

const monthlyQuerySchema = Joi.object({
  month: monthField.optional(),
  year: yearField.optional(),
  search: Joi.string().trim().max(100).allow('').optional(),
});

module.exports = {
  weeklyQuerySchema,
  calculateWeeklySchema,
  monthlyQuerySchema,
};
