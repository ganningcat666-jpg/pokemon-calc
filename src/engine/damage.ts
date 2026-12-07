/**
 * 傷害計算核心。
 *
 * 計算順序沿用第九世代：
 *   基礎傷害 → 擴散(0.75) → 天氣 → 急所(1.5) → 隨機數(85~100)
 *            → 本系加成 → 屬性相剋 → 燒傷 → 最終倍率（牆、道具、特性）
 * 每一步都用 pokeRound（.5 以下捨去、以上進位）。
 *
 * 所有倍率都從資料的 effects 原語推出來，程式不認得任何道具或招式名稱。
 */

import { buildDex, typeEffectiveness, type Dex } from '../data/dex';
import type {
  Effect, Mechanics, Move, Species, StatKey, Status, Terrain, TypeKey, Weather,
} from '../data/types';
import { findEffect, findUnsupported, hasEffect, type EffectWarning } from './effects';
import { calcAllStats, stageMultiplier } from './stats';

export { buildDex };
export type { Dex };

export interface SideBuild {
  speciesId: string;
  level: number;
  natureId: string;
  ivs: Record<StatKey, number>;
  invest: Record<StatKey, number>;
  abilityId: string | null;
  itemId: string | null;
  boosts: Record<StatKey, number>;
  status: Status;
  /** 目前 HP 佔最大值的比例，0~1 */
  hpPercent: number;
  teraActive: boolean;
  teraType: TypeKey | null;
}

export interface FieldState {
  format: 'single' | 'double';
  weather: Weather;
  terrain: Terrain;
  reflect: boolean;
  lightScreen: boolean;
  crit: boolean;
  /** 擴散招實際打到幾隻（1 就不吃 0.75） */
  targetCount: 1 | 2;
  /** 攻方本回合已被攻擊過（報復、雪崩會因此加倍） */
  attackerWasHit: boolean;
  /** 連續攻擊要算幾下；null 代表用招式的預設值 */
  multiHitCount: number | null;
}

export interface DamageResult {
  ok: boolean;
  reason?: string;
  rolls: number[];
  min: number;
  max: number;
  minPercent: number;
  maxPercent: number;
  defenderHp: number;
  attackStat: number;
  defenseStat: number;
  effectiveness: number;
  /** 這次計算的攻擊段數（非連續招為 1） */
  hits: number;
  /** 單下的傷害範圍（連續招才有意義） */
  perHit?: { min: number; max: number };
  /** 攻方每回合自傷（生命寶珠、反作用力以外的固定殘傷） */
  attackerResidual: number;
  /** 守方每回合殘傷（正值扣血、負值回血） */
  defenderResidual: number;
  warnings: EffectWarning[];
  notes: string[];
}

export function pokeRound(n: number): number {
  return n % 1 > 0.5 ? Math.ceil(n) : Math.floor(n);
}

const chain = (value: number, multiplier: number): number => pokeRound(value * multiplier);

function emptyResult(reason: string, warnings: EffectWarning[] = []): DamageResult {
  return {
    ok: false, reason, rolls: [], min: 0, max: 0, minPercent: 0, maxPercent: 0,
    defenderHp: 0, attackStat: 0, defenseStat: 0, effectiveness: 1, hits: 1,
    attackerResidual: 0, defenderResidual: 0, warnings, notes: [],
  };
}

/** 太晶化後的實際屬性。 */
export function effectiveTypes(species: Species, side: SideBuild, mech: Mechanics): TypeKey[] {
  if (mech.tera.enabled && side.teraActive && side.teraType) return [side.teraType];
  return species.types;
}

/** 本系加成倍率。 */
function stabMultiplier(
  species: Species, side: SideBuild, moveType: TypeKey, mech: Mechanics, adaptability: boolean
): number {
  const original = species.types.includes(moveType);
  const tera = mech.tera.enabled && side.teraActive && side.teraType === moveType;
  if (tera && original) return mech.tera.stabWithOriginalType;      // 2.0
  if (tera) return mech.tera.stabNewType;                            // 1.5
  if (original) return adaptability ? mech.adaptabilityStab : mech.stab;
  return 1;
}

