/**
 * 效果原語註冊表。
 *
 * 這是整個「資料驅動」設計的核心：引擎只認得這裡列出的 type，
 * 完全不認得「講究圍巾」「生命寶珠」這些名字。
 *
 * 新道具 / 新招式上線時：
 *   - 能用現有原語描述 → 純資料更新，不改程式、不發版
 *   - 需要全新原語     → 在這裡加一個 type，才需要發版（少數情況）
 *
 * 遇到沒註冊過的 type 不會壞掉也不會算錯：照常算基礎傷害，
 * 把它收進 warnings，UI 掛黃色警示告訴使用者「這裡可能不準」。
 */

import type { Effect } from '../data/types';

/** 已實作、會影響傷害數字的效果原語。 */
export const IMPLEMENTED_EFFECTS = new Set<string>([
  // 數值類
  'statMultiplier',          // { stat, value }           固定倍率（講究系、突擊背心、進化奇石）
  'weatherStatMultiplier',   // { weather, stat, value }  天氣下的能力倍率（太陽之力、緋紅脈動）
  'terrainStatMultiplier',   // { terrain, stat, value }  場地下的能力倍率（強子引擎）
  'statusStatMultiplier',    // { stat, value }           異常狀態下的能力倍率（毅力）
  'paradoxBoost',            // { trigger, normal, speed} 古代活性 / 夸克充能
  'triggersParadoxBoost',    // 驅勁能量

  // 傷害倍率類
  'damageMultiplier',        // { value }                 攻方最終倍率（生命寶珠）
  'typeMultiplier',          // { moveType, value }       特定屬性加成（木炭、電晶體）
  'pinchTypeMultiplier',     // { moveType, value, threshold } 瀕死加成（猛火等）
  'superEffectiveMultiplier',// { value }                 效果絕佳時加成（達人帶）
  'damageTakenMultiplier',   // { value, requiresFullHp?, onlySuperEffective? } 守方減傷
  'typeImmunity',            // { moveType }              屬性免疫（引火）

  // 招式機制類
  'useDefenseAsAttack',      // 泰山壓頂
  'targetPhysicalDefense',   // 精神衝擊
  'powerBoostIfTargetItem',  // { multiplier }            拍落
  'critStage',               // { stages }                焦點鏡
  'recoil',                  // { fraction }              反作用力（以傷害計）
  'recoilOfMaxHp',           // { fraction }              依最大HP的反作用力（生命寶珠）
  'contact',                 // 接觸招式標記
  'ignoresProtect',          // { ratio }                 穿盾
  'ignoresFoeBoosts',        // 純樸
  'ignoreBurnDrop',          // 毅力無視燒傷
  'surviveWith1Hp',          // { requiresFullHp }        氣勢披帶
  'contactRecoilToAttacker', // { fraction }              堅硬頭盔

  // 殘傷 / 回復（影響 KO 機率計算）
  'endOfTurnHeal',           // { fraction }              剩飯
  'endOfTurnDamage',         // { fraction, weather? }    太陽之力
  'pinchHeal',               // { fraction, threshold }   文柚果

  // 場地設定（UI 會據此自動帶入天氣/場地）
  'setsWeather',             // { weather }
  'setsTerrain',             // { terrain }
]);

export interface EffectWarning {
  /** 未支援的效果 type */
  type: string;
  /** 來源描述，例如「道具：某某」 */
  source: string;
}

/**
 * 挑出影響傷害但引擎看不懂的效果。
 * cosmetic: true 的效果（鎖招、畏縮、換人…）不影響傷害，直接略過。
 */
export function findUnsupported(effects: Effect[] | undefined, source: string): EffectWarning[] {
  if (!effects) return [];
  return effects
    .filter((e) => !e.cosmetic && !IMPLEMENTED_EFFECTS.has(e.type))
    .map((e) => ({ type: e.type, source }));
}

/** 從一串效果裡找出第一個指定 type 的效果。 */
export function findEffect<T extends Effect = Effect>(
  effects: Effect[] | undefined,
  type: string
): T | undefined {
  return effects?.find((e) => e.type === type) as T | undefined;
}

export function hasEffect(effects: Effect[] | undefined, type: string): boolean {
  return !!effects?.some((e) => e.type === type);
}
