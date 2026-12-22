const jwt = require('jsonwebtoken');

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET;
const ACCESS_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN;
const REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN;

const revokedRefreshTokens = new Set();

function generateTokens(user) {
  const payload = { id: user.id, email: user.email };

  const accessToken = jwt.sign(payload, ACCESS_SECRET, {
    expiresIn: ACCESS_EXPIRES_IN,
  });

  const refreshToken = jwt.sign({ ...payload, type: 'refresh' }, ACCESS_SECRET, {
    expiresIn: REFRESH_EXPIRES_IN,
  });

  return { accessToken, refreshToken };
}

function verifyAccessToken(token) {
  return jwt.verify(token, ACCESS_SECRET);
}

function verifyRefreshToken(token) {
  return jwt.verify(token, ACCESS_SECRET);
}

function revokeRefreshToken(token) {
  if (token) {
    revokedRefreshTokens.add(token);
  }
}

function isRefreshTokenRevoked(token) {
  return revokedRefreshTokens.has(token);
}

module.exports = {
  generateTokens,
  verifyAccessToken,
  verifyRefreshToken,
  revokeRefreshToken,
  isRefreshTokenRevoked,
};