/** 收集一方所有生效的效果（道具 + 特性）。 */
function sideEffects(dex: Dex, side: SideBuild): { effects: Effect[]; warnings: EffectWarning[] } {
  const effects: Effect[] = [];
  const warnings: EffectWarning[] = [];
  const item = side.itemId ? dex.items.get(side.itemId) : undefined;
  const ability = side.abilityId ? dex.abilities.get(side.abilityId) : undefined;
  if (item) {
    effects.push(...item.effects);
    warnings.push(...findUnsupported(item.effects, `道具：${item.name.zhHant}`));
  }
  if (ability) {
    effects.push(...ability.effects);
    warnings.push(...findUnsupported(ability.effects, `特性：${ability.name.zhHant}`));
  }
  return { effects, warnings };
}

/** 套用所有會改變「能力值」的效果（不是傷害倍率）。 */
function applyStatEffects(
  raw: number, stat: StatKey, effects: Effect[], side: SideBuild, field: FieldState, species: Species
): number {
  let value = raw;

  for (const e of effects) {
    switch (e.type) {
      case 'statMultiplier':
        if (e.stat === stat) value = Math.floor(value * (e.value as number));
        break;
      case 'weatherStatMultiplier':
        if (e.stat === stat && e.weather === field.weather) value = Math.floor(value * (e.value as number));
        break;
      case 'terrainStatMultiplier':
        if (e.stat === stat && e.terrain === field.terrain) value = Math.floor(value * (e.value as number));
        break;
      case 'statusStatMultiplier':
        if (e.stat === stat && side.status !== 'none') value = Math.floor(value * (e.value as number));
        break;
      case 'paradoxBoost': {
        // 古代活性 / 夸克充能：最高的那項 ×1.3（速度 ×1.5）
        const triggered =
          (e.trigger === 'sun' && field.weather === 'sun') ||
          (e.trigger === 'electricTerrain' && field.terrain === 'electric') ||
          (side.itemId === 'boosterenergy');
        if (!triggered) break;
        const order: StatKey[] = ['atk', 'def', 'spa', 'spd', 'spe'];
        let best: StatKey = 'atk';
        for (const k of order) if (species.base[k] > species.base[best]) best = k;
        if (best === stat) {
          value = Math.floor(value * ((stat === 'spe' ? e.speed : e.normal) as number));
        }
        break;
      }
      default:
        break;
    }
  }
  return value;
}

/** 打草結、踢倒：依「目標體重」分段的威力表（公斤 → 威力）。 */
const TARGET_WEIGHT_STEPS: Array<[number, number]> = [
  [200, 120], [100, 100], [50, 80], [25, 60], [10, 40], [0, 20],
];

/** 重磅衝撞、高溫重壓：依「攻方體重 ÷ 守方體重」分段。 */
const WEIGHT_RATIO_STEPS: Array<[number, number]> = [
  [5, 120], [4, 100], [3, 80], [2, 60], [0, 40],
];

function stepPower(steps: Array<[number, number]>, value: number): number {
  for (const [threshold, power] of steps) if (value >= threshold) return power;
  return steps[steps.length - 1][1];
}

/** powerMultiplierIf 的條件判斷。條件寫錯字一律當成不成立。 */
function conditionMet(
  e: Effect, attacker: SideBuild, defender: SideBuild, field: FieldState
): boolean {
  switch (e.condition) {
    case 'attackerStatus': {
      if (attacker.status === 'none') return false;
      const list = e.statuses as Status[] | undefined;
      return list ? list.includes(attacker.status) : true;
    }
    case 'targetStatus':
      return defender.status !== 'none';
    case 'attackerNoItem':
      return !attacker.itemId;
    case 'targetHasItem':
      return !!defender.itemId;
    case 'attackerWasHit':
      return field.attackerWasHit;
    default:
      return false;
  }
}

