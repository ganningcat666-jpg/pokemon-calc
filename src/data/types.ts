// 資料 schema 的型別定義。與 scripts/build-data.mjs 產生的 JSON 一一對應。

export type StatKey = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';
export type TypeKey =
  | 'normal' | 'fire' | 'water' | 'electric' | 'grass' | 'ice'
  | 'fighting' | 'poison' | 'ground' | 'flying' | 'psychic'
  | 'bug' | 'rock' | 'ghost' | 'dragon' | 'dark' | 'steel' | 'fairy';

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
  /** 官方數值尚未確認：不要算出假數字。 */
  unverified?: boolean;
}

export interface Item extends Named {
  effects: Effect[];
}

export interface Ability extends Named {
  effects: Effect[];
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
  terrainMultipliers: Record<string, Partial<Record<TypeKey, number>>>;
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
  tera: { enabled: boolean; stabWithOriginalType: number; stabNewType: number };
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
