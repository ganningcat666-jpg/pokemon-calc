/**
 * 能力值計算：本傳與 Champions 是兩套完全不同的公式，不是「關掉個體值」。
 *
 * 本傳（朱／紫）
 *   HP   = floor((2*種族 + 個體 + floor(努力/4)) * 等級 / 100) + 等級 + 10
 *   其他 = floor((floor((2*種族 + 個體 + floor(努力/4)) * 等級 / 100) + 5) * 性格)
 *
 * Champions（固定 Lv50、個體固定 31）
 *   HP   = 種族 + SP + 75
 *   其他 = floor((種族 + SP + 20) * 能力傾向)
 *   → 1 SP 剛好 = 1 點實數值，總共 66 點、單項上限 32。
 *
 * 註：Champions 公式等價於把本傳公式代入 Lv50 / IV31 後，用 1SP≈8努力 的尺度重寫。
 * 來源為社群整理，尚未經官方文件確認；要改公式只需動這一支檔案。
 */

import type { Mechanics, Nature, StatKey } from '../data/types';

export const STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

export const STAT_LABELS: Record<StatKey, string> = {
  hp: 'HP', atk: '攻擊', def: '防禦', spa: '特攻', spd: '特防', spe: '速度',
};

export function natureMultiplier(nature: Nature | undefined, stat: StatKey, mech: Mechanics): number {
  if (!nature || stat === 'hp') return 1;
  if (nature.up === stat && nature.down !== stat) return mech.natureMultiplier.up;
  if (nature.down === stat && nature.up !== stat) return mech.natureMultiplier.down;
  return 1;
}

export interface StatInput {
  base: number;
  stat: StatKey;
  level: number;
  iv: number;
  /** 本傳是努力值(0-252)，Champions 是 SP(0-32) */
  invest: number;
  nature: Nature | undefined;
  mech: Mechanics;
}

export function calcStat({ base, stat, level, iv, invest, nature, mech }: StatInput): number {
  const nat = natureMultiplier(nature, stat, mech);

  if (mech.investment.kind === 'sp') {
    // Champions
    if (stat === 'hp') return base + invest + 75;
    return Math.floor((base + invest + 20) * nat);
  }

  // 本傳
  const common = Math.floor(((2 * base + iv + Math.floor(invest / 4)) * level) / 100);
  if (stat === 'hp') return common + level + 10;
  return Math.floor((common + 5) * nat);
}

/** 一次算出六圍。 */
export function calcAllStats(
  base: Record<StatKey, number>,
  level: number,
  ivs: Record<StatKey, number>,
  invest: Record<StatKey, number>,
  nature: Nature | undefined,
  mech: Mechanics
): Record<StatKey, number> {
  const out = {} as Record<StatKey, number>;
  for (const stat of STAT_KEYS) {
    out[stat] = calcStat({
      base: base[stat], stat, level,
      iv: mech.ivs.enabled ? ivs[stat] : mech.ivs.default,
      invest: invest[stat], nature, mech,
    });
  }
  return out;
}

/** 能力階級倍率（-6 ~ +6）。 */
export function stageMultiplier(stage: number, mech: Mechanics): number {
  const clamped = Math.max(-6, Math.min(6, stage));
  return mech.statStages[clamped + 6];
}

/** 這個平台允許的投資上限與步進。 */
export function investmentSpec(mech: Mechanics) {
  return mech.investment;
}

/** 檢查投資總量是否超過上限。回傳剩餘點數（可為負）。 */
export function remainingInvestment(invest: Record<StatKey, number>, mech: Mechanics): number {
  const used = STAT_KEYS.reduce((sum, k) => sum + (invest[k] || 0), 0);
  return mech.investment.total - used;
}

/** 產生該平台所有合法的投資刻度（本傳 0,4,…,252；Champions 0,1,…,32）。 */
export function investmentSteps(mech: Mechanics): number[] {
  const { perStat, step } = mech.investment;
  const out: number[] = [];
  for (let v = 0; v <= perStat; v += step) out.push(v);
  return out;
}

/** 耐久指數：HP × 防禦。用來比較兩套配點誰比較肉。 */
export function bulkIndex(hp: number, defStat: number): number {
  return Math.round((hp * defStat) / 100);
}
