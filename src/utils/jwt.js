const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');
const { RevokedToken } = require('../models');

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET;
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET ;
const ACCESS_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN;
const REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN;

const DEFAULT_EXPIRY_FALLBACK_MS = 7 * 24 * 60 * 60 * 1000;

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function getTokenExpiryDate(token) {
  const decoded = jwt.decode(token);
  if (decoded && decoded.exp) {
    return new Date(decoded.exp * 1000);
  }
  return new Date(Date.now() + DEFAULT_EXPIRY_FALLBACK_MS);
}

function generateTokens(user) {
  const payload = { id: user.id, email: user.email };

  const accessToken = jwt.sign({ ...payload, type: 'access' }, ACCESS_SECRET, {
    expiresIn: ACCESS_EXPIRES_IN,
  });

  const refreshToken = jwt.sign({ ...payload, type: 'refresh' }, REFRESH_SECRET, {
    expiresIn: REFRESH_EXPIRES_IN,
  });

  return { accessToken, refreshToken };
}

function verifyAccessToken(token) {
  const decoded = jwt.verify(token, ACCESS_SECRET);
  if (decoded.type === 'refresh') {
    const error = new Error('Token type is not access.');
    error.name = 'JsonWebTokenError';
    throw error;
  }
  return decoded;
}

function verifyRefreshToken(token) {
  const decoded = jwt.verify(token, REFRESH_SECRET);
  if (decoded.type !== 'refresh') {
    const error = new Error('Token type is not refresh.');
    error.name = 'JsonWebTokenError';
    throw error;
  }
  return decoded;
}

async function revokeRefreshToken(token) {
  if (!token) return;

  const tokenHash = hashToken(token);
  const expiresAt = getTokenExpiryDate(token);

  await RevokedToken.findOrCreate({
    where: { token_hash: tokenHash },
    defaults: { token_hash: tokenHash, expires_at: expiresAt },
  });

  // Bersihkan token lama yang sudah expired agar tabel tetap ramping
  await RevokedToken.destroy({
    where: { expires_at: { [Op.lt]: new Date() } },
  });
}

async function isRefreshTokenRevoked(token) {
  if (!token) return false;
  const tokenHash = hashToken(token);
  const existing = await RevokedToken.findOne({
    where: { token_hash: tokenHash },
    attributes: ['id'],
  });
  return Boolean(existing);
}

module.exports = {
  generateTokens,
  verifyAccessToken,
  verifyRefreshToken,
  revokeToken: revokeRefreshToken,
  isTokenRevoked: isRefreshTokenRevoked,
  revokeRefreshToken,
  isRefreshTokenRevoked,
};
