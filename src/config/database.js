const { Sequelize } = require('sequelize');
require('dotenv').config();
const pg = require('pg');

const rawConnectionUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
let connectionUrl = rawConnectionUrl;
if (rawConnectionUrl) {
  try {
    const parsedUrl = new URL(rawConnectionUrl);
    parsedUrl.searchParams.delete('sslmode');
    connectionUrl = parsedUrl.toString();
  } catch {
    connectionUrl = rawConnectionUrl;
  }
}
const useSsl =
  process.env.DB_SSL === 'true' ||
  Boolean(connectionUrl) ||
  process.env.NODE_ENV === 'production';

const commonOptions = {
  dialect: 'postgres',
  dialectModule: pg,
  logging: process.env.NODE_ENV === 'development' ? console.log : false,
  dialectOptions: useSsl
    ? {
        ssl: {
          rejectUnauthorized: false,
        },
      }
    : {},
  pool: {
    max: process.env.NODE_ENV === 'production' ? 3 : 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
};

const sequelize = connectionUrl
  ? new Sequelize(connectionUrl, commonOptions)
  : new Sequelize(
      process.env.DB_NAME,
      process.env.DB_USER,
      process.env.DB_PASSWORD,
      {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT),
        ...commonOptions,
      }
    );

module.exports = sequelize;
