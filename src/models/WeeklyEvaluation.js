const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const WeeklyEvaluation = sequelize.define(
  'WeeklyEvaluation',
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
    completion_rate: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: false,
      validate: {
        min: 0,
        max: 100,
      },
    },
    score_tugas: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
    },
    score_belajar: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
    },
    score_lari: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
    },
    score_hiburan: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
    },
    total_score: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
      validate: {
        min: 0,
      },
    },
  },
  {
    tableName: 'weekly_evaluations',
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ['user_id', 'week_start_date', 'week_end_date'],
        name: 'uniq_weekly_eval_user_period',
      },
    ],
  }
);

module.exports = WeeklyEvaluation;
