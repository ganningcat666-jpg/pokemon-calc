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
  Effect, Mechanics, Move, Species, StatKey, Status, Terrain, TeraType, TypeKey, Weather,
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
  teraType: TeraType | null;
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

/**
 * 第九世代的倍率鏈。遊戲內部所有倍率都是 4096 分之幾的整數，
 * 一串倍率是「先在 4096 精度下乘完，最後才取一次整」，
 * 不是逐項四捨五入 —— 兩種算法在多個倍率疊加時會差 1 點傷害。
 */
const MOD_SCALE = 4096;
const toMod = (value: number): number => Math.round(value * MOD_SCALE);

function chainMods(mods: number[]): number {
  let m = MOD_SCALE;
  for (const mod of mods) {
    if (mod !== MOD_SCALE) m = Math.floor((m * mod + MOD_SCALE / 2) / MOD_SCALE);
  }
  return m;
}

const applyMod = (value: number, mod: number): number => pokeRound((value * mod) / MOD_SCALE);

/** 場地的中文說法，用在計算說明裡。 */
const TERRAIN_LABEL: Record<string, string> = {
  electric: '電氣場地', grassy: '青草場地', psychic: '精神場地', misty: '薄霧場地',
};

/** 招式旗標的中文說法，用在計算說明裡。 */
const FLAG_LABEL: Record<string, string> = {
  contact: '接觸', punch: '拳', sound: '聲音', pulse: '波動',
  bite: '啃咬', slicing: '切割', ballistics: '彈丸',
};

/**
 * 招式有沒有這個旗標。
 * 上游抓到的 move.flags 是主要來源；Champions 的人工招式表沒有 flags，
 * 但接觸招會寫 { type: 'contact' }，所以接觸也認那個，硬爪在兩邊都能用。
 */
function moveHasFlag(move: Move, flag: string): boolean {
  if (move.flags?.includes(flag)) return true;
  if (flag === 'contact') return hasEffect(move.effects, 'contact');
  return false;
}

const clampStage = (n: number): number => Math.max(-6, Math.min(6, n));

/**
 * 接地判斷。場地只對接地的寶可夢生效。
 * 飛行屬性不接地；漂浮、氣球用 ungrounded 原語表示。
 * 用的是「太晶之後的屬性」—— 太晶成飛行會變成不接地，從飛行太晶成別的會變成接地。
 */
function isGrounded(types: TypeKey[], effects: Effect[]): boolean {
  if (types.includes('flying')) return false;
  return !hasEffect(effects, 'ungrounded');
}

function emptyResult(reason: string, warnings: EffectWarning[] = []): DamageResult {
  return {
    ok: false, reason, rolls: [], min: 0, max: 0, minPercent: 0, maxPercent: 0,
    defenderHp: 0, attackStat: 0, defenseStat: 0, effectiveness: 1, hits: 1,
    attackerResidual: 0, defenderResidual: 0, warnings, notes: [],
  };
}

/**
 * 太晶化後的「防禦」屬性。
 * 星晶是例外：它只影響攻擊面，防禦屬性維持原本的，所以這裡原樣回傳。
 */
export function effectiveTypes(species: Species, side: SideBuild, mech: Mechanics): TypeKey[] {
  if (!mech.tera.enabled || !side.teraActive || !side.teraType) return species.types;
  if (side.teraType === 'stellar') return species.types;
  return [side.teraType];
}

/**
 * 本系加成倍率。第九世代一共五種情況：
 *
 *   太晶屬性 = 原本就有的屬性，招式也是它   → 2.0（適應力 2.25）
 *   太晶成新屬性，用的是太晶屬性的招         → 1.5（適應力 2.0）
 *   招式是原本的屬性（沒太晶、或太晶成別的） → 1.5（適應力 2.0）
 *   星晶：原本就有的屬性                     → 2.0（適應力 2.25）
 *   星晶：其餘屬性                           → 1.2（適應力不影響）
 */
