const path = require('path');
const express = require('express');
const cors = require('cors');
const app = require('../src/app');
const { sequelize } = require('../src/models');
const chatbotRoutes = require('../chatbot/chatbot.routes');

const rootApp = express();

rootApp.disable('x-powered-by');
app.disable('x-powered-by');
rootApp.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

rootApp.use(cors());

rootApp.get('/', (req, res) => {
  res.redirect('/chatbot');
});

rootApp.use('/chatbot', express.static(path.join(__dirname, '../chatbot/public')));

rootApp.use('/api/chatbot', express.json(), chatbotRoutes);

rootApp.use(app);

rootApp.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Format JSON tidak valid.',
    });
  }
  console.error('Unhandled error:', err);
  const status = err.status || 500;
  const message =
    status >= 500 && process.env.NODE_ENV === 'production'
      ? 'Terjadi kesalahan internal server.'
      : err.message || 'Terjadi kesalahan internal server.';
  return res.status(status).json({
    success: false,
    message,
  });
});

let syncPromise = null;

function ensureDbSynced() {
  if (!syncPromise) {
    syncPromise = sequelize
      .sync()
      .then(() => {
        console.log('Sinkronisasi tabel Sequelize selesai.');
      })
      .catch((err) => {
        syncPromise = null;
        throw err;
      });
  }
  return syncPromise;
}

module.exports = async (req, res) => {
  const urlPath = (req.url || '').split('?')[0];
  const skipDb =
    urlPath === '/' ||
    urlPath === '' ||
    urlPath.startsWith('/chatbot') ||
    urlPath.startsWith('/api/health') ||
    urlPath.startsWith('/api-docs');

  if (!skipDb) {
    try {
      await ensureDbSynced();
    } catch (error) {
      console.error('Database sync error:', error.message);
      return res.status(500).json({
        success: false,
        message: 'Gagal menghubungkan atau menyinkronkan database.',
      });
    }
  }

  return rootApp(req, res);
};