export interface HitPlan {
  hits: number;
  /** 每下威力不同的招（三旋擊 20/40/60） */
  powerPerHit?: number[];
  /** 可以讓使用者選的段數範圍 */
  range?: { min: number; max: number };
}

/**
 * 決定這次要算幾下。
 *   { hits: n }        固定段數（雙翼 2 下）
 *   { powerPerHit }    固定段數且每下威力遞增（三旋擊）
 *   { min, max }       2～5 下，預設 3；機靈骰子把下限拉到 4
 * field.multiHitCount 是使用者手動指定的，優先於預設值。
 */
export function planHits(move: Move, atkEffects: Effect[], field: FieldState): HitPlan {
  const e = findEffect(move.effects, 'multiHit');
  if (!e) return { hits: 1 };

  if (Array.isArray(e.powerPerHit)) {
    const list = e.powerPerHit as number[];
    return { hits: list.length, powerPerHit: list };
  }
  if (typeof e.hits === 'number') return { hits: e.hits };

  let min = (e.min as number) ?? 2;
  const max = (e.max as number) ?? 5;
  const floorEffect = findEffect(atkEffects, 'multiHitMinimum');
  if (floorEffect) min = Math.max(min, Math.min(floorEffect.value as number, max));

  const fallback = Math.min(Math.max(3, min), max);
  const chosen = field.multiHitCount ?? fallback;
  return { hits: Math.min(Math.max(chosen, min), max), range: { min, max } };
}

export interface CalcInput {
  dex: Dex;
  attacker: SideBuild;
  defender: SideBuild;
  moveId: string;
  field: FieldState;
}

