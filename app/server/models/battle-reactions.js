import { DataTypes } from 'sequelize';

export function defineBattleReactions(sequelize) {
  const player = { type: DataTypes.TEXT, allowNull: false, references: { model: 'players', key: 'id' }, onDelete: 'CASCADE' };
  sequelize.define('PlayerReactionHistory', {
    player_id: { ...player, primaryKey: true },
    history_json: { type: DataTypes.TEXT, allowNull: false }
  }, { tableName: 'player_reaction_history', timestamps: false });
  sequelize.define('BattleReaction', {
    id: { type: DataTypes.TEXT, primaryKey: true },
    player_id: player,
    game_run_id: { type: DataTypes.TEXT, allowNull: false, references: { model: 'game_runs', key: 'id' }, onDelete: 'CASCADE' },
    round_number: { type: DataTypes.INTEGER, allowNull: false },
    expires_at: DataTypes.BIGINT,
    state_json: DataTypes.TEXT,
    result_json: DataTypes.TEXT
  }, {
    tableName: 'battle_reactions', timestamps: false,
    indexes: [
      { unique: true, fields: ['game_run_id', 'round_number'] },
      { fields: ['expires_at'] }
    ]
  });
}
