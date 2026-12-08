/**
 * 招式效果補丁：招式 id → effects（效果原語）。
 *
 * 為什麼獨立一個檔案：威力、命中、屬性、打擊範圍這些「事實」已經由
 * scripts/fetch-pokedex.mjs 從 PokéAPI 抓好了，這裡只補上游給不了的「判斷」
 * ——這招的特殊機制要用哪幾個原語組出來。
 *
 * build-data.mjs 會把這張表蓋在上游資料上面，只覆寫 effects，其餘照上游。
 * 所以這裡不用、也不該重複寫 power / type / category。
 *
 * effects 裡的 type 必須是 src/engine/effects.ts 的 IMPLEMENTED_EFFECTS 註冊過的；
 * condition 必須是 POWER_CONDITIONS 列出的。寫錯字不會讓 App 壞掉，
 * 但會被當成「條件不成立」靜靜略過，所以 build-data 會在產生時檢查並報錯。
 *
 * label 是給 UI 顯示用的理由，例如「守方有道具」。
 */

/** 異常狀態中會讓硬撐加倍的那幾種（睡眠與冰凍不能行動，不列入）。 */
const FACADE_STATUSES = ['burn', 'poison', 'toxic', 'paralysis'];

export const moveEffects = {
  // ── 1. 條件加成招 ──────────────────────────────────────────────

  // 拍落：守方持有可打落的道具時 ×1.5。
  // 超級石、面具、朽劑朽盾打不落，也就不吃這個加成；
  // 那些道具在 item-effects.mjs 裡標了 unknockable，引擎會讀。
  knockoff: [
    { type: 'powerMultiplierIf', condition: 'targetHasItem', value: 1.5, label: '守方有道具' },
    { type: 'contact' },
    { type: 'removesItem', cosmetic: true },
  ],

  // 硬撐：自己處於燒傷／中毒／劇毒／麻痺時 ×2（而且燒傷的物理減半對它無效，
  // 但那是另一條規則，由 ignoreBurnDrop 在攻方側處理，這裡不碰）。
  // 硬撐從第六世代起還會無視燒傷的物理減半，所以要連 ignoreBurnDrop 一起掛，
  // 否則燒傷時會變成「威力 ×2 再砍一半」，等於沒加成。
  facade: [
    {
      type: 'powerMultiplierIf', condition: 'attackerStatus',
      statuses: FACADE_STATUSES, value: 2, label: '攻方處於異常狀態',
    },
    { type: 'ignoreBurnDrop' },
    { type: 'contact' },
  ],

  // 雜技：自己沒有攜帶道具時 ×2。
  acrobatics: [
    { type: 'powerMultiplierIf', condition: 'attackerNoItem', value: 2, label: '攻方沒有道具' },
    { type: 'contact' },
  ],

  // 禍不單行：守方有任何異常狀態時 ×2。
  hex: [
    { type: 'powerMultiplierIf', condition: 'targetStatus', value: 2, label: '守方處於異常狀態' },
  ],

  // 報復、雪崩：本回合已經被對手打到時 ×2（兩招都是後手發動）。
  revenge: [
    { type: 'powerMultiplierIf', condition: 'attackerWasHit', value: 2, label: '攻方本回合已被攻擊' },
    { type: 'contact' },
  ],
  avalanche: [
    { type: 'powerMultiplierIf', condition: 'attackerWasHit', value: 2, label: '攻方本回合已被攻擊' },
    { type: 'contact' },
  ],

  // ── 2. 特殊計算公式招 ───────────────────────────────────────────

  // 撲擊：用自己的防禦當攻擊力。
  bodypress: [{ type: 'useDefenseAsAttack' }, { type: 'contact' }],

  // 欺詐：用「對手的」攻擊力算（含對手的能力階級）。
  foulplay: [{ type: 'useTargetAttack' }, { type: 'contact' }],

  // 精神衝擊、神秘之劍：特殊招，但打的是物理防禦。
  psyshock: [{ type: 'targetPhysicalDefense' }],
  psystrike: [{ type: 'targetPhysicalDefense' }],
  secretsword: [{ type: 'targetPhysicalDefense' }],

  // 暗冥強擊：必定要害。
  wickedblow: [{ type: 'alwaysCrit' }, { type: 'contact' }],
  // 水流連打：必定要害，而且固定連續 3 下。
  surgingstrikes: [
    { type: 'alwaysCrit' },
    { type: 'multiHit', hits: 3 },
    { type: 'contact' },
  ],

  // ── 3. 固定傷害 / 體重 / 血量 ───────────────────────────────────

  // 地球上投、黑夜魔影：傷害等於使用者的等級，不吃相剋倍率也不吃隨機數
  // （屬性免疫仍然有效：地球上投打不到幽靈、黑夜魔影打不到一般）。
  seismictoss: [{ type: 'fixedDamageLevel' }, { type: 'contact' }],
  nightshade: [{ type: 'fixedDamageLevel' }],

  // 憤怒門牙、自然之怒：傷害等於守方「現有」HP 的一半。
  superfang: [{ type: 'fixedDamageTargetHp', fraction: 0.5 }, { type: 'contact' }],
  naturesmadness: [{ type: 'fixedDamageTargetHp', fraction: 0.5 }],
  ruination: [{ type: 'fixedDamageTargetHp', fraction: 0.5 }],

  // 打草結、踢倒：威力只看守方體重。
  grassknot: [{ type: 'powerByTargetWeight' }],
  lowkick: [{ type: 'powerByTargetWeight' }, { type: 'contact' }],

  // 重磅衝撞、高溫重壓：威力看「攻方體重 ÷ 守方體重」。
  heavyslam: [{ type: 'powerByWeightRatio' }, { type: 'contact' }],
  heatcrash: [{ type: 'powerByWeightRatio' }, { type: 'contact' }],

  // 噴水、噴火、水炮：威力 = 150 × 攻方剩餘 HP 比例。
  waterspout: [{ type: 'powerByAttackerHp', max: 150 }],
  eruption: [{ type: 'powerByAttackerHp', max: 150 }],
  dragonenergy: [{ type: 'powerByAttackerHp', max: 150 }],

  // ── 4. 連續攻擊招 ──────────────────────────────────────────────

  // 2～5 下。預設算 3 下；帶機靈骰子時下限拉到 4。
  bulletseed: [{ type: 'multiHit', min: 2, max: 5 }],
  rockblast: [{ type: 'multiHit', min: 2, max: 5 }],
  iciclespear: [{ type: 'multiHit', min: 2, max: 5 }],
  pinmissile: [{ type: 'multiHit', min: 2, max: 5 }],
  tailslap: [{ type: 'multiHit', min: 2, max: 5 }, { type: 'contact' }],
  furyswipes: [{ type: 'multiHit', min: 2, max: 5 }, { type: 'contact' }],
  doubleslap: [{ type: 'multiHit', min: 2, max: 5 }, { type: 'contact' }],
  cometpunch: [{ type: 'multiHit', min: 2, max: 5 }, { type: 'contact' }],
  armthrust: [{ type: 'multiHit', min: 2, max: 5 }, { type: 'contact' }],
  bonerush: [{ type: 'multiHit', min: 2, max: 5 }],
  spikecannon: [{ type: 'multiHit', min: 2, max: 5 }],
  barrage: [{ type: 'multiHit', min: 2, max: 5 }],
  scaleshot: [{ type: 'multiHit', min: 2, max: 5 }],

  // 固定 2 下。
  dualwingbeat: [{ type: 'multiHit', hits: 2 }, { type: 'contact' }],
  doublekick: [{ type: 'multiHit', hits: 2 }, { type: 'contact' }],
  doublehit: [{ type: 'multiHit', hits: 2 }, { type: 'contact' }],
  dualchop: [{ type: 'multiHit', hits: 2 }, { type: 'contact' }],
  twineedle: [{ type: 'multiHit', hits: 2 }],
  bonemerang: [{ type: 'multiHit', hits: 2 }],
  doubleironbash: [{ type: 'multiHit', hits: 2 }, { type: 'contact' }],

  // 固定 3 下，每下同威力。
  tripledive: [{ type: 'multiHit', hits: 3 }, { type: 'contact' }],

  // 固定 3 下，每下威力遞增。上游給的 power 只是第一下，
  // 所以要用 powerPerHit 明寫三下各自的威力。
  tripleaxel: [{ type: 'multiHit', powerPerHit: [20, 40, 60] }, { type: 'contact' }],
  triplekick: [{ type: 'multiHit', powerPerHit: [10, 20, 30] }, { type: 'contact' }],

  // ── 5. 天氣與場地 ──────────────────────────────────────────────

  // 青草場地讓地面招對「接地的」目標只剩一半。只有這三招吃這條規則。
  earthquake: [{ type: 'weakenedByTerrain', terrain: 'grassy', value: 0.5 }],
  bulldoze: [{ type: 'weakenedByTerrain', terrain: 'grassy', value: 0.5 }],
  magnitude: [{ type: 'weakenedByTerrain', terrain: 'grassy', value: 0.5 }],

  // 日光束／日光刃：大晴天不用蓄力，但在雨、沙、雪裡威力減半。
  solarbeam: [{ type: 'powerMultiplierInWeather', weathers: ['rain', 'sand', 'snow'], value: 0.5 }],
  solarblade: [
    { type: 'powerMultiplierInWeather', weathers: ['rain', 'sand', 'snow'], value: 0.5 },
    { type: 'contact' },
  ],

  // 水蒸氣：水招在大晴天本來要砍半，它反而 ×1.5。
  hydrosteam: [{ type: 'overridesWeatherMultiplier', weather: 'sun', value: 1.5 }],

  // 場地加成招。廣域戰力與精神劍只看攻方接不接地；
  // 電力上升還要求目標也接地（打空中的目標沒有加成）。
  expandingforce: [{ type: 'powerMultiplierInTerrain', terrain: 'psychic', value: 1.5 }],
  psyblade: [
    { type: 'powerMultiplierInTerrain', terrain: 'electric', value: 1.5 },
    { type: 'contact' },
  ],
  risingvoltage: [
    { type: 'powerMultiplierInTerrain', terrain: 'electric', value: 2, requiresTargetGrounded: true },
  ],
  mistyexplosion: [{ type: 'powerMultiplierInTerrain', terrain: 'misty', value: 1.5 }],
};
