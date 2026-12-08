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
  'typeDamageTakenMultiplier',// { moveTypes, value, onlySuperEffective? } 半減果
  'moveFlagDamageTakenMultiplier',// { flag, value }      龐克搖滾挨聲音招減半
  'typeImmunity',            // { moveType }              屬性免疫（引火）

  // 影響「對方」能力值的效果（掋在持有者身上，作用在對面）
  'foeStatMultiplier',       // { stat, value, unignorable? }  四災（災禍之劍、之玉、之鼎、之簡）
  'foeTypeAttackMultiplier', // { moveTypes, value }      厚脂肪、耐熱
  'onEntryFoeStatDrop',      // { stat, stages }          威嚇

  // 特性對招式的加成（都算在「基礎威力」那一段）
  'moveFlagMultiplier',      // { flag, value }           硬爪、鐵拳、龐克搖滾、超級發射器、銳銳、強顎
  'lowPowerMultiplier',      // { maxPower, value }       技術高手
  'secondaryEffectMultiplier',// { value }                強行
  'adaptability',            // 適應力（本系加成拉高）
  'moldBreaker',             // 破格：無視守方特性

  // 招式機制類
  'useDefenseAsAttack',      // 撲擊：用自身防禦當攻擊
  'useTargetAttack',         // 欺詐：用目標的攻擊
  'targetPhysicalDefense',   // 精神衝擊、神秘之劍：特殊招打物防
  'alwaysCrit',              // 暗冥強擊、水流連打：必定要害
  'powerBoostIfTargetItem',  // { multiplier }            拍落（舊寫法，由 powerMultiplierIf 取代）

  // 條件威力：{ condition, value }，condition 見 POWER_CONDITIONS
  'powerMultiplierIf',       // 硬撐、雜技、禍不單行、報復、雪崩、拍落

  // 威力由局勢決定
  'powerByTargetWeight',     // { steps }                 打草結、踢倒
  'powerByWeightRatio',      // { steps }                 重磅衝撞、高溫重壓
  'powerByAttackerHp',       // { max }                   噴水、噴火

  // 不走傷害公式的固定傷害
  'fixedDamageLevel',        // { multiplier? }           地球上投、黑夜魔影
  'fixedDamageTargetHp',     // { fraction }              憤怒門牙、自然之怒

  // 連續攻擊
  'multiHit',                // { min,max } / { hits } / { powerPerHit }
  'multiHitMinimum',         // { value }                 機靈骰子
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

  // 天氣與場地
  'ungrounded',              // 漂浮、氣球：不接地，場地對它無效
  'ignoresWeather',          // 雲之障壁、氣象：場上天氣當成沒有
  'weatherResidualImmune',   // 沙隱、砂之力、雪隱…：不吃天氣殘傷
  'weakenedByTerrain',       // { terrain, value }        地震在青草場地只有一半
  'powerMultiplierInTerrain',// { terrain, value, requiresTargetGrounded? } 廣域戰力、電力上升、精神劍
  'powerMultiplierInWeather',// { weathers, value }       日光束在雨／沙／雪只剩一半
  'overridesWeatherMultiplier'// { weather, value }       水蒸氣：大晴天不減反增
]);

/**
 * powerMultiplierIf 的 condition 可用值。
 * 寫資料時用錯字會被 UI 當成「條件不成立」靜靜略過，所以這裡列清楚。
 */
export const POWER_CONDITIONS = new Set<string>([
  'attackerStatus',   // 攻方處於異常狀態（可用 statuses 指定哪幾種）—— 硬撐
  'targetStatus',     // 守方處於異常狀態 —— 禍不單行
  'attackerNoItem',   // 攻方沒有道具 —— 雜技
  'targetHasItem',    // 守方有道具 —— 拍落
  'attackerWasHit',   // 攻方本回合已被攻擊 —— 報復、雪崩
]);

/** moveFlagMultiplier 看得懂的旗標。上游沒有 slicing，由人工表補。 */
export const MOVE_FLAGS = new Set<string>([
  'contact', 'punch', 'sound', 'pulse', 'bite', 'ballistics', 'slicing',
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
