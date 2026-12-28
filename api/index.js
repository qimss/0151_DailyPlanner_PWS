const path = require('path');
const express = require('express');
const cors = require('cors');
const app = require('../src/app');
const { sequelize } = require('../src/models');
const chatbotRoutes = require('../chatbot/chatbot.routes');

const rootApp = express();

rootApp.use(cors());
rootApp.use(express.json());

// Redirect root langsung ke UI Chatbot (khusus PWS)
rootApp.get('/', (req, res) => {
  res.redirect('/chatbot');
});

// UI statis Chatbot (terpisah dari src/)
rootApp.use('/chatbot', express.static(path.join(__dirname, '../chatbot/public')));

// API Chatbot berbasis konteks DB (terpisah dari src/)
rootApp.use('/api/chatbot', chatbotRoutes);

// Seluruh endpoint REST API & Swagger UI dari src/
rootApp.use(app);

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
