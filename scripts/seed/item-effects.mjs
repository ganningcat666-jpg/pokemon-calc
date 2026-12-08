/**
 * 道具補充表：id → 效果與旗標。
 *
 * 和 move-effects.mjs 同一個分工：**名字是事實，效果是判斷**。
 * 名字由 scripts/fetch-pokedex.mjs 從 PokéAPI 抓（2222 個道具的官方繁中名），
 * 這裡只列「我們真的知道它在傷害計算裡做什麼」的那些。
 *
 * 沒有列在這裡（也不在 items.mjs 裡）的道具不會進快照 ——
 * 自動收錄一堆沒有效果的道具，只會讓使用者選了卻沒作用，比沒有更糟。
 *
 * build-data.mjs 會：
 *   1. 把 items.mjs 的人工名單和這裡合併（同一個 id 以這裡的旗標補強）
 *   2. 用上游的官方譯名覆蓋 name（所以這裡不寫名字）
 */

/** 屬性強化道具：對應屬性的招式威力 ×1.2（第六世代起都是 1.2）。 */
const TYPE_ITEMS = {
  silkscarf: ['normal', ['絲綢']],
  charcoal: ['fire', []],
  mysticwater: ['water', ['水滴']],
  magnet: ['electric', []],
  miracleseed: ['grass', ['種子']],
  nevermeltice: ['ice', []],
  blackbelt: ['fighting', []],
  poisonbarb: ['poison', ['毒針']],
  softsand: ['ground', ['沙子']],
  sharpbeak: ['flying', ['鳥嘴']],
  twistedspoon: ['psychic', ['湯匙']],
  silverpowder: ['bug', ['銀粉']],
  hardstone: ['rock', ['硬石']],
  spelltag: ['ghost', ['符']],
  dragonfang: ['dragon', ['龍牙']],
  blackglasses: ['dark', ['黑眼鏡']],
  metalcoat: ['steel', []],
  fairyfeather: ['fairy', ['妖精羽']],
};

/**
 * 半減果：被該屬性的「效果絕佳」招打到時傷害減半，吃掉後消失。
 * 例外是燈漿果（一般屬性），它不看效果絕佳 —— 一般屬性打誰都不會是
 * 效果絕佳，加了這個條件就等於永遠不發動。
 */
const RESIST_BERRIES = {
  occaberry: 'fire',
  passhoberry: 'water',
  wacanberry: 'electric',
  rindoberry: 'grass',
  yacheberry: 'ice',
  chopleberry: 'fighting',
  kebiaberry: 'poison',
  shucaberry: 'ground',
  cobaberry: 'flying',
  payapaberry: 'psychic',
  tangaberry: 'bug',
  chartiberry: 'rock',
  kasibberry: 'ghost',
  habanberry: 'dragon',
  colburberry: 'dark',
  babiriberry: 'steel',
  roseliberry: 'fairy',
};

/** 給半減果的屬性別名，例如「火半減」。 */
const TYPE_ZH = {
  normal: '一般', fire: '火', water: '水', electric: '電', grass: '草', ice: '冰',
  fighting: '格鬥', poison: '毒', ground: '地面', flying: '飛行', psychic: '超能',
  bug: '蟲', rock: '岩石', ghost: '幽靈', dragon: '龍', dark: '惡', steel: '鋼', fairy: '妖精',
};

/**
 * 打不落的道具：拍落的 ×1.5 加成只在「道具真的會被打落」時生效，所以這些不算。
 *
 * 上游的 mega-stones 分類是空的（PokéAPI 的資料缺口），沒辦法照分類自動抓，
 * 所以超級石只列對戰上常見的那幾顆；要補就往這張表加。
 */
const MEGA_STONES = [
  'venusaurite', 'charizarditex', 'charizarditey', 'blastoisinite',
  'gengarite', 'kangaskhanite', 'lucarionite', 'metagrossite',
  'salamencite', 'tyranitarite', 'garchompite', 'mawilite',
  'gyaradosite', 'aggronite', 'scizorite', 'alakazite',
];

