const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const User = sequelize.define(
  'User',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    nickname: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    wake_time: {
      type: DataTypes.TIME,
      allowNull: false,
      defaultValue: '06:00:00',
    },
    sleep_time: {
      type: DataTypes.TIME,
      allowNull: false,
      defaultValue: '22:00:00',
    },
    productive_start: {
      type: DataTypes.TIME,
      allowNull: false,
      defaultValue: '06:59:00',
    },
    productive_end: {
      type: DataTypes.TIME,
      allowNull: false,
      defaultValue: '21:59:00',
    },
  },
  {
    tableName: 'users',
    timestamps: true,
  }
);

User.prototype.toSafeJSON = function () {
  const { password_hash, ...safeUser } = this.get({ plain: true });
  return safeUser;
};

module.exports = User;