export function calculate({ dex, attacker, defender, moveId, field }: CalcInput): DamageResult {
  const mech = dex.data.mechanics;
  const atkSpecies = dex.species.get(attacker.speciesId);
  const defSpecies = dex.species.get(defender.speciesId);
  const move = dex.moves.get(moveId);

  if (!atkSpecies || !defSpecies || !move) return emptyResult('資料不完整');

  const warnings: EffectWarning[] = [];
  const notes: string[] = [];

  warnings.push(...findUnsupported(move.effects, `招式：${move.name.zhHant}`));
  const atkSide = sideEffects(dex, attacker);
  const defSide = sideEffects(dex, defender);
  warnings.push(...atkSide.warnings, ...defSide.warnings);

  const defStats = calcAllStats(
    defSpecies.base, defender.level, defender.ivs, defender.invest,
    dex.natures.get(defender.natureId), mech
  );
  const defenderHp = defStats.hp;

  // 殘傷：影響 KO 機率，先算好帶出去
  const residual = computeResidual(atkSide.effects, defSide.effects, defenderHp, field);

  if (move.category === 'status') {
    const r = emptyResult('變化招，無直接傷害。', warnings);
    r.defenderHp = defenderHp;
    return r;
  }

  // --- 屬性相剋 ---
  const defTypes = effectiveTypes(defSpecies, defender, mech);
  const effectiveness = typeEffectiveness(dex, move.type, defTypes);

  const immunity = defSide.effects.find(
    (e) => e.type === 'typeImmunity' && e.moveType === move.type
  );
  if (effectiveness === 0 || immunity) {
    const r = emptyResult(
      immunity ? '守方特性使此屬性無效。' : '屬性無效，沒有傷害。', warnings
    );
    r.defenderHp = defenderHp;
    r.effectiveness = 0;
    return r;
  }

  // --- 不走傷害公式的固定傷害 ---
  // 地球上投／黑夜魔影＝等級；憤怒門牙／自然之怒＝目標現有 HP 的一半。
  // 這兩類不吃隨機數、不吃相剋倍率（但仍然吃屬性免疫，上面已經擋掉了）。
  const fixedLevel = findEffect(move.effects, 'fixedDamageLevel');
  const fixedFraction = findEffect(move.effects, 'fixedDamageTargetHp');
  if (fixedLevel || fixedFraction) {
    const amount = fixedLevel
      ? Math.max(1, Math.floor(attacker.level * ((fixedLevel.multiplier as number) ?? 1)))
      : Math.max(1, Math.floor(defenderHp * defender.hpPercent * (fixedFraction!.fraction as number)));
    notes.push(
      fixedLevel
        ? `固定傷害：等於攻方等級 ${attacker.level}，不受相剋、能力值與隨機數影響。`
        : '固定傷害：守方現有 HP 的一半，不受相剋、能力值與隨機數影響。'
    );
    const rolls = mech.damageRolls.map(() => amount);
    return {
      ok: true, rolls, min: amount, max: amount,
      minPercent: (amount / defenderHp) * 100, maxPercent: (amount / defenderHp) * 100,
      defenderHp, attackStat: 0, defenseStat: 0, effectiveness: 1, hits: 1,
      attackerResidual: residual.attacker, defenderResidual: residual.defender,
      warnings, notes,
    };
  }

  if (move.unverified || move.power === null) {
    // 兩種不同的「算不出來」：威力本來就浮動，以及資料還沒確認。
    // 兩者都不該掰一個數字出來，但要講清楚是哪一種。
    const reason =
      move.power === null
        ? '這招的威力不固定（取決於體重、剩餘ＨＰ、持有道具等），無法只憑配置算出傷害。'
        : '此招式的官方數值尚未確認，無法計算傷害。';
    const r = emptyResult(reason, warnings);
    r.defenderHp = defenderHp;
    r.effectiveness = effectiveness;
    return r;
  }
  // 威力由局勢決定的招（打草結、重磅衝撞、噴水）在資料裡是 0 佔位，
  // 真正的威力在下面算，不能在這裡就被當成「沒有傷害」擋掉。
  const hasDynamicPower =
    hasEffect(move.effects, 'powerByTargetWeight') ||
    hasEffect(move.effects, 'powerByWeightRatio') ||
    hasEffect(move.effects, 'powerByAttackerHp');

  if (move.power === 0 && !hasDynamicPower) {
    const r = emptyResult('此招式沒有傷害。', warnings);
    r.defenderHp = defenderHp;
    return r;
  }

  // 威力／命中是官方數值，但附加效果沒有用效果原語描述。
  // 不擋計算，只說清楚這個數字涵蓋到哪裡。
  if (!move.effectsModelled) {
    notes.push('此招附加效果未建模：威力與命中為官方數值，條件加成（如拍落、硬撐、雜技）未計入。');
  }

  // --- 攻守能力值 ---
  const atkStats = calcAllStats(
    atkSpecies.base, attacker.level, attacker.ivs, attacker.invest,
    dex.natures.get(attacker.natureId), mech
  );

  const useDefAsAtk = hasEffect(move.effects, 'useDefenseAsAttack');
  const useTargetAtk = hasEffect(move.effects, 'useTargetAttack');
  const hitsPhysicalDef = move.category === 'physical' || hasEffect(move.effects, 'targetPhysicalDefense');

  const atkKey: StatKey = useDefAsAtk ? 'def' : move.category === 'physical' ? 'atk' : 'spa';
  const defKey: StatKey = hitsPhysicalDef ? 'def' : 'spd';

  if (useDefAsAtk) notes.push('此招以攻方的防禦進行計算。');
  if (useTargetAtk) notes.push('此招以守方的攻擊進行計算。');
  if (hasEffect(move.effects, 'targetPhysicalDefense')) notes.push('此招為特殊招但打物理防禦。');

  // 急所：crit 時忽略攻方的負階級與守方的正階級。
  // 必定要害的招（暗冥強擊、水流連打）在這裡就把 crit 打開。
  const forcedCrit = hasEffect(move.effects, 'alwaysCrit');
  const crit = field.crit || forcedCrit;
  if (forcedCrit && !field.crit) notes.push('此招必定命中要害。');

  const ignoreBoosts = hasEffect(atkSide.effects, 'ignoresFoeBoosts');
  let defStage = crit ? Math.min(0, defender.boosts[defKey]) : defender.boosts[defKey];
  if (ignoreBoosts) {
    defStage = 0;
    notes.push('攻方特性無視守方能力變化。');
  }

  // 欺詐用的是守方的攻擊實數值與守方的能力階級，但仍算在攻方頭上
  // （燒傷之類「使用者」的減益照樣套用）。
  let attackStat: number;
  if (useTargetAtk) {
    const stage = crit ? Math.max(0, defender.boosts.atk) : defender.boosts.atk;
    attackStat = Math.floor(defStats.atk * stageMultiplier(stage, mech));
    attackStat = applyStatEffects(attackStat, 'atk', defSide.effects, defender, field, defSpecies);
  } else {
    const atkStage = crit ? Math.max(0, attacker.boosts[atkKey]) : attacker.boosts[atkKey];
    attackStat = Math.floor(atkStats[atkKey] * stageMultiplier(atkStage, mech));
    attackStat = applyStatEffects(attackStat, atkKey, atkSide.effects, attacker, field, atkSpecies);
  }

  let defenseStat = Math.floor(defStats[defKey] * stageMultiplier(defStage, mech));
  defenseStat = applyStatEffects(defenseStat, defKey, defSide.effects, defender, field, defSpecies);
  attackStat = Math.max(1, attackStat);
  defenseStat = Math.max(1, defenseStat);

  // --- 威力 ---
  let power = move.power;

  // 威力整個由局勢決定的招：先算出基礎威力，再套條件倍率
  const byTargetWeight = findEffect(move.effects, 'powerByTargetWeight');
  const byWeightRatio = findEffect(move.effects, 'powerByWeightRatio');
  const byAttackerHp = findEffect(move.effects, 'powerByAttackerHp');

  if (byTargetWeight) {
    if (defSpecies.weight === undefined) {
      warnings.push({ type: 'powerByTargetWeight', source: `招式：${move.name.zhHant}` });
    } else {
      power = stepPower(TARGET_WEIGHT_STEPS, defSpecies.weight);
      notes.push(`守方體重 ${defSpecies.weight} kg，威力 ${power}。`);
    }
  }
  if (byWeightRatio) {
    if (atkSpecies.weight === undefined || defSpecies.weight === undefined || defSpecies.weight <= 0) {
      warnings.push({ type: 'powerByWeightRatio', source: `招式：${move.name.zhHant}` });
    } else {
      const ratio = atkSpecies.weight / defSpecies.weight;
      power = stepPower(WEIGHT_RATIO_STEPS, ratio);
      notes.push(
        `體重比 ${atkSpecies.weight} ÷ ${defSpecies.weight} = ${ratio.toFixed(2)} 倍，威力 ${power}。`
      );
    }
  }
  if (byAttackerHp) {
    const max = (byAttackerHp.max as number) ?? 150;
    power = Math.max(1, Math.floor((max * Math.round(attacker.hpPercent * 100)) / 100));
    notes.push(`攻方剩餘 ${Math.round(attacker.hpPercent * 100)}% HP，威力 ${power}。`);
  }

  // 條件加成：硬撐、雜技、禍不單行、報復、雪崩、拍落
  for (const e of move.effects) {
    if (e.type !== 'powerMultiplierIf') continue;
    if (!conditionMet(e, attacker, defender, field)) continue;
    power = pokeRound(power * (e.value as number));
    notes.push(`${(e.label as string) ?? '條件成立'}，威力 ×${e.value} → ${power}。`);
  }

  // 舊寫法的拍落，保留相容
  const knockOff = findEffect(move.effects, 'powerBoostIfTargetItem');
  if (knockOff && defender.itemId) {
    power = pokeRound(power * (knockOff.multiplier as number));
    notes.push('守方有道具，威力提升。');
  }

  // --- 基礎傷害 ---
  // 包成函式，因為三旋擊這種每下威力不同的招要用不同威力重算。
  const isSpread = move.target === 'allAdjacentFoes' || move.target === 'allAdjacent';
  const spreadApplies = field.format === 'double' && isSpread && field.targetCount > 1;
  const weatherMod = mech.weatherMultipliers[field.weather]?.[move.type];

  const baseDamageFor = (p: number): number => {
    let d = Math.floor(
      Math.floor((Math.floor((2 * attacker.level) / 5 + 2) * p * attackStat) / defenseStat) / 50
    ) + 2;
    if (spreadApplies) d = chain(d, mech.spreadMultiplier);
    if (weatherMod) d = chain(d, weatherMod);
    if (crit) d = chain(d, mech.critMultiplier);
    return d;
  };

  if (spreadApplies) notes.push(`擴散招打到 ${field.targetCount} 隻，傷害 ×${mech.spreadMultiplier}。`);

  const damage = baseDamageFor(power);

  // --- 本系、相剋、燒傷、最終倍率 ---
  const adaptability = false; // 目前種子資料沒有適應力；原語已預留
  const stab = stabMultiplier(atkSpecies, attacker, move.type, mech, adaptability);

  // 無視燒傷減半的來源有兩種：攻方的特性（毅力），以及招式本身（硬撐）。
  const ignoresBurn =
    hasEffect(atkSide.effects, 'ignoreBurnDrop') || hasEffect(move.effects, 'ignoreBurnDrop');
  const burned =
    attacker.status === 'burn' && move.category === 'physical' && !ignoresBurn;
  if (attacker.status === 'burn' && move.category === 'physical' && ignoresBurn) {
    notes.push('燒傷的物理減半對這一招無效。');
  }

  const finalMultiplier = computeFinalMultiplier({
    atkEffects: atkSide.effects, defEffects: defSide.effects, move, field, mech,
    effectiveness, attacker, defender, notes, crit,
  });

  /** 把基礎傷害走完後半段（隨機數 → 本系 → 相剋 → 燒傷 → 最終倍率）。 */
  const finish = (base: number, roll: number): number => {
    let d = Math.floor((base * roll) / 100);
    d = chain(d, stab);
    d = Math.floor(d * effectiveness);
    if (burned) d = Math.floor(d * mech.burnPhysicalMultiplier);
    d = chain(d, finalMultiplier);
    return Math.max(1, d);
  };

  const perHitRolls = mech.damageRolls.map((roll) => finish(damage, roll));

  // --- 連續攻擊 ---
  const plan = planHits(move, atkSide.effects, field);
  let rolls = perHitRolls;
  if (plan.hits > 1) {
    if (plan.powerPerHit) {
      // 每下威力不同：逐下重算再相加
      const perHitBases = plan.powerPerHit.map((p) => baseDamageFor(p));
      rolls = mech.damageRolls.map((roll) =>
        perHitBases.reduce((sum, b) => sum + finish(b, roll), 0)
      );
      notes.push(`連續 ${plan.hits} 下，威力依序 ${plan.powerPerHit.join('／')}。`);
    } else {
      rolls = perHitRolls.map((d) => d * plan.hits);
      notes.push(
        plan.range
          ? `連續攻擊，這裡算 ${plan.hits} 下（可打 ${plan.range.min}～${plan.range.max} 下）。`
          : `連續攻擊，固定 ${plan.hits} 下。`
      );
    }
    notes.push('每下的隨機數各自獨立，所以實際分布比這個區間更集中在中間。');
  }

  if (burned) notes.push('攻方燒傷，物理傷害減半。');

  const min = rolls[0];
  const max = rolls[rolls.length - 1];

  return {
    ok: true,
    rolls,
    min,
    max,
    minPercent: (min / defenderHp) * 100,
    maxPercent: (max / defenderHp) * 100,
    defenderHp,
    attackStat,
    defenseStat,
    effectiveness,
    hits: plan.hits,
    ...(plan.hits > 1
      ? { perHit: { min: perHitRolls[0], max: perHitRolls[perHitRolls.length - 1] } }
      : {}),
    attackerResidual: residual.attacker,
    defenderResidual: residual.defender,
    warnings,
    notes,
  };
}

