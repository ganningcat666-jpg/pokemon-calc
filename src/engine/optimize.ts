/**
 * 配點最佳化。
 *
 * 回答的是實戰真正會問的問題：
 *   「要怎麼加點才能穩定吃下振翼發的暗影球？」
 *   「要怎麼加點才能穩定一刀帶走對面？」
 *   「要贏過準速故勒頓需要幾點速度？」
 *
 * 耐久部分是聯合求解：HP 同時被物理與特殊兩邊共用，所以掃 HP 的每個刻度，
 * 各自找出需要的防禦／特防最小值，再取總點數最小的解。
 *
 * Champions（SP 制）的搜尋空間只有 33 個刻度、1 SP = 1 實數值，
 * 所以這裡給出的是「唯一最省配點」，不是近似解。
 */

import type { FieldState, SideBuild } from './damage';
import { calculate, type Dex } from './damage';
import { killsGuaranteed, survivesGuaranteed } from './ko';
import { investmentSteps, STAT_LABELS } from './stats';
import type { StatKey } from '../data/types';

export interface SurviveGoal {
  /** 對手（攻方）的配置 */
  attacker: SideBuild;
  moveId: string;
  field: FieldState;
  label: string;
}

export interface KoGoal {
  /** 對手（守方）的配置 */
  defender: SideBuild;
  moveId: string;
  field: FieldState;
  label: string;
  /** 幾刀內確定擊倒，預設 1 */
  hits?: number;
}

export interface BulkSolution {
  hp: number;
  def: number;
  spd: number;
  total: number;
  /** 各目標是否達成 */
  satisfied: boolean;
}

export interface BulkResult {
  solutions: BulkSolution[];
  /** 沒有任何配點能達成的目標 */
  impossible: string[];
  budget: number;
}

const clone = (b: SideBuild, invest: Partial<Record<StatKey, number>>): SideBuild => ({
  ...b,
  invest: { ...b.invest, ...invest },
});

/**
 * 求「最少投資撐下這些攻擊」。
 * 穩定撐下 = 連最大隨機數都打不死。
 */
export function solveSurvive(
  dex: Dex,
  me: SideBuild,
  goals: SurviveGoal[],
  opts: { maxSolutions?: number } = {}
): BulkResult {
  const mech = dex.data.mechanics;
  const steps = investmentSteps(mech);
  const budget = mech.investment.total;
  const maxSolutions = opts.maxSolutions ?? 3;

  const physical: SurviveGoal[] = [];
  const special: SurviveGoal[] = [];
  const impossible: string[] = [];

  for (const g of goals) {
    const move = dex.moves.get(g.moveId);
    if (!move) continue;
    // 精神衝擊這類特殊招打物理防禦，要歸到物理那邊
    const hitsDef =
      move.category === 'physical' || move.effects.some((e) => e.type === 'targetPhysicalDefense');
    (hitsDef ? physical : special).push(g);
  }

  const survivesAll = (list: SurviveGoal[], build: SideBuild): boolean =>
    list.every((g) => {
      const r = calculate({ dex, attacker: g.attacker, defender: build, moveId: g.moveId, field: g.field });
      if (!r.ok) return true; // 無傷害 / 無效 → 當作撐得住
      const currentHp = Math.max(1, Math.round(r.defenderHp * build.hpPercent));
      return survivesGuaranteed(r.rolls, currentHp);
    });

  /** 在固定 HP 下，找出滿足該組目標的最小防禦投資。 */
  const minDefenseFor = (
    list: SurviveGoal[], hpInvest: number, statKey: 'def' | 'spd'
  ): number | null => {
    if (list.length === 0) return 0;
    for (const v of steps) {
      if (hpInvest + v > budget) break;
      if (survivesAll(list, clone(me, { hp: hpInvest, [statKey]: v }))) return v;
    }
    return null;
  };

  const solutions: BulkSolution[] = [];
  for (const hp of steps) {
    if (hp > budget) break;
    const def = minDefenseFor(physical, hp, 'def');
    const spd = minDefenseFor(special, hp, 'spd');
    if (def === null || spd === null) continue;
    const total = hp + def + spd;
    if (total > budget) continue;
    solutions.push({ hp, def, spd, total, satisfied: true });
  }

  if (solutions.length === 0) {
    // 分開確認是哪個目標做不到，給使用者明確回饋
    const maxBuild = clone(me, {
      hp: mech.investment.perStat, def: mech.investment.perStat, spd: mech.investment.perStat,
    });
    for (const g of [...physical, ...special]) {
      if (!survivesAll([g], maxBuild)) impossible.push(g.label);
    }
  }

  solutions.sort((a, b) => a.total - b.total || a.hp - b.hp);

  // 只保留「總點數最少」的那些解。列出總點數 0、1、2 的三個解沒有意義，
  // 真正有用的是同樣花最少點數、但分配方式不同的幾種選擇
  // （例如同樣 20 點：全點 HP vs 全點防禦，對其他攻擊的表現不一樣）。
  const minTotal = solutions.length > 0 ? solutions[0].total : 0;
  const seen = new Set<string>();
  const trimmed: BulkSolution[] = [];
  for (const s of solutions) {
    if (s.total !== minTotal) break;
    const key = `${s.hp}/${s.def}/${s.spd}`;
    if (seen.has(key)) continue;
    seen.add(key);
    trimmed.push(s);
    if (trimmed.length >= maxSolutions) break;
  }

  return { solutions: trimmed, impossible, budget };
}

export interface KoSolution {
  stat: StatKey;
  invest: number;
  total: number;
  hits: number;
}

/**
 * 求「最少投資穩定擊倒」。
 * 穩定擊倒 = 連最小隨機數都能打死（一刀），或 n 刀內確定。
 */
export function solveKO(
  dex: Dex,
  me: SideBuild,
  goal: KoGoal
): { solution: KoSolution | null; impossible: boolean } {
  const mech = dex.data.mechanics;
  const steps = investmentSteps(mech);
  const move = dex.moves.get(goal.moveId);
  if (!move || move.category === 'status') return { solution: null, impossible: true };

  const useDef = move.effects.some((e) => e.type === 'useDefenseAsAttack');
  const stat: StatKey = useDef ? 'def' : move.category === 'physical' ? 'atk' : 'spa';
  const hits = goal.hits ?? 1;

  for (const v of steps) {
    const build = clone(me, { [stat]: v });
    const r = calculate({ dex, attacker: build, defender: goal.defender, moveId: goal.moveId, field: goal.field });
    if (!r.ok) continue;
    const currentHp = Math.max(1, Math.round(r.defenderHp * goal.defender.hpPercent));
    const need = hits === 1 ? currentHp : Math.ceil(currentHp / hits);
    if (killsGuaranteed(r.rolls, need)) {
      return { solution: { stat, invest: v, total: v, hits }, impossible: false };
    }
  }
  return { solution: null, impossible: true };
}

/** 求「要達到這個速度值，最少要投資多少」。 */
export function solveSpeed(
  dex: Dex,
  me: SideBuild,
  targetSpeed: number
): { invest: number; speed: number } | null {
  const mech = dex.data.mechanics;
  const species = dex.species.get(me.speciesId);
  if (!species) return null;
  const nature = dex.natures.get(me.natureId);

  for (const v of investmentSteps(mech)) {
    const build = clone(me, { spe: v });
    const speed = calcSpeed(dex, build, species.base.spe, nature);
    if (speed > targetSpeed) return { invest: v, speed };
  }
  return null;
}

function calcSpeed(
  dex: Dex,
  build: SideBuild,
  baseSpe: number,
  nature: ReturnType<Dex['natures']['get']>
): number {
  const mech = dex.data.mechanics;
  const nat = !nature || nature.up === nature.down ? 1
    : nature.up === 'spe' ? mech.natureMultiplier.up
      : nature.down === 'spe' ? mech.natureMultiplier.down : 1;
  if (mech.investment.kind === 'sp') return Math.floor((baseSpe + build.invest.spe + 20) * nat);
  const iv = mech.ivs.enabled ? build.ivs.spe : mech.ivs.default;
  const common = Math.floor(((2 * baseSpe + iv + Math.floor(build.invest.spe / 4)) * build.level) / 100);
  return Math.floor((common + 5) * nat);
}

/** 把一組解翻成人看得懂的字串。 */
export function describeBulkSolution(s: BulkSolution, mech: Dex['data']['mechanics']): string {
  const unit = mech.investment.kind === 'sp' ? 'SP' : '努力';
  const parts: string[] = [];
  if (s.hp) parts.push(`${STAT_LABELS.hp} ${s.hp}`);
  if (s.def) parts.push(`${STAT_LABELS.def} ${s.def}`);
  if (s.spd) parts.push(`${STAT_LABELS.spd} ${s.spd}`);
  if (parts.length === 0) return `不用投資就撐得住（0 ${unit}）`;
  return `${parts.join(' / ')}（共 ${s.total} ${unit}，剩 ${mech.investment.total - s.total}）`;
}
