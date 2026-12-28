const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const MonthlyEvaluation = sequelize.define(
  'MonthlyEvaluation',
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
    month: {
      type: DataTypes.SMALLINT,
      allowNull: false,
      validate: {
        min: 1,
        max: 12,
      },
    },
    year: {
      type: DataTypes.SMALLINT,
      allowNull: false,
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
    trend_status: {
      type: DataTypes.STRING(6),
      allowNull: false,
      validate: {
        isIn: [['UP', 'DOWN', 'STABLE']],
      },
    },
    ai_feedback: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
  },
  {
    tableName: 'monthly_evaluations',
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ['user_id', 'year', 'month'],
        name: 'uniq_monthly_eval_user_period',
      },
    ],
  }
);

module.exports = MonthlyEvaluation;
