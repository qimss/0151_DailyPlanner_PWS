const Joi = require('joi');

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;

function toSeconds(timeStr) {
  const parts = timeStr.split(':').map(Number);
  return parts[0] * 3600 + parts[1] * 60 + (parts[2] || 0);
}

const timeSchema = Joi.string().pattern(TIME_REGEX).messages({
  'string.pattern.base': 'Format jam harus HH:MM atau HH:MM:SS (contoh: 08:00 atau 08:00:00).',
});

const checkEmailSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().required().messages({
    'string.email': 'Format email tidak valid.',
    'any.required': 'Email wajib diisi.',
    'string.empty': 'Email wajib diisi.',
  }),
});

const DEFAULT_DAILY_SCHEDULE = {
  wake_time: '06:00:00',
  sleep_time: '22:00:00',
  productive_start: '06:59:00',
  productive_end: '21:59:00',
};

function validateDailySchedule({ wake_time, sleep_time, productive_start, productive_end }) {
  if (wake_time && sleep_time && toSeconds(sleep_time) <= toSeconds(wake_time)) {
    return 'Jam tidur harus lebih besar dari jam bangun.';
  }
  if (productive_start && productive_end && toSeconds(productive_end) <= toSeconds(productive_start)) {
    return 'Jam selesai produktif harus lebih besar dari jam mulai produktif.';
  }
  if (wake_time && productive_start && toSeconds(productive_start) < toSeconds(wake_time)) {
    return 'Jam mulai produktif tidak boleh lebih awal dari jam bangun.';
  }
  if (sleep_time && productive_end && toSeconds(productive_end) > toSeconds(sleep_time)) {
    return 'Jam selesai produktif tidak boleh melewati jam tidur.';
  }
  return null;
}

function validateScheduleInSchema(value, helpers) {
  const scheduleError = validateDailySchedule(value);
  return scheduleError ? helpers.message(scheduleError) : value;
}

const registerSchema = Joi.object({
  nickname: Joi.string().trim().min(2).max(50).required().messages({
    'string.min': 'Nickname minimal 2 karakter.',
    'string.max': 'Nickname maksimal 50 karakter.',
    'any.required': 'Nickname wajib diisi.',
    'string.empty': 'Nickname wajib diisi.',
  }),
  email: Joi.string().trim().lowercase().email().required().messages({
    'string.email': 'Format email tidak valid.',
    'any.required': 'Email wajib diisi.',
    'string.empty': 'Email wajib diisi.',
  }),
  password: Joi.string().min(6).required().messages({
    'string.min': 'Password minimal 6 karakter.',
    'any.required': 'Password wajib diisi.',
    'string.empty': 'Password wajib diisi.',
  }),
  wake_time: timeSchema.optional(),
  sleep_time: timeSchema.optional(),
  productive_start: timeSchema.optional(),
  productive_end: timeSchema.optional(),
}).custom(validateScheduleInSchema);

const loginSchema = Joi.object({
  identifier: Joi.string().trim().required().messages({
    'any.required': 'Nickname atau email wajib diisi.',
    'string.empty': 'Nickname atau email wajib diisi.',
  }),
  password: Joi.string().required().messages({
    'any.required': 'Password wajib diisi.',
    'string.empty': 'Password wajib diisi.',
  }),
});

const refreshTokenField = Joi.string().trim().required().messages({
  'any.required': 'Refresh token wajib dikirim.',
  'string.empty': 'Refresh token wajib dikirim.',
});

const refreshSchema = Joi.object({
  refreshToken: refreshTokenField,
});

const logoutSchema = Joi.object({
  refreshToken: refreshTokenField,
});

const updateProfileSchema = Joi.object({
  nickname: Joi.string().trim().min(2).max(50).optional().messages({
    'string.min': 'Nickname minimal 2 karakter.',
    'string.max': 'Nickname maksimal 50 karakter.',
  }),
  wake_time: timeSchema.optional(),
  sleep_time: timeSchema.optional(),
  productive_start: timeSchema.optional(),
  productive_end: timeSchema.optional(),
  current_password: Joi.string().min(1).optional().messages({
    'string.empty': 'Password lama tidak boleh kosong.',
  }),
  new_password: Joi.string().min(6).optional().messages({
    'string.min': 'Password baru minimal 6 karakter.',
  }),
  refreshToken: Joi.string().trim().optional(),
})
  .min(1)
  .with('new_password', 'current_password')
  .custom(validateScheduleInSchema)
  .messages({
    'object.min': 'Minimal satu data harus dikirim untuk diperbarui.',
    'object.with': 'Password lama wajib diisi untuk mengubah password.',
  });

const deleteAccountSchema = Joi.object({
  password: Joi.string().required().messages({
    'any.required': 'Verifikasi password wajib diisi untuk menghapus akun.',
    'string.empty': 'Verifikasi password wajib diisi untuk menghapus akun.',
  }),
  refreshToken: refreshTokenField,
});

module.exports = {
  DEFAULT_DAILY_SCHEDULE,
  validateDailySchedule,
  checkEmailSchema,
  registerSchema,
  loginSchema,
  refreshSchema,
  logoutSchema,
  updateProfileSchema,
  deleteAccountSchema,
};