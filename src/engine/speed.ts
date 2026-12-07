/**
 * 速度線。
 *
 * 對手配置未知時，實戰上有意義的只有三條線：
 *   最速 = 滿投資 + 加速性格
 *   準速 = 滿投資 + 中性性格
 *   無投資 = 0 投資 + 中性性格（真的刻意降速就不必算了）
 *
 * 再疊上圍巾 / 順風 / 麻痺 / 能力階級，直接看自己卡在誰前面誰後面。
 */

import type { Dex } from '../data/dex';
import type { Mechanics, Species } from '../data/types';
import { stageMultiplier } from './stats';

export interface SpeedModifiers {
  stage: number;
  scarf: boolean;
  tailwind: boolean;
  paralysis: boolean;
  trickRoom: boolean;
}

export const NO_MODIFIERS: SpeedModifiers = {
  stage: 0, scarf: false, tailwind: false, paralysis: false, trickRoom: false,
};

export interface SpeedTier {
  speciesId: string;
  name: string;
  baseSpe: number;
  /** 最速：滿投資 + 加速性格 */
  max: number;
  /** 準速：滿投資 + 中性 */
  neutral: number;
  /** 無投資 + 中性 */
  min: number;
}

function rawSpeed(base: number, invest: number, level: number, iv: number, natMult: number, mech: Mechanics): number {
  if (mech.investment.kind === 'sp') return Math.floor((base + invest + 20) * natMult);
  const common = Math.floor(((2 * base + iv + Math.floor(invest / 4)) * level) / 100);
  return Math.floor((common + 5) * natMult);
}

/** 疊上場上修正。回傳最終速度值。 */
export function applySpeedModifiers(speed: number, mods: SpeedModifiers, mech: Mechanics): number {
  let v = Math.floor(speed * stageMultiplier(mods.stage, mech));
  if (mods.scarf) v = Math.floor(v * 1.5);
  if (mods.tailwind) v = Math.floor(v * 2);
  if (mods.paralysis) v = Math.floor(v * mech.status.paralysis.speedMultiplier);
  return v;
}

/** 算出資料裡每一隻的三條速度線。 */
export function speedTiers(dex: Dex, mods: SpeedModifiers = NO_MODIFIERS): SpeedTier[] {
  const mech = dex.data.mechanics;
  const level = mech.level.default;
  const iv = mech.ivs.default;
  const maxInvest = mech.investment.perStat;

  return dex.data.pokemon
    .map((p: Species) => {
      const max = applySpeedModifiers(
        rawSpeed(p.base.spe, maxInvest, level, iv, mech.natureMultiplier.up, mech), mods, mech
      );
      const neutral = applySpeedModifiers(
        rawSpeed(p.base.spe, maxInvest, level, iv, 1, mech), mods, mech
      );
      const min = applySpeedModifiers(
        rawSpeed(p.base.spe, 0, level, iv, 1, mech), mods, mech
      );
      return { speciesId: p.id, name: p.name.zhHant, baseSpe: p.base.spe, max, neutral, min };
    })
    .sort((a, b) => b.max - a.max);
}

export interface SpeedComparison {
  /** 我比這些線快 */
  fasterThan: number;
  /** 總共幾條線 */
  total: number;
  /** 緊鄰在我上面的線 */
  justAbove: { name: string; label: string; value: number } | null;
  /** 緊鄰在我下面的線 */
  justBelow: { name: string; label: string; value: number } | null;
}

/** 把我的速度值插進環境速度表，看卡在哪。 */
export function compareSpeed(tiers: SpeedTier[], mySpeed: number, trickRoom = false): SpeedComparison {
  const lines: { name: string; label: string; value: number }[] = [];
  for (const t of tiers) {
    lines.push({ name: t.name, label: '最速', value: t.max });
    lines.push({ name: t.name, label: '準速', value: t.neutral });
    lines.push({ name: t.name, label: '無投資', value: t.min });
  }
  lines.sort((a, b) => b.value - a.value);

  const above = lines.filter((l) => l.value > mySpeed);
  const below = lines.filter((l) => l.value < mySpeed);
  const fasterThan = below.length;

  return {
    fasterThan: trickRoom ? above.length : fasterThan,
    total: lines.length,
    justAbove: above.length ? above[above.length - 1] : null,
    justBelow: below.length ? below[0] : null,
  };
}
