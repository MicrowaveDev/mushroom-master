import { DataTypes } from 'sequelize';

export function definePlayerHomeState(sequelize) {
  sequelize.define('PlayerHomeState', {
    player_id: { type: DataTypes.TEXT, primaryKey: true, references: { model: 'players', key: 'id' }, onDelete: 'CASCADE' },
    map_version: { type: DataTypes.INTEGER, allowNull: false },
    revision: { type: DataTypes.INTEGER, allowNull: false },
    introduced: { type: DataTypes.BOOLEAN, allowNull: false },
    placements_json: { type: DataTypes.TEXT, allowNull: false },
    v1_backup_json: { type: DataTypes.TEXT, allowNull: true }
  }, { tableName: 'player_home_state', timestamps: false });
}
