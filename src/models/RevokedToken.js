const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const RevokedToken = sequelize.define(
  'RevokedToken',
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    token_hash: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  },
  {
    tableName: 'revoked_tokens',
    timestamps: true,
    indexes: [
      {
        fields: ['expires_at'],
        name: 'idx_revoked_tokens_expires_at',
      },
    ],
  }
);

module.exports = RevokedToken;