function stabMultiplier(
  species: Species, side: SideBuild, moveType: TypeKey, mech: Mechanics, adaptability: boolean
): number {
  const original = species.types.includes(moveType);
  const teraOn = mech.tera.enabled && side.teraActive && !!side.teraType;

  if (teraOn && side.teraType === 'stellar') {
    if (!original) return mech.tera.stellarOtherTypes;
    return adaptability ? mech.tera.stellarAdaptabilityOriginalType : mech.tera.stellarOriginalType;
  }

  const tera = teraOn && side.teraType === moveType;
  if (tera && original) {
    return adaptability ? mech.tera.adaptabilityStabWithOriginalType : mech.tera.stabWithOriginalType;
  }
  if (tera) return adaptability ? mech.adaptabilityStab : mech.tera.stabNewType;
  if (original) return adaptability ? mech.adaptabilityStab : mech.stab;
  return 1;
}

interface SideEffects {
  /** 道具 + 特性的全部效果 */
  effects: Effect[];
  itemEffects: Effect[];
  abilityEffects: Effect[];
  warnings: EffectWarning[];
  /** 道具存在但持有者不對（面具給了不是厄鬼椪的人） */
  blockedItem?: string;
}

/** 收集一方所有生效的效果（道具 + 特性）。 */
function sideEffects(dex: Dex, side: SideBuild): SideEffects {
  const warnings: EffectWarning[] = [];
  const itemEffects: Effect[] = [];
  const abilityEffects: Effect[] = [];
  let blockedItem: string | undefined;

  const item = side.itemId ? dex.items.get(side.itemId) : undefined;
  if (item) {
    // 面具、朽劍這類道具只對特定寶可夢有效，給別人拿等於沒拿。
    if (item.requiresHolder && !item.requiresHolder.includes(side.speciesId)) {
      blockedItem = item.name.zhHant;
    } else {
      itemEffects.push(...item.effects);
      warnings.push(...findUnsupported(item.effects, `道具：${item.name.zhHant}`));
    }
  }

  const ability = side.abilityId ? dex.abilities.get(side.abilityId) : undefined;
  if (ability) {
    abilityEffects.push(...ability.effects);
    warnings.push(...findUnsupported(ability.effects, `特性：${ability.name.zhHant}`));
  }

  return {
    effects: [...itemEffects, ...abilityEffects],
    itemEffects, abilityEffects, warnings, blockedItem,
  };
}

/**
 * 掛在對面身上、但作用在這一側能力值的效果，換算成普通的 statMultiplier。
 *
 *   foeStatMultiplier       四災：降低場上其他寶可夢的某項能力 ×0.75
 *   foeTypeAttackMultiplier 厚脂肪、耐熱：把打過來的火／冰招的攻擊砍半
 */
function foeStatMods(foeEffects: Effect[], stat: StatKey, moveType: TypeKey): Effect[] {
  const out: Effect[] = [];
  for (const e of foeEffects) {
    if (e.type === 'foeStatMultiplier' && e.stat === stat) {
      out.push({ type: 'statMultiplier', stat, value: e.value });
    }
    if (
      e.type === 'foeTypeAttackMultiplier' &&
      (stat === 'atk' || stat === 'spa') &&
      Array.isArray(e.moveTypes) && (e.moveTypes as TypeKey[]).includes(moveType)
    ) {
      out.push({ type: 'statMultiplier', stat, value: e.value });
    }
  }
  return out;
}

