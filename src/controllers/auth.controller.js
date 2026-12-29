const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { User } = require('../models');
const {
  generateTokens,
  verifyRefreshToken,
  revokeToken,
  isTokenRevoked,
} = require('../utils/jwt');
const {
  DEFAULT_DAILY_SCHEDULE,
  validateDailySchedule,
} = require('../validators/auth.validators');

async function checkEmail(req, res) {
  try {
    const email = String(req.query.email || '').trim().toLowerCase();

    const existing = await User.findOne({ where: { email }, attributes: ['id'] });
    return res.json({
      success: true,
      available: !existing,
    });
  } catch (error) {
    console.error('checkEmail error:', error);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan pada server.',
    });
  }
}

async function register(req, res) {
  try {
    const {
      nickname,
      password,
      wake_time,
      sleep_time,
      productive_start,
      productive_end,
    } = req.body;
    const email = String(req.body.email || '').trim().toLowerCase();

    const scheduleError = validateDailySchedule({
      wake_time: wake_time ?? DEFAULT_DAILY_SCHEDULE.wake_time,
      sleep_time: sleep_time ?? DEFAULT_DAILY_SCHEDULE.sleep_time,
      productive_start: productive_start ?? DEFAULT_DAILY_SCHEDULE.productive_start,
      productive_end: productive_end ?? DEFAULT_DAILY_SCHEDULE.productive_end,
    });
    if (scheduleError) {
      return res.status(400).json({
        success: false,
        message: scheduleError,
      });
    }

    const existing = await User.findOne({ where: { email } });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'Email Terdaftar',
      });
    }

    const password_hash = await bcrypt.hash(password, 10);

    const user = await User.create({
      nickname,
      email,
      password_hash,
      ...(wake_time && { wake_time }),
      ...(sleep_time && { sleep_time }),
      ...(productive_start && { productive_start }),
      ...(productive_end && { productive_end }),
    });

    const tokens = generateTokens(user);

    return res.status(201).json({
      success: true,
      message: 'Registrasi berhasil.',
      data: {
        user: user.toSafeJSON(),
        ...tokens,
      },
    });
  } catch (error) {
    console.error('register error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal melakukan registrasi.',
    });
  }
}

async function login(req, res) {
  try {
    const { identifier, password } = req.body;

    const user = await User.findOne({ 
      where: {
      [Op.or]: [
        { email: identifier.toLowerCase() },
        { nickname: identifier }
      ],
    },
    });
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Email atau password salah.',
      });
    }

    const tokens = generateTokens(user);

    return res.json({
      success: true,
      message: 'Login berhasil.',
      data: {
        user: user.toSafeJSON(),
        ...tokens,
      },
    });
  } catch (error) {
    console.error('login error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal melakukan login.',
    });
  }
}

async function refreshToken(req, res) {
  try {
    const { refreshToken: token } = req.body;

    if (await isTokenRevoked(token)) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token sudah dicabut. Silakan login ulang.',
      });
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(token);
    } catch {
      return res.status(401).json({
        success: false,
        message: 'Refresh token tidak valid atau kedaluwarsa.',
      });
    }

    const user = await User.findByPk(decoded.id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Pengguna tidak ditemukan.',
      });
    }

    await revokeToken(token);
    const tokens = generateTokens(user);

    return res.json({
      success: true,
      message: 'Token berhasil diperbarui.',
      data: tokens,
    });
  } catch (error) {
    console.error('refreshToken error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui token.',
    });
  }
}

async function logout(req, res) {
  try {
    const { refreshToken: token } = req.body;

    let decoded;
    try {
      decoded = verifyRefreshToken(token);
    } catch {
      return res.status(401).json({
        success: false,
        message: 'Refresh token tidak valid atau kedaluwarsa.',
      });
    }

    if (decoded.id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Refresh token tidak cocok dengan akun yang sedang aktif.',
      });
    }

    if (await isTokenRevoked(token)) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token sudah dicabut.',
      });
    }

    await revokeToken(req.accessToken);
    await revokeToken(token);

    return res.json({
      success: true,
      message: 'Logout berhasil.',
    });
  } catch (error) {
    console.error('logout error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal melakukan logout.',
    });
  }
}

async function getProfile(req, res) {
  try {
    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Pengguna tidak ditemukan.',
      });
    }

    return res.json({
      success: true,
      data: user.toSafeJSON(),
    });
  } catch (error) {
    console.error('getProfile error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil profil pengguna.',
    });
  }
}

async function updateProfile(req, res) {
  try {
    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Pengguna tidak ditemukan.',
      });
    }

    const {
      nickname,
      wake_time,
      sleep_time,
      productive_start,
      productive_end,
      current_password,
      new_password,
      refreshToken: token,
    } = req.body;

    const nextSchedule = {
      wake_time: wake_time ?? user.wake_time,
      sleep_time: sleep_time ?? user.sleep_time,
      productive_start: productive_start ?? user.productive_start,
      productive_end: productive_end ?? user.productive_end,
    };
    const scheduleError = validateDailySchedule(nextSchedule);
    if (scheduleError) {
      return res.status(400).json({
        success: false,
        message: scheduleError,
      });
    }

    let passwordChanged = false;
    if (new_password) {
      const isMatch = await bcrypt.compare(current_password, user.password_hash);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'Password lama tidak sesuai.',
        });
      }
      user.password_hash = await bcrypt.hash(new_password, 10);
      passwordChanged = true;
    }

    if (nickname !== undefined) user.nickname = nickname;
    if (wake_time !== undefined) user.wake_time = wake_time;
    if (sleep_time !== undefined) user.sleep_time = sleep_time;
    if (productive_start !== undefined) user.productive_start = productive_start;
    if (productive_end !== undefined) user.productive_end = productive_end;

    await user.save();

    if (passwordChanged) {
      await revokeToken(req.accessToken);
      if (token) {
        try {
          const decoded = verifyRefreshToken(token);
          if (decoded.id === req.user.id) {
            await revokeToken(token);
          }
        } catch {
          // Abaikan refresh token tidak valid atau kedaluwarsa
        }
      }
    }

    return res.json({
      success: true,
      message: passwordChanged
        ? 'Password berhasil diperbarui. Silakan login ulang.'
        : 'Profil berhasil diperbarui.',
      data: user.toSafeJSON(),
    });
    
  } catch (error) {
    console.error('updateProfile error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memperbarui profil.',
    });
  }
}

async function deleteAccount(req, res) {
  try {
    const { password, refreshToken: token } = req.body;

    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Pengguna tidak ditemukan.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Password tidak sesuai.',
      });
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(token);
    } catch {
      return res.status(401).json({
        success: false,
        message: 'Refresh token tidak valid atau kedaluwarsa.',
      });
    }

    if (decoded.id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Refresh token tidak cocok dengan akun yang sedang aktif.',
      });
    }

    await revokeToken(req.accessToken);
    await revokeToken(token);
    await user.destroy();

    return res.json({
      success: true,
      message: 'Berhasil Hapus',
    });
  } catch (error) {
    console.error('deleteAccount error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal menghapus akun.',
    });
  }
}

module.exports = {
  checkEmail,
  register,
  login,
  refreshToken,
  logout,
  getProfile,
  updateProfile,
  deleteAccount,
};
