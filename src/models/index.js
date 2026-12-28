const sequelize = require('../config/database');
const User = require('./User');
const Routine = require('./Routine');
const Task = require('./Task');
const WeeklyGoal = require('./WeeklyGoal');
const WeeklyEvaluation = require('./WeeklyEvaluation');
const MonthlyEvaluation = require('./MonthlyEvaluation');
const RevokedToken = require('./RevokedToken');

User.hasMany(Routine, { foreignKey: 'user_id', onDelete: 'CASCADE', hooks: true });
Routine.belongsTo(User, { foreignKey: 'user_id' });

User.hasMany(Task, { foreignKey: 'user_id', onDelete: 'CASCADE', hooks: true });
Task.belongsTo(User, { foreignKey: 'user_id' });

User.hasMany(WeeklyGoal, { foreignKey: 'user_id', onDelete: 'CASCADE', hooks: true });
WeeklyGoal.belongsTo(User, { foreignKey: 'user_id' });

WeeklyGoal.hasMany(Task, { foreignKey: 'goal_id', onDelete: 'SET NULL' });
Task.belongsTo(WeeklyGoal, { foreignKey: 'goal_id' });

User.hasMany(WeeklyEvaluation, { foreignKey: 'user_id', onDelete: 'CASCADE', hooks: true });
WeeklyEvaluation.belongsTo(User, { foreignKey: 'user_id' });

User.hasMany(MonthlyEvaluation, { foreignKey: 'user_id', onDelete: 'CASCADE', hooks: true });
MonthlyEvaluation.belongsTo(User, { foreignKey: 'user_id' });

module.exports = {
  sequelize,
  User,
  Routine,
  Task,
  WeeklyGoal,
  WeeklyEvaluation,
  MonthlyEvaluation,
  RevokedToken,
};
