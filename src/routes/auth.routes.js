const express = require('express');
const authenticateToken = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const {
  checkEmailSchema,
  registerSchema,
  loginSchema,
  refreshSchema,
  logoutSchema,
  updateProfileSchema,
  deleteAccountSchema,
} = require('../validators/auth.validators');

const {
  checkEmail,
  register,
  login,
  refreshToken,
  logout,
  getProfile,
  updateProfile,
  deleteAccount,
} = require('../controllers/auth.controller');

const router = express.Router();

// Public routes
router.get('/check-email', validate(checkEmailSchema, 'query'), checkEmail);
router.post('/register', validate(registerSchema), register);
router.post('/login', validate(loginSchema), login);
router.post('/refresh', validate(refreshSchema), refreshToken);

// Protected routes
router.post('/logout', authenticateToken, validate(logoutSchema), logout);
router.get('/profile', authenticateToken, getProfile);
router.put('/profile', authenticateToken, validate(updateProfileSchema), updateProfile);
router.delete('/account', authenticateToken, validate(deleteAccountSchema), deleteAccount);

module.exports = router;
