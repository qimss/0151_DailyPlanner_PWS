const app = require('../src/app');
const { sequelize } = require('../src/models');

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
  const path = req.url || '';
  const skipDb =
    path.startsWith('/api/health') ||
    path.startsWith('/api-docs');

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

  return app(req, res);
};
