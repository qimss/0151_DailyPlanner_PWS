const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const WeeklyGoal = sequelize.define(
  'WeeklyGoal',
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
        isIn: [['Tugas Kampus', 'Belajar Mandiri', 'Lari', 'Hiburan Pribadi']],
      },
    },
    target_value: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: false,
      validate: {
        min: 0,
      },
    },
    current_value: {
      type: DataTypes.DECIMAL(8, 2),
      allowNull: false,
      defaultValue: 0,
      validate: {
        min: 0,
      },
    },
    unit: {
      type: DataTypes.STRING(10),
      allowNull: false,
      validate: {
        isIn: [['task', 'menit', 'jam']],
      },
    },
    week_start_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    week_end_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      validate: {
        isAfterOrEqualStart(value) {
          if (this.week_start_date && value < this.week_start_date) {
            throw new Error('week_end_date must be >= week_start_date');
          }
        },
      },
    },
  },
  {
    tableName: 'weekly_goals',
    timestamps: true,
    indexes: [
      {
        fields: ['user_id', 'week_start_date', 'week_end_date'],
        name: 'idx_weekly_goals_user_period',
      },
    ],
  }
);

module.exports = WeeklyGoal;