/** 威嚇這類「上場時降對面能力」的效果，換算成能力階級的增減。 */
function foeStageDelta(foeEffects: Effect[], stat: StatKey): number {
  let delta = 0;
  for (const e of foeEffects) {
    if (e.type === 'onEntryFoeStatDrop' && e.stat === stat) delta -= (e.stages as number) ?? 1;
  }
  return delta;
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
  e: Effect, attacker: SideBuild, defender: SideBuild, field: FieldState,
  targetItemKnockable: boolean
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
      // 打不落的道具（超級石、面具、朽劍朽盾）不算，拍落拿不到那 ×1.5
      return !!defender.itemId && targetItemKnockable;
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
  const defSideRaw = sideEffects(dex, defender);
  warnings.push(...atkSide.warnings, ...defSideRaw.warnings);
  if (atkSide.blockedItem) notes.push(`攻方的${atkSide.blockedItem}只對特定寶可夢有效，這裡不計入。`);
  if (defSideRaw.blockedItem) notes.push(`守方的${defSideRaw.blockedItem}只對特定寶可夢有效，這裡不計入。`);

  // 破格：出招時無視守方的特性。四災與幻影防守這類標了 unignorable 的除外
  // —— 它們不是「在這一招生效時才發動」的特性，破格擋不掉。
  // 道具不受影響，所以只篩特性那一半。
  const moldBreaker = hasEffect(atkSide.effects, 'moldBreaker');
  const ignorable = defSideRaw.abilityEffects.filter((e) => !e.cosmetic && !e.unignorable);
  const defSide: SideEffects = moldBreaker
    ? {
        ...defSideRaw,
        effects: [
          ...defSideRaw.itemEffects,
          ...defSideRaw.abilityEffects.filter((e) => e.unignorable),
        ],
      }
    : defSideRaw;
  if (moldBreaker && ignorable.length > 0) notes.push('攻方特性無視守方特性。');

  // 拍落只有在道具真的打得落時才有 ×1.5
  const defItem = defender.itemId ? dex.items.get(defender.itemId) : undefined;
  const targetItemKnockable = !!defItem && !defItem.unknockable;

  const defStats = calcAllStats(
    defSpecies.base, defender.level, defender.ivs, defender.invest,
    dex.natures.get(defender.natureId), mech
  );
  const defenderHp = defStats.hp;

  // --- 天氣與場地的前置判斷 ---
  // 雲之障壁／氣象：場上的天氣當成不存在。兩邊任一隻有就生效。
  const weatherOff =
    hasEffect(atkSide.effects, 'ignoresWeather') || hasEffect(defSideRaw.effects, 'ignoresWeather');
  const efField: FieldState = weatherOff ? { ...field, weather: 'none' } : field;
  if (weatherOff && field.weather !== 'none') notes.push('場上的特性讓天氣效果消失。');

  const atkTypes = effectiveTypes(atkSpecies, attacker, mech);
  const defTypes = effectiveTypes(defSpecies, defender, mech);
  const atkGrounded = isGrounded(atkTypes, atkSide.effects);
  const defGrounded = isGrounded(defTypes, defSideRaw.effects);

  // 殘傷：影響 KO 機率，先算好帶出去
  // 殘傷用未經破格過濾的效果：破格只在出招那一瞬間無視特性，
  // 不會讓對方的再生力或剩飯失效。
  const residual = computeResidual({
    atkEffects: atkSide.effects, defEffects: defSideRaw.effects,
    defenderHp, field: efField, mech, atkTypes, defTypes, atkGrounded, defGrounded,
  });

  if (move.category === 'status') {
    const r = emptyResult('變化招，無直接傷害。', warnings);
    r.defenderHp = defenderHp;
    r.attackerResidual = residual.attacker;
    r.defenderResidual = residual.defender;
    return r;
  }

  // --- 屬性相剋 ---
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

  // 威嚇：對面上場時就降過攻擊，和使用者自己調的階級疊加（上限仍是 ±6）。
  // 用未過濾的效果，因為威嚇是上場時發動的，破格管不到。
  const intimidateDelta = foeStageDelta(defSideRaw.effects, atkKey);
  if (intimidateDelta !== 0) {
    notes.push(`守方特性讓攻方的${atkKey === 'atk' ? '攻擊' : '特攻'}降了 ${-intimidateDelta} 階，已計入。`);
  }

  // 欺詐用的是守方的攻擊實數值與守方的能力階級，但仍算在攻方頭上
  // （燒傷之類「使用者」的減益照樣套用）。
  let attackStat: number;
  if (useTargetAtk) {
    const stage = crit ? Math.max(0, defender.boosts.atk) : defender.boosts.atk;
    attackStat = Math.floor(defStats.atk * stageMultiplier(stage, mech));
    // 欺詐用的是守方自己的攻擊，所以降它的是「攻方」身上的四災
    attackStat = applyStatEffects(
      attackStat, 'atk',
      [...defSide.effects, ...foeStatMods(atkSide.effects, 'atk', move.type)],
      defender, efField, defSpecies
    );
  } else {
    const own = clampStage(attacker.boosts[atkKey] + intimidateDelta);
    const atkStage = crit ? Math.max(0, own) : own;
    attackStat = Math.floor(atkStats[atkKey] * stageMultiplier(atkStage, mech));
    attackStat = applyStatEffects(
      attackStat, atkKey,
      // 四災與厚脂肪掛在守方身上，但降的是攻方的能力值
      [...atkSide.effects, ...foeStatMods(defSide.effects, atkKey, move.type)],
      attacker, efField, atkSpecies
    );
  }

  let defenseStat = Math.floor(defStats[defKey] * stageMultiplier(defStage, mech));
  defenseStat = applyStatEffects(
    defenseStat, defKey,
    // 災禍之劍／之玉掛在攻方身上，降的是守方的防禦
    [...defSide.effects, ...foeStatMods(atkSide.effects, defKey, move.type)],
    defender, efField, defSpecies
  );

  // 沙暴給岩石的特防、雪給冰的防禦。看的是太晶之後的屬性。
  const wDef = mech.weatherDefenseBoosts?.[efField.weather];
  if (wDef && wDef.stat === defKey && defTypes.includes(wDef.speciesType)) {
    defenseStat = Math.floor(defenseStat * wDef.value);
    notes.push(
      `${efField.weather === 'sand' ? '沙暴' : '雪'}讓守方的` +
      `${defKey === 'def' ? '防禦' : '特防'} ×${wDef.value}（${dex.data.typeNames[wDef.speciesType]}屬性）。`
    );
  }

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
    if (!conditionMet(e, attacker, defender, field, targetItemKnockable)) {
      if (e.condition === 'targetHasItem' && defItem?.unknockable) {
        notes.push(`守方的${defItem.name.zhHant}打不落，這招拿不到加成。`);
      }
      continue;
    }
    power = pokeRound(power * (e.value as number));
    notes.push(`${(e.label as string) ?? '條件成立'}，威力 ×${e.value} → ${power}。`);
  }

  // --- 特性／道具對威力的加成 ---
  // 第九世代把技術高手、強行、硬爪、鐵拳這些都算在「基礎威力」那一段，
  // 而且是一串倍率乘完才取整一次，所以這裡用 4096 的倍率鏈。
  const bpMods: number[] = [];

  // 招式本身對場地／天氣的反應
  for (const e of move.effects) {
    if (e.type === 'powerMultiplierInTerrain') {
      if (e.terrain !== field.terrain) continue;
      // 廣域戰力、精神劍看「攻方」接不接地；電力上升還要求目標也接地
      if (mech.terrainGroundedOnly && !atkGrounded) {
        notes.push('攻方沒有接地，場地的威力加成不計入。');
        continue;
      }
      if (e.requiresTargetGrounded && mech.terrainGroundedOnly && !defGrounded) {
        notes.push('守方沒有接地，場地的威力加成不計入。');
        continue;
      }
      bpMods.push(toMod(e.value as number));
      notes.push(`${TERRAIN_LABEL[field.terrain] ?? field.terrain}讓這一招的威力 ×${e.value}。`);
    }
    if (e.type === 'powerMultiplierInWeather') {
      if (!Array.isArray(e.weathers) || !(e.weathers as string[]).includes(efField.weather)) continue;
      bpMods.push(toMod(e.value as number));
      notes.push(`這個天氣讓這一招的威力 ×${e.value}。`);
    }
  }

  for (const e of atkSide.effects) {
    switch (e.type) {
      case 'lowPowerMultiplier': {
        const max = (e.maxPower as number) ?? 60;
        if (power <= max) {
          bpMods.push(toMod(e.value as number));
          notes.push(`威力 ${power} 不超過 ${max}，攻方特性 ×${e.value}。`);
        }
        break;
      }
      case 'secondaryEffectMultiplier':
        if (move.hasSecondary) {
          bpMods.push(toMod(e.value as number));
          notes.push(`攻方特性把附加效果換成威力 ×${e.value}（附加效果不再發動）。`);
        }
        break;
      case 'moveFlagMultiplier':
        if (moveHasFlag(move, e.flag as string)) {
          bpMods.push(toMod(e.value as number));
          notes.push(`${FLAG_LABEL[e.flag as string] ?? e.flag}類招式，攻方特性 ×${e.value}。`);
        }
        break;
      default:
        break;
    }
  }
  if (bpMods.length > 0) {
    power = Math.max(1, applyMod(power, chainMods(bpMods)));
    notes.push(`套用特性／道具加成後威力 ${power}。`);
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
  // 水蒸氣：大晴天本來會把水招砍半，它反而加成，所以整個蓋掉天氣倍率。
  const wOverride = findEffect(move.effects, 'overridesWeatherMultiplier');
  const weatherOverridden = !!wOverride && wOverride.weather === efField.weather;
  const weatherMod = weatherOverridden
    ? (wOverride.value as number)
    : mech.weatherMultipliers[efField.weather]?.[move.type];
  if (weatherOverridden) {
    notes.push(`此招在${efField.weather === 'sun' ? '大晴天' : '這個天氣'}不減反增，傷害 ×${weatherMod}。`);
  }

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
  const adaptability = hasEffect(atkSide.effects, 'adaptability');
  const stab = stabMultiplier(atkSpecies, attacker, move.type, mech, adaptability);
  if (attacker.teraActive && attacker.teraType === 'stellar') {
    notes.push(
      atkSpecies.types.includes(move.type)
        ? `星晶：原本就有的屬性照 ${stab} 倍算，防禦屬性維持原本的。`
        : `星晶：非本系招式也有 ${stab} 倍加成，防禦屬性維持原本的。`
    );
  }

  // 無視燒傷減半的來源有兩種：攻方的特性（毅力），以及招式本身（硬撐）。
  const ignoresBurn =
    hasEffect(atkSide.effects, 'ignoreBurnDrop') || hasEffect(move.effects, 'ignoreBurnDrop');
  const burned =
    attacker.status === 'burn' && move.category === 'physical' && !ignoresBurn;
  if (attacker.status === 'burn' && move.category === 'physical' && ignoresBurn) {
    notes.push('燒傷的物理減半對這一招無效。');
  }

  const finalMultiplier = computeFinalMultiplier({
    atkEffects: atkSide.effects, defEffects: defSide.effects, move, field: efField, mech,
    effectiveness, attacker, defender, notes, crit, atkGrounded, defGrounded, dex,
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
  atkGrounded: boolean;
  defGrounded: boolean;
  dex: Dex;
}

function computeFinalMultiplier(input: FinalInput): number {
  const {
    atkEffects, defEffects, move, field, mech, effectiveness,
    attacker, defender, notes, crit, atkGrounded, defGrounded, dex,
  } = input;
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

  // 場地。只對「接地」的寶可夢生效，而且電氣／青草／精神看攻方、薄霧看守方。
  const terrainMod = mech.terrainMultipliers[field.terrain]?.[move.type];
  if (terrainMod) {
    const whose = mech.terrainSide?.[field.terrain] ?? 'attacker';
    const grounded = whose === 'attacker' ? atkGrounded : defGrounded;
    const terrainName = TERRAIN_LABEL[field.terrain] ?? field.terrain;
    if (!mech.terrainGroundedOnly || grounded) {
      mult *= terrainMod;
      notes.push(`${terrainName}讓這一招的傷害 ×${terrainMod}。`);
    } else {
      notes.push(
        `${whose === 'attacker' ? '攻方' : '守方'}沒有接地（飛行屬性或漂浮），` +
        `${terrainName}的效果不計入。`
      );
    }
  }

  // 青草場地讓地震、重踏、震級對「接地的」目標只剩一半
  for (const e of move.effects) {
    if (e.type !== 'weakenedByTerrain') continue;
    if (e.terrain !== field.terrain) continue;
    if (mech.terrainGroundedOnly && !defGrounded) {
      notes.push('守方沒有接地，場地的減傷不計入。');
      continue;
    }
    mult *= e.value as number;
    notes.push(`${TERRAIN_LABEL[field.terrain] ?? field.terrain}讓這一招的傷害 ×${e.value}。`);
  }
  void dex;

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
    if (e.type === 'damageTakenMultiplier') {
      if (e.requiresFullHp && defender.hpPercent < 1) continue;
      if (e.onlySuperEffective && effectiveness <= 1) continue;
      mult *= e.value as number;
      notes.push(
        e.requiresFullHp
          ? `守方滿血，特性讓傷害 ×${e.value}。`
          : `守方特性讓傷害 ×${e.value}。`
      );
    }
    if (e.type === 'moveFlagDamageTakenMultiplier') {
      if (!moveHasFlag(move, e.flag as string)) continue;
      mult *= e.value as number;
      notes.push(`守方特性讓${FLAG_LABEL[e.flag as string] ?? e.flag}類招式的傷害 ×${e.value}。`);
    }
    if (e.type === 'typeDamageTakenMultiplier') {
      if (!Array.isArray(e.moveTypes) || !(e.moveTypes as TypeKey[]).includes(move.type)) continue;
      if (e.onlySuperEffective && effectiveness <= 1) continue;
      mult *= e.value as number;
      notes.push(`${(e.label as string) ?? '守方'}讓這一招的傷害 ×${e.value}。`);
    }
  }

  return mult;
}

interface ResidualInput {
  atkEffects: Effect[];
  defEffects: Effect[];
  defenderHp: number;
  field: FieldState;
  mech: Mechanics;
  atkTypes: TypeKey[];
  defTypes: TypeKey[];
  atkGrounded: boolean;
  defGrounded: boolean;
}

/**
 * 每回合殘傷／回復，供 KO 機率使用。
 *
 * 守方是「HP 點數」（正值扣血、負值回血），攻方是「最大 HP 的比例」——
 * 因為攻方的最大 HP 不在這次計算裡。
 */
function computeResidual(input: ResidualInput): { attacker: number; defender: number } {
  const { atkEffects, defEffects, defenderHp, field, mech, atkTypes, defTypes } = input;

  /** 這一邊吃不吃天氣殘傷：屬性免疫（岩石／地面／鋼對沙暴）或特性免疫。 */
  const weatherFraction = (types: TypeKey[], effects: Effect[]): number => {
    const w = mech.weatherResidual?.[field.weather];
    if (!w) return 0;
    if (w.immuneTypes.some((t) => types.includes(t))) return 0;
    if (hasEffect(effects, 'weatherResidualImmune')) return 0;
    return w.fraction;
  };

  let defender = 0;
  for (const e of defEffects) {
    if (e.type === 'endOfTurnHeal') defender -= Math.floor(defenderHp * (e.fraction as number));
    if (e.type === 'endOfTurnDamage') {
      if (e.weather && e.weather !== field.weather) continue;
      defender += Math.floor(defenderHp * (e.fraction as number));
    }
  }
  defender += Math.floor(defenderHp * weatherFraction(defTypes, defEffects));
  // 青草場地每回合回復接地的寶可夢
  const grassy = mech.terrainResidual?.[field.terrain];
  if (grassy && (!mech.terrainGroundedOnly || input.defGrounded)) {
    defender -= Math.floor(defenderHp * grassy.heal);
  }

  let attacker = 0;
  for (const e of atkEffects) {
    if (e.type === 'endOfTurnDamage') {
      if (e.weather && e.weather !== field.weather) continue;
      attacker += e.fraction as number;
    }
  }
  attacker += weatherFraction(atkTypes, atkEffects);
  if (grassy && (!mech.terrainGroundedOnly || input.atkGrounded)) attacker -= grassy.heal;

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
