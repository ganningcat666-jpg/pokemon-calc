// 機制參數表：第二層「可參數化的機制」。
// 麻痺發動率、擴散倍率、急所倍率、守住 PP……全部放在這裡，不寫死在程式裡。
// Champions 的平衡補丁大多只會改動這張表 → 改 JSON 即可，不必發版。

export const typeChart = {
  normal: { rock: 0.5, ghost: 0, steel: 0.5 },
  fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  grass: { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
  ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
  poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
  ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug: { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
  rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
  dragon: { dragon: 2, steel: 0.5, fairy: 0 },
  dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
  steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
  fairy: { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
};

export const typeNames = {
  normal: '一般', fire: '火', water: '水', electric: '電', grass: '草', ice: '冰',
  fighting: '格鬥', poison: '毒', ground: '地面', flying: '飛行', psychic: '超能力',
  bug: '蟲', rock: '岩石', ghost: '幽靈', dragon: '龍', dark: '惡', steel: '鋼', fairy: '妖精',
};

// 25 種性格。Champions 只保留其中 21 種（刪掉 4 種無效果的，只留「認真」當中性）。
export const natures = [
  { id: 'hardy', zhHant: '勤奮', up: null, down: null },
  { id: 'docile', zhHant: '坦率', up: null, down: null },
  { id: 'bashful', zhHant: '害羞', up: null, down: null },
  { id: 'quirky', zhHant: '浮躁', up: null, down: null },
  { id: 'serious', zhHant: '認真', up: null, down: null },
  { id: 'lonely', zhHant: '怕寂寞', up: 'atk', down: 'def' },
  { id: 'adamant', zhHant: '固執', up: 'atk', down: 'spa' },
  { id: 'naughty', zhHant: '調皮', up: 'atk', down: 'spd' },
  { id: 'brave', zhHant: '勇敢', up: 'atk', down: 'spe' },
  { id: 'bold', zhHant: '大膽', up: 'def', down: 'atk' },
  { id: 'impish', zhHant: '淘氣', up: 'def', down: 'spa' },
  { id: 'lax', zhHant: '樂天', up: 'def', down: 'spd' },
  { id: 'relaxed', zhHant: '悠閒', up: 'def', down: 'spe' },
  { id: 'modest', zhHant: '內斂', up: 'spa', down: 'atk' },
  { id: 'mild', zhHant: '慢吞吞', up: 'spa', down: 'def' },
  { id: 'rash', zhHant: '馬虎', up: 'spa', down: 'spd' },
  { id: 'quiet', zhHant: '冷靜', up: 'spa', down: 'spe' },
  { id: 'calm', zhHant: '溫和', up: 'spd', down: 'atk' },
  { id: 'gentle', zhHant: '溫順', up: 'spd', down: 'def' },
  { id: 'careful', zhHant: '慎重', up: 'spd', down: 'spa' },
  { id: 'sassy', zhHant: '自大', up: 'spd', down: 'spe' },
  { id: 'timid', zhHant: '膽小', up: 'spe', down: 'atk' },
  { id: 'hasty', zhHant: '急躁', up: 'spe', down: 'def' },
  { id: 'jolly', zhHant: '爽朗', up: 'spe', down: 'spa' },
  { id: 'naive', zhHant: '天真', up: 'spe', down: 'spd' },
];

// Champions 刪除的 4 種（來源：社群整理，待官方確認）
export const championsRemovedNatures = ['hardy', 'docile', 'bashful', 'quirky'];

const sharedMechanics = {
  statStages: [0.25, 2 / 7, 1 / 3, 0.4, 0.5, 2 / 3, 1, 1.5, 2, 2.5, 3, 3.5, 4],
  damageRolls: [85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100],
  stab: 1.5,
  adaptabilityStab: 2,
  critMultiplier: 1.5,
  critStageRates: [1 / 24, 1 / 8, 1 / 2, 1, 1],
  spreadMultiplier: 0.75,
  burnPhysicalMultiplier: 0.5,
  weatherMultipliers: {
    sun: { fire: 1.5, water: 0.5 },
    rain: { water: 1.5, fire: 0.5 },
    sand: {},
    snow: {},
  },
  /**
   * 天氣給「某個屬性的寶可夢」的防禦加成。
   * 沙暴讓岩石屬性特防 ×1.5；第九世代的雪讓冰屬性防禦 ×1.5（冰雹已經不存在）。
   * 算在能力值那一段，不是最終傷害倍率。
   */
  weatherDefenseBoosts: {
    sand: { speciesType: 'rock', stat: 'spd', value: 1.5 },
    snow: { speciesType: 'ice', stat: 'def', value: 1.5 },
  },
  /**
   * 天氣殘傷。第九世代只有沙暴會扣血，雪不會。
   * 岩石／地面／鋼不受沙暴傷害。
   */
  weatherResidual: {
    sand: { fraction: 1 / 16, immuneTypes: ['rock', 'ground', 'steel'] },
  },
  terrainMultipliers: {
    electric: { electric: 1.3 },
    grassy: { grass: 1.3 },
    psychic: { psychic: 1.3 },
    misty: { dragon: 0.5 },
  },
  /**
   * 場地只對「接地」的寶可夢生效 —— 飛行屬性、漂浮、氣球都不算接地。
   *   attacker: 威力加成看「攻方」接不接地（電氣／青草／精神場地）
   *   defender: 減傷看「守方」接不接地（薄霧場地的龍招減半）
   * 哪一邊看哪一邊寫在 terrainSide 裡，免得引擎自己猜。
   */
  terrainGroundedOnly: true,
  terrainSide: { electric: 'attacker', grassy: 'attacker', psychic: 'attacker', misty: 'defender' },
  /** 青草場地每回合回復接地寶可夢最大 HP 的 1/16。 */
  terrainResidual: {
    grassy: { heal: 1 / 16 },
  },
  screens: { reflect: 0.5, lightScreen: 0.5, doublesValue: 2732 / 4096 },
  weatherTurns: 5,
  terrainTurns: 5,
  tailwindTurns: 4,
  trickRoomTurns: 5,
};

export const mechanicsByPlatform = {
  sv: {
    ...sharedMechanics,
    label: '本傳（朱／紫）',
    level: { fixed: false, default: 50, min: 1, max: 100 },
    investment: { kind: 'ev', perStat: 252, total: 508, step: 4 },
    ivs: { enabled: true, min: 0, max: 31, default: 31 },
    natureLabel: '性格',
    natureMultiplier: { up: 1.1, down: 0.9 },
    tera: {
      enabled: true,
      stabWithOriginalType: 2.0,
      stabNewType: 1.5,
      // 適應力：太晶屬性和原本屬性重疊時拉到 2.25
      adaptabilityStabWithOriginalType: 2.25,
      // 星晶：防禦屬性不變；攻擊面原本就有的屬性照 2 倍，其餘一律 ×1.2
      stellarOriginalType: 2.0,
      stellarAdaptabilityOriginalType: 2.25,
      stellarOtherTypes: 1.2,
    },
    status: {
      paralysis: { speedMultiplier: 0.5, fullParalysisChance: 0.25 },
      sleep: { maxTurns: 3 },
      freeze: { maxTurns: null, thawChance: 0.2 },
    },
    protectPp: 16,
  },
  champions: {
    ...sharedMechanics,
    label: 'Pokémon Champions',
    level: { fixed: true, default: 50, min: 50, max: 50 },
    investment: { kind: 'sp', perStat: 32, total: 66, step: 1 },
    ivs: { enabled: false, min: 31, max: 31, default: 31 },
    natureLabel: '能力傾向',
    natureMultiplier: { up: 1.1, down: 0.9 },
    // 太晶尚未實裝（2026 下半年只有 Mega 可用），因此在 Champions 平台隱藏整個太晶 UI。
    // 之後官方開放時，把這裡改成 true 即可，不必改程式。
    tera: {
      enabled: false,
      stabWithOriginalType: 2.0,
      stabNewType: 1.5,
      // 適應力：太晶屬性和原本屬性重疊時拉到 2.25
      adaptabilityStabWithOriginalType: 2.25,
      // 星晶：防禦屬性不變；攻擊面原本就有的屬性照 2 倍，其餘一律 ×1.2
      stellarOriginalType: 2.0,
      stellarAdaptabilityOriginalType: 2.25,
      stellarOtherTypes: 1.2,
    },
    status: {
      paralysis: { speedMultiplier: 0.5, fullParalysisChance: 0.125 },
      sleep: { maxTurns: 3 },
      freeze: { maxTurns: 3, thawChance: 0.25 },
    },
    protectPp: 8,
  },
};
