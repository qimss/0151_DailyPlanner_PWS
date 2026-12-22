const express = require('express');
const authenticateToken = require('../middleware/authMiddleware');
const validate = require('../middleware/validateMiddleware');
const {
  checkEmailSchema,
  registerSchema,
  loginSchema,
  refreshSchema,
  updateProfileSchema,
  deleteAccountSchema,
} = require('../validators/authValidators');

const {
  checkEmail,
  register,
  login,
  refreshToken,
  logout,
  getProfile,
  updateProfile,
  deleteAccount,
} = require('../controllers/authController');

const router = express.Router();

// Public routes
router.get('/check-email', validate(checkEmailSchema, 'query'), checkEmail);
router.post('/register', validate(registerSchema), register);
router.post('/login', validate(loginSchema), login);
router.post('/refresh', validate(refreshSchema), refreshToken);
router.post('/logout', logout);

// Protected routes
router.get('/profile', authenticateToken, getProfile);
router.put('/profile', authenticateToken, validate(updateProfileSchema), updateProfile);
router.delete('/account', authenticateToken, validate(deleteAccountSchema), deleteAccount);

module.exports = router;
