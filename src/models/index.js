const sequelize = require('../config/database');
const User = require('./User');
const Routine = require('./Routine');

User.hasMany(Routine, { foreignKey: 'user_id', onDelete: 'CASCADE', hooks: true });
Routine.belongsTo(User, { foreignKey: 'user_id' });

module.exports = {
  sequelize,
  User,
  Routine,
};
