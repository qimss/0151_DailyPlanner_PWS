const express = require('express');
const authenticateToken = require('../src/middleware/auth.middleware');
const { getContextSummary, chat } = require('./chatbot.controller');

const router = express.Router();

router.use(authenticateToken);

router.get('/context', getContextSummary);
router.post('/chat', chat);

module.exports = router;
