const { verifyAccessToken, isTokenRevoked } = require('../utils/jwt');

async function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Akses ditolak. Token otentikasi tidak ditemukan.',
    });
  }

  const token = authHeader.split(' ')[1];
  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch (error) {
    const message =
      error.name === 'TokenExpiredError'
        ? 'Access token telah kedaluwarsa.'
        : 'Access token tidak valid.';
    return res.status(401).json({
      success: false,
      message,
    });
  }

  try {
    if (await isTokenRevoked(token)) {
      return res.status(401).json({
        success: false,
        message: 'Access token sudah dicabut. Silakan login ulang.',
      });
    }
  } catch (error) {
    return next(error);
  }

  req.user = { id: decoded.id, email: decoded.email };
  req.accessToken = token;
  return next();
}

module.exports = authenticateToken;
