// Character identifiers changed. Item IDs, achievement IDs and user text did not.
export const characterId = id => id === 'morga' ? 'morra' : id;
export const portraitAssetId = id => typeof id === 'string'
  ? id.replace(/^((?:planned_)?portrait\.)morga\./, '$1morra.') : id;

// Old replays are immutable. Adapt their character fields on read.
export function readMorraSnapshot(value) {
  if (!value || typeof value !== 'object') return value;
  for (const [key, child] of Object.entries(value)) {
    if (key === 'mushroomId' || key === 'characterId') value[key] = characterId(child);
    else if (key === 'imagePath' && typeof child === 'string') {
      value[key] = child.replace(/^\/portraits\/morga\//, '/portraits/morra/');
    } else if (child && typeof child === 'object') readMorraSnapshot(child);
  }
  return value;
}

// Run after schema sync and before starter/portrait backfills. Unique constraints
// deliberately abort the transaction if both identities already own the same slot.
export async function migrateMorra(sequelize) {
  await sequelize.transaction(async transaction => {
    const run = sql => sequelize.query(sql, { transaction });
    for (const table of ['player_mushrooms', 'player_active_character', 'game_run_players',
      'battle_rewards', 'battle_snapshots']) {
      await run(`UPDATE ${table} SET mushroom_id = 'morra' WHERE mushroom_id = 'morga'`);
    }
    await run("UPDATE player_equipped_assets SET target_id = 'morra' WHERE target_type = 'character' AND target_id = 'morga'");
    await run("UPDATE asset_gacha_plan_items SET character_id = 'morra' WHERE character_id = 'morga'");
    for (const table of ['player_asset_instances', 'player_equipped_assets', 'asset_gacha_pack_items', 'asset_gacha_plan_items']) {
      await run(`UPDATE ${table} SET asset_id = replace(asset_id, 'portrait.morga.', 'portrait.morra.')
        WHERE asset_id LIKE 'portrait.morga.%' OR asset_id LIKE 'planned_portrait.morga.%'`);
    }
    await run(`UPDATE asset_rolls SET selected_asset_id = replace(selected_asset_id, 'portrait.morga.', 'portrait.morra.')
      WHERE selected_asset_id LIKE 'portrait.morga.%' OR selected_asset_id LIKE 'planned_portrait.morga.%'`);
    for (const table of ['asset_rolls', 'asset_burn_exchanges']) {
      await run(`UPDATE ${table} SET result_asset_ids_json = replace(result_asset_ids_json, 'portrait.morga.', 'portrait.morra.')
        WHERE result_asset_ids_json LIKE '%portrait.morga.%'`);
    }
  });
}
