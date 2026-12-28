const { verifyAccessToken } = require('../utils/jwt');

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Akses ditolak. Token otentikasi tidak ditemukan.',
    });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = verifyAccessToken(token);
    req.user = { id: decoded.id, email: decoded.email };
    return next();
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
}

module.exports = authenticateToken;