export const itemExtras = {
  // ── 屬性強化 ×1.2 ─────────────────────────────────────────────
  ...Object.fromEntries(
    Object.entries(TYPE_ITEMS).map(([id, [moveType, aliases]]) => [
      id,
      {
        effects: [{ type: 'typeMultiplier', moveType, value: 1.2 }],
        aliases,
        platforms: ['sv', 'champions'],
      },
    ])
  ),

  // ── 半減果 ────────────────────────────────────────────────────
  ...Object.fromEntries(
    Object.entries(RESIST_BERRIES).map(([id, moveType]) => [
      id,
      {
        effects: [
          {
            type: 'typeDamageTakenMultiplier',
            moveTypes: [moveType],
            value: 0.5,
            onlySuperEffective: true,
            label: `${TYPE_ZH[moveType]}半減果`,
          },
          { type: 'consumedOnUse', cosmetic: true },
        ],
        aliases: [`${TYPE_ZH[moveType]}半減`, '半減果'],
        platforms: ['sv', 'champions'],
      },
    ])
  ),
  chilanberry: {
    effects: [
      { type: 'typeDamageTakenMultiplier', moveTypes: ['normal'], value: 0.5, label: '一般半減果' },
      { type: 'consumedOnUse', cosmetic: true },
    ],
    aliases: ['一般半減', '半減果'],
    platforms: ['sv', 'champions'],
  },

  // ── 天氣與場地 ────────────────────────────────────────────────
  // 氣球：地面招打不到，而且不接地，所以場地對它也沒用。
  airballoon: {
    effects: [{ type: 'typeImmunity', moveType: 'ground' }, { type: 'ungrounded' }],
    aliases: ['氣球'],
    platforms: ['sv', 'champions'],
  },

  // ── 連續技連動 ────────────────────────────────────────────────
  loadeddice: {
    effects: [{ type: 'multiHitMinimum', value: 4 }],
    aliases: ['骰子', 'dice'],
    platforms: ['sv'],
  },

  // ── 打不落的道具 ──────────────────────────────────────────────
  // 面具會把厄鬼椪的招式威力 ×1.2，但只對厄鬼椪有效（給別隻拿是非法的），
  // 所以用 requiresHolder 限制住，免得算出一個不可能出現的數字。
  wellspringmask: {
    effects: [{ type: 'damageMultiplier', value: 1.2 }],
    requiresHolder: ['ogerpon', 'ogerponwellspringmask'],
    unknockable: true, aliases: ['水井面具'], platforms: ['sv'],
  },
  hearthflamemask: {
    effects: [{ type: 'damageMultiplier', value: 1.2 }],
    requiresHolder: ['ogerpon', 'ogerponhearthflamemask'],
    unknockable: true, aliases: ['火灶面具'], platforms: ['sv'],
  },
  cornerstonemask: {
    effects: [{ type: 'damageMultiplier', value: 1.2 }],
    requiresHolder: ['ogerpon', 'ogerponcornerstonemask'],
    unknockable: true, aliases: ['礎石面具'], platforms: ['sv'],
  },
  // 朽劍朽盾只負責變成王之姿，本身沒有傷害倍率；列在這裡純粹是為了拍落判斷。
  rustedsword: {
    effects: [], requiresHolder: ['zacian', 'zaciancrowned'],
    unknockable: true, aliases: ['朽劍'], platforms: ['sv'],
  },
  rustedshield: {
    effects: [], requiresHolder: ['zamazenta', 'zamazentacrowned'],
    unknockable: true, aliases: ['朽盾'], platforms: ['sv'],
  },

  ...Object.fromEntries(
    MEGA_STONES.map((id) => [
      id,
      { effects: [], unknockable: true, aliases: ['超級石'], platforms: ['champions'] },
    ])
  ),
};
