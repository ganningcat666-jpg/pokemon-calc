// 種子招式資料。
// effects 裡的 type 必須是 src/engine/effects.ts 註冊過的「效果原語」；
// 未註冊的 type 不會讓 App 壞掉，而是照常算基礎傷害並在 UI 掛黃色警示（優雅降級）。
// cosmetic: true 代表該效果不影響傷害數字（例如鎖招），不會觸發警示。

export const moves = [
  { id: 'shadowball', name: { zhHant: '暗影球', en: 'Shadow Ball' }, type: 'ghost', category: 'special',
    power: 80, accuracy: 100, pp: 15, priority: 0, target: 'normal',
    effects: [{ type: 'statDropOnHit', stat: 'spd', stages: 1, chance: 20, cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'moonblast', name: { zhHant: '月亮之力', en: 'Moonblast' }, type: 'fairy', category: 'special',
    power: 95, accuracy: 100, pp: 15, priority: 0, target: 'normal',
    effects: [{ type: 'statDropOnHit', stat: 'spa', stages: 1, chance: 30, cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'dracometeor', name: { zhHant: '流星群', en: 'Draco Meteor' }, type: 'dragon', category: 'special',
    power: 130, accuracy: 90, pp: 5, priority: 0, target: 'normal',
    effects: [{ type: 'statDropSelf', stat: 'spa', stages: 2, cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'heatwave', name: { zhHant: '熱風', en: 'Heat Wave' }, type: 'fire', category: 'special',
    power: 95, accuracy: 90, pp: 10, priority: 0, target: 'allAdjacentFoes',
    effects: [], platforms: ['sv', 'champions'] },

  { id: 'flamethrower', name: { zhHant: '噴射火焰', en: 'Flamethrower' }, type: 'fire', category: 'special',
    power: 90, accuracy: 100, pp: 15, priority: 0, target: 'normal',
    effects: [], platforms: ['sv', 'champions'] },

  { id: 'fireblast', name: { zhHant: '大字爆炎', en: 'Fire Blast' }, type: 'fire', category: 'special',
    power: 110, accuracy: 85, pp: 5, priority: 0, target: 'normal',
    effects: [], platforms: ['sv', 'champions'] },

  { id: 'thunderbolt', name: { zhHant: '十萬伏特', en: 'Thunderbolt' }, type: 'electric', category: 'special',
    power: 90, accuracy: 100, pp: 15, priority: 0, target: 'normal',
    effects: [], platforms: ['sv', 'champions'] },

  { id: 'thunder', name: { zhHant: '打雷', en: 'Thunder' }, type: 'electric', category: 'special',
    power: 110, accuracy: 70, pp: 10, priority: 0, target: 'normal',
    effects: [{ type: 'perfectAccuracyInWeather', weather: 'rain', cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'icebeam', name: { zhHant: '冰凍光束', en: 'Ice Beam' }, type: 'ice', category: 'special',
    power: 90, accuracy: 100, pp: 10, priority: 0, target: 'normal',
    effects: [], platforms: ['sv', 'champions'] },

  { id: 'blizzard', name: { zhHant: '暴風雪', en: 'Blizzard' }, type: 'ice', category: 'special',
    power: 110, accuracy: 70, pp: 5, priority: 0, target: 'allAdjacentFoes',
    effects: [{ type: 'perfectAccuracyInWeather', weather: 'snow', cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'surf', name: { zhHant: '衝浪', en: 'Surf' }, type: 'water', category: 'special',
    power: 90, accuracy: 100, pp: 15, priority: 0, target: 'allAdjacent',
    effects: [], platforms: ['sv', 'champions'] },

  { id: 'aquajet', name: { zhHant: '水流噴射', en: 'Aqua Jet' }, type: 'water', category: 'physical',
    power: 40, accuracy: 100, pp: 20, priority: 1, target: 'normal',
    effects: [{ type: 'contact', cosmetic: false }], platforms: ['sv', 'champions'] },

  { id: 'energyball', name: { zhHant: '能量球', en: 'Energy Ball' }, type: 'grass', category: 'special',
    power: 90, accuracy: 100, pp: 10, priority: 0, target: 'normal',
    effects: [], platforms: ['sv', 'champions'] },

  { id: 'woodhammer', name: { zhHant: '木槌', en: 'Wood Hammer' }, type: 'grass', category: 'physical',
    power: 120, accuracy: 100, pp: 15, priority: 0, target: 'normal',
    effects: [{ type: 'contact' }, { type: 'recoil', fraction: 0.3333 }],
    platforms: ['sv', 'champions'] },

  { id: 'closecombat', name: { zhHant: '近身戰', en: 'Close Combat' }, type: 'fighting', category: 'physical',
    power: 120, accuracy: 100, pp: 5, priority: 0, target: 'normal',
    effects: [{ type: 'contact' }, { type: 'statDropSelf', stat: 'def', stages: 1, cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'earthquake', name: { zhHant: '地震', en: 'Earthquake' }, type: 'ground', category: 'physical',
    power: 100, accuracy: 100, pp: 10, priority: 0, target: 'allAdjacent',
    effects: [], platforms: ['sv', 'champions'] },

  { id: 'rockslide', name: { zhHant: '岩崩', en: 'Rock Slide' }, type: 'rock', category: 'physical',
    power: 75, accuracy: 90, pp: 10, priority: 0, target: 'allAdjacentFoes',
    effects: [{ type: 'flinch', chance: 30, cosmetic: true }], platforms: ['sv', 'champions'] },

  { id: 'ironhead', name: { zhHant: '鐵頭', en: 'Iron Head' }, type: 'steel', category: 'physical',
    power: 80, accuracy: 100, pp: 15, priority: 0, target: 'normal',
    effects: [{ type: 'contact' }, { type: 'flinch', chance: 30, cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'outrage', name: { zhHant: '逆鱗', en: 'Outrage' }, type: 'dragon', category: 'physical',
    power: 120, accuracy: 100, pp: 10, priority: 0, target: 'randomNormal',
    effects: [{ type: 'contact' }, { type: 'lockUserMoves', turns: [2, 3], cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'shadowsneak', name: { zhHant: '影子偷襲', en: 'Shadow Sneak' }, type: 'ghost', category: 'physical',
    power: 40, accuracy: 100, pp: 30, priority: 1, target: 'normal',
    effects: [{ type: 'contact' }], platforms: ['sv', 'champions'] },

  { id: 'fakeout', name: { zhHant: '假動作', en: 'Fake Out' }, type: 'normal', category: 'physical',
    power: 40, accuracy: 100, pp: 10, priority: 3, target: 'normal',
    effects: [{ type: 'contact' }, { type: 'firstTurnOnly', cosmetic: true }, { type: 'flinch', chance: 100, cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'suckerpunch', name: { zhHant: '擊掌奇襲', en: 'Sucker Punch' }, type: 'dark', category: 'physical',
    power: 70, accuracy: 100, pp: 5, priority: 1, target: 'normal',
    effects: [{ type: 'contact' }, { type: 'failsIfTargetNotAttacking', cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'knockoff', name: { zhHant: '拍落', en: 'Knock Off' }, type: 'dark', category: 'physical',
    power: 65, accuracy: 100, pp: 20, priority: 0, target: 'normal',
    effects: [{ type: 'contact' }, { type: 'powerBoostIfTargetItem', multiplier: 1.5 }],
    platforms: ['sv', 'champions'] },

  { id: 'bodypress', name: { zhHant: '泰山壓頂', en: 'Body Press' }, type: 'fighting', category: 'physical',
    power: 80, accuracy: 100, pp: 10, priority: 0, target: 'normal',
    effects: [{ type: 'contact' }, { type: 'useDefenseAsAttack' }],
    platforms: ['sv', 'champions'] },

  { id: 'uturn', name: { zhHant: '蜻蜓回轉', en: 'U-turn' }, type: 'bug', category: 'physical',
    power: 70, accuracy: 100, pp: 20, priority: 0, target: 'normal',
    effects: [{ type: 'contact' }, { type: 'switchOutAfter', cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'psyshock', name: { zhHant: '精神衝擊', en: 'Psyshock' }, type: 'psychic', category: 'special',
    power: 80, accuracy: 100, pp: 10, priority: 0, target: 'normal',
    effects: [{ type: 'targetPhysicalDefense' }], platforms: ['sv', 'champions'] },

  { id: 'psychic', name: { zhHant: '精神強念', en: 'Psychic' }, type: 'psychic', category: 'special',
    power: 90, accuracy: 100, pp: 10, priority: 0, target: 'normal',
    effects: [{ type: 'statDropOnHit', stat: 'spd', stages: 1, chance: 10, cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'playrough', name: { zhHant: '嬉鬧', en: 'Play Rough' }, type: 'fairy', category: 'physical',
    power: 90, accuracy: 90, pp: 10, priority: 0, target: 'normal',
    effects: [{ type: 'contact' }], platforms: ['sv', 'champions'] },

  { id: 'flareblitz', name: { zhHant: '蓄能焰襲', en: 'Flare Blitz' }, type: 'fire', category: 'physical',
    power: 120, accuracy: 100, pp: 15, priority: 0, target: 'normal',
    effects: [{ type: 'contact' }, { type: 'recoil', fraction: 0.3333 }],
    platforms: ['sv', 'champions'] },

  { id: 'grassyglide', name: { zhHant: '青草滑梯', en: 'Grassy Glide' }, type: 'grass', category: 'physical',
    power: 55, accuracy: 100, pp: 20, priority: 0, target: 'normal',
    effects: [{ type: 'contact' }, { type: 'priorityInTerrain', terrain: 'grassy', priority: 1, cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'behemothblade', name: { zhHant: '巨獸斬', en: 'Behemoth Blade' }, type: 'steel', category: 'physical',
    power: 100, accuracy: 100, pp: 5, priority: 0, target: 'normal',
    effects: [{ type: 'contact' }], platforms: ['sv', 'champions'] },

  { id: 'doubleedge', name: { zhHant: '捨身衝撞', en: 'Double-Edge' }, type: 'normal', category: 'physical',
    power: 120, accuracy: 100, pp: 15, priority: 0, target: 'normal',
    effects: [{ type: 'contact' }, { type: 'recoil', fraction: 0.3333 }],
    platforms: ['sv', 'champions'] },

  { id: 'icywind', name: { zhHant: '冰凍之風', en: 'Icy Wind' }, type: 'ice', category: 'special',
    power: 55, accuracy: 95, pp: 15, priority: 0, target: 'allAdjacentFoes',
    effects: [{ type: 'statDropOnHit', stat: 'spe', stages: 1, chance: 100, cosmetic: true }],
    platforms: ['sv', 'champions'] },

  // 變化招：可選但不產生傷害，UI 會直接顯示「此招無傷害」。
  { id: 'protect', name: { zhHant: '守住', en: 'Protect' }, type: 'normal', category: 'status',
    power: 0, accuracy: null, pp: 8, priority: 4, target: 'self', effects: [], platforms: ['sv', 'champions'] },
  { id: 'willowisp', name: { zhHant: '鬼火', en: 'Will-O-Wisp' }, type: 'fire', category: 'status',
    power: 0, accuracy: 85, pp: 15, priority: 0, target: 'normal', effects: [], platforms: ['sv', 'champions'] },
  { id: 'tailwind', name: { zhHant: '順風', en: 'Tailwind' }, type: 'flying', category: 'status',
    power: 0, accuracy: null, pp: 15, priority: 0, target: 'allies', effects: [], platforms: ['sv', 'champions'] },
  { id: 'trickroom', name: { zhHant: '戲法空間', en: 'Trick Room' }, type: 'psychic', category: 'status',
    power: 0, accuracy: null, pp: 5, priority: -7, target: 'all', effects: [], platforms: ['sv', 'champions'] },
  { id: 'swordsdance', name: { zhHant: '劍舞', en: 'Swords Dance' }, type: 'normal', category: 'status',
    power: 0, accuracy: null, pp: 20, priority: 0, target: 'self', effects: [], platforms: ['sv', 'champions'] },

  // Champions 新招：官方數值尚未確認。unverified 的招式不會算出假數字，
  // UI 會顯示「資料待確認」。資料管線補上威力後，不需要改任何程式碼。
  { id: 'piercingdrill', name: { zhHant: '貫穿鑽（暫譯）', en: 'Piercing Drill' }, type: 'steel', category: 'physical',
    power: null, accuracy: null, pp: null, priority: 0, target: 'normal', unverified: true,
    effects: [{ type: 'ignoresProtect', ratio: 0.25 }], platforms: ['champions'] },
];
