const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Task = sequelize.define(
  'Task',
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
    goal_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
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
    sub_type: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    scheduled_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    start_time: {
      type: DataTypes.TIME,
      allowNull: false,
    },
    end_time: {
      type: DataTypes.TIME,
      allowNull: false,
    },
    deadline: {
      type: DataTypes.DATE,
      allowNull: true,
      validate: {
        requiredForCampusTask(value) {
          if (this.category === 'Tugas Kampus' && !value) {
            throw new Error('deadline is required for Tugas Kampus');
          }
        },
      },
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'Belum Selesai',
      validate: {
        isIn: [['Belum Selesai', 'Selesai', 'Terlambat', 'Tidak Mengumpulkan']],
      },
    },
    is_submitted: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
    },
    run_distance_km: {
      type: DataTypes.DECIMAL(5, 2),
      allowNull: true,
    },
    run_pace: {
      type: DataTypes.DECIMAL(4, 2),
      allowNull: true,
    },
    run_duration_minutes: {
      type: DataTypes.DECIMAL(6, 2),
      allowNull: true,
    },
    overtime_minutes: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    proof_photo_path: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    is_ai_recommended: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    tableName: 'tasks',
    timestamps: true,
    indexes: [
      {
        fields: ['user_id', 'scheduled_date'],
        name: 'idx_tasks_user_scheduled_date',
      },
      {
        fields: ['goal_id'],
        name: 'idx_tasks_goal_id',
      },
    ],
  }
);

module.exports = Task;
