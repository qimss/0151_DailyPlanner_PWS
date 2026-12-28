const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Routine = sequelize.define(
  'Routine',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    category: {
      type: DataTypes.STRING(50),
      allowNull: false,
      validate: {
        isIn: [['Kuliah', 'Praktikum', 'Lainnya']],
      },
    },
    day_of_week: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: {
        isIn: [['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']],
      },
    },
    start_time: {
      type: DataTypes.TIME,
      allowNull: false,
    },
    end_time: {
      type: DataTypes.TIME,
      allowNull: false,
    },
    location: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
  },
  {
    tableName: 'routines',
    timestamps: true,
    indexes: [
      {
        fields: ['user_id', 'day_of_week', 'start_time'],
        name: 'idx_routines_user_day_start',
      },
    ],
  }
);

module.exports = Routine;