interface FinalInput {
  atkEffects: Effect[];
  defEffects: Effect[];
  move: Move;
  field: FieldState;
  mech: Mechanics;
  effectiveness: number;
  attacker: SideBuild;
  defender: SideBuild;
  notes: string[];
  crit: boolean;
}

function computeFinalMultiplier(input: FinalInput): number {
  const { atkEffects, defEffects, move, field, mech, effectiveness, attacker, defender, notes, crit } = input;
  let mult = 1;

  // 牆
  const screenUp = move.category === 'physical' ? field.reflect : field.lightScreen;
  const isSpread = move.target === 'allAdjacentFoes' || move.target === 'allAdjacent';
  if (screenUp && !crit) {
    const value = field.format === 'double' && isSpread
      ? mech.screens.doublesValue
      : move.category === 'physical' ? mech.screens.reflect : mech.screens.lightScreen;
    mult *= value;
    notes.push(move.category === 'physical' ? '反射壁生效。' : '光牆生效。');
  }

  // 場地
  const terrainMod = mech.terrainMultipliers[field.terrain]?.[move.type];
  if (terrainMod) mult *= terrainMod;

  for (const e of atkEffects) {
    switch (e.type) {
      case 'damageMultiplier':
        mult *= e.value as number;
        break;
      case 'typeMultiplier':
        if (e.moveType === move.type) mult *= e.value as number;
        break;
      case 'pinchTypeMultiplier':
        if (e.moveType === move.type && attacker.hpPercent <= (e.threshold as number)) {
          mult *= e.value as number;
          notes.push('攻方瀕死特性發動。');
        }
        break;
      case 'superEffectiveMultiplier':
        if (effectiveness > 1) mult *= e.value as number;
        break;
      default:
        break;
    }
  }

  for (const e of defEffects) {
    if (e.type !== 'damageTakenMultiplier') continue;
    if (e.requiresFullHp && defender.hpPercent < 1) continue;
    if (e.onlySuperEffective && effectiveness <= 1) continue;
    mult *= e.value as number;
    notes.push('守方特性減輕傷害。');
  }

  return mult;
}

/** 每回合殘傷/回復，供 KO 機率使用。 */
function computeResidual(
  atkEffects: Effect[], defEffects: Effect[], defenderHp: number, field: FieldState
): { attacker: number; defender: number } {
  let defender = 0;
  for (const e of defEffects) {
    if (e.type === 'endOfTurnHeal') defender -= Math.floor(defenderHp * (e.fraction as number));
    if (e.type === 'endOfTurnDamage') {
      if (e.weather && e.weather !== field.weather) continue;
      defender += Math.floor(defenderHp * (e.fraction as number));
    }
  }
  let attacker = 0;
  for (const e of atkEffects) {
    if (e.type === 'endOfTurnDamage') {
      if (e.weather && e.weather !== field.weather) continue;
      attacker += e.fraction as number;
    }
  }
  return { attacker, defender };
}

/** 給 UI 用的相剋文字。 */
export function effectivenessLabel(value: number): string {
  if (value === 0) return '無效';
  if (value >= 4) return '效果絕佳（4倍）';
  if (value >= 2) return '效果絕佳（2倍）';
  if (value <= 0.25) return '效果不好（1/4）';
  if (value <= 0.5) return '效果不好（1/2）';
  return '一般';
}
