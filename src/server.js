require('dotenv').config();
const app = require('./app');
const { sequelize } = require('./models');

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  try {
    await sequelize.authenticate();
    console.log('Koneksi PostgreSQL berhasil.');

    await sequelize.sync({ alter: process.env.NODE_ENV === 'development' });
    console.log('Sinkronisasi model Sequelize selesai.');

    app.listen(PORT, () => {
      console.log(`Server DailyPlanner berjalan di http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Gagal menjalankan server:', error.message);
    process.exit(1);
  }
}

startServer();
