// 資料 schema 的型別定義。與 scripts/build-data.mjs 產生的 JSON 一一對應。

export type StatKey = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';
export type TypeKey =
  | 'normal' | 'fire' | 'water' | 'electric' | 'grass' | 'ice'
  | 'fighting' | 'poison' | 'ground' | 'flying' | 'psychic'
  | 'bug' | 'rock' | 'ghost' | 'dragon' | 'dark' | 'steel' | 'fairy';

/**
 * 太晶屬性。星晶（stellar）不是一般屬性：
 * 它不會換掉防禦屬性，也不在相剋表裡，所以得跟 TypeKey 分開。
 */
export type TeraType = TypeKey | 'stellar';

export type Platform = 'sv' | 'champions';
export type MoveCategory = 'physical' | 'special' | 'status';
export type Weather = 'none' | 'sun' | 'rain' | 'sand' | 'snow';
export type Terrain = 'none' | 'electric' | 'grassy' | 'psychic' | 'misty';
export type Status = 'none' | 'burn' | 'paralysis' | 'poison' | 'toxic' | 'sleep' | 'freeze';

/** 效果原語。type 是唯一的識別，程式只認得 type，不認得道具/招式名稱。 */
export interface Effect {
  type: string;
  /** true 代表不影響傷害數字，引擎不認得也不會發警示。 */
  cosmetic?: boolean;
  [key: string]: unknown;
}

export interface Named {
  id: string;
  name: { zhHant: string; en: string };
  aliases?: string[];
}

export interface Species extends Named {
  types: TypeKey[];
  base: Record<StatKey, number>;
  abilities: string[];
  /** 全國圖鑑編號。同一個編號可能有多筆（地區形態、超級進化）。 */
  dex?: number;
  /** 超級進化型態。 */
  mega?: boolean;
  /** 體重（公斤）。打草結、重磅衝撞這類依體重算威力的招需要。 */
  weight?: number;
  /** 未登場於本作（過去世代、超級進化…）。仍可計算，只是不合法。 */
  svLegal?: boolean;
}

export interface Move extends Named {
  type: TypeKey;
  category: MoveCategory;
  power: number | null;
  accuracy: number | null;
  pp: number | null;
  priority: number;
  target: string;
  effects: Effect[];
  /** 招式旗標（接觸、拳、音、脈衝…）。硬爪、鐵拳這類特性靠它判斷。 */
  flags?: string[];
  /** 有發動機率的附加效果：強行會把它換成 ×1.3 傷害。 */
  hasSecondary?: boolean;
  /** 官方數值尚未確認，或威力本來就不固定：不要算出假數字。 */
  unverified?: boolean;
  /** 附加效果已用效果原語建模。沒有這個旗標代表威力／命中正確，但附加效果未建模。 */
  effectsModelled?: boolean;
}

export interface Item extends Named {
  effects: Effect[];
  /** 打不落（超級石、面具、朽劑朽盾）：拍落的 ×1.5 不算。 */
  unknockable?: boolean;
  /** 只對這幾隻有效（面具只對厄鬼槪）；其他人拿著算成沒效果。 */
  requiresHolder?: string[];
}

export interface Ability extends Named {
  effects: Effect[];
  /** 同 Move.effectsModelled。 */
  effectsModelled?: boolean;
}

export interface Nature {
  id: string;
  zhHant: string;
  up: StatKey | null;
  down: StatKey | null;
}

export interface Mechanics {
  label: string;
  statStages: number[];
  damageRolls: number[];
  stab: number;
  adaptabilityStab: number;
  critMultiplier: number;
  critStageRates: number[];
  spreadMultiplier: number;
  burnPhysicalMultiplier: number;
  weatherMultipliers: Record<string, Partial<Record<TypeKey, number>>>;
  weatherDefenseBoosts: Record<string, { speciesType: TypeKey; stat: StatKey; value: number }>;
  weatherResidual: Record<string, { fraction: number; immuneTypes: TypeKey[] }>;
  terrainMultipliers: Record<string, Partial<Record<TypeKey, number>>>;
  terrainGroundedOnly: boolean;
  terrainSide: Record<string, 'attacker' | 'defender'>;
  terrainResidual: Record<string, { heal: number }>;
  screens: { reflect: number; lightScreen: number; doublesValue: number };
  weatherTurns: number;
  terrainTurns: number;
  tailwindTurns: number;
  trickRoomTurns: number;
  level: { fixed: boolean; default: number; min: number; max: number };
  investment: { kind: 'ev' | 'sp'; perStat: number; total: number; step: number };
  ivs: { enabled: boolean; min: number; max: number; default: number };
  natureLabel: string;
  natureMultiplier: { up: number; down: number };
  tera: {
    enabled: boolean;
    stabWithOriginalType: number;
    stabNewType: number;
    adaptabilityStabWithOriginalType: number;
    stellarOriginalType: number;
    stellarAdaptabilityOriginalType: number;
    stellarOtherTypes: number;
  };
  status: {
    paralysis: { speedMultiplier: number; fullParalysisChance: number };
    sleep: { maxTurns: number };
    freeze: { maxTurns: number | null; thawChance: number };
  };
  protectPp: number;
}

export interface RegulationData {
  id: string;
  platform: Platform;
  name: string;
  startsAt: string | null;
  endsAt: string | null;
  gimmicks: { mega: boolean; tera: boolean; dynamax: boolean; zmove: boolean };
  mechanics: Mechanics;
  natures: Nature[];
  typeChart: Record<TypeKey, Partial<Record<TypeKey, number>>>;
  typeNames: Record<TypeKey, string>;
  pokemon: Species[];
  moves: Move[];
  items: Item[];
  abilities: Ability[];
  /**
   * 招式學習表：寶可夢 id → moves 陣列的索引。
   * 存索引而不是字串 id，七萬多組合可以省下三分之二體積。
   * 只有吃全圖鑑的賽制有；沒有這個欄位代表招式池小到全部可選即可。
   */
  learnsets?: Record<string, number[]>;
}

export interface ManifestEntry {
  id: string;
  platform: Platform;
  name: string;
  startsAt: string | null;
  endsAt: string | null;
  file: string;
}

export interface Manifest {
  schemaVersion: number;
  dataVersion: string;
  generatedAt: string;
  defaultRegulation: string;
  shared: string;
  /** 全圖鑑別名表（schema v2 起） */
  aliases?: string;
  /** 全中文字注音表（schema v2 起） */
  zhuyin?: string;
  changelog?: string[];
  regulations: ManifestEntry[];
}

export interface SharedData {
  /** 手寫的破音字修正，會蓋過自動產生的注音表 */
  zhuyinOverrides: Record<string, string>;
  keyboardToZhuyin: Record<string, string>;
}

/** 單一寶可夢的別名資料。regions 標出該名稱來自哪個地區（含舊譯）。 */
export interface AliasEntry {
  dex?: number;
  primary?: string;
  aliases: string[];
  regions?: Partial<Record<'cn' | 'tw' | 'hk' | 'zh_nin', string[]>>;
  /** 來自人工知識庫的民間譯名 */
  manual?: string[];
}

export interface AliasTable {
  generatedAt: string | null;
  sources?: Record<string, unknown>;
  entries: Record<string, AliasEntry>;
}

/**
 * 注音表以注音分組存放：{ "ㄓㄨㄥ": "中忠鐘…" }。
 * 載入時展開成 字 → 注音，體積只有逐字存放的四分之一。
 */
export type ZhuyinGrouped = Record<string, string>;
