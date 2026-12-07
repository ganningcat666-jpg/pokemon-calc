/**
 * 上游沒有的招式旗標。
 *
 * PokéAPI 的 move_flags 只有 21 種，沒有第九世代新增的「切割」（slicing）。
 * 鋒銳要靠它判斷，所以這份名單只能手寫 —— 但它仍然是「事實」而不是判斷，
 * 所以單獨放在這裡，一旦上游補上就可以整個刪掉。
 *
 * build-data.mjs 會把這裡的旗標併進每一招的 flags。
 */

/** 切割招（第九世代，含藍之圓盤／碧之假面新增的）。 */
const SLICING = [
  'aircutter', 'airslash', 'aquacutter', 'behemothblade', 'bitterblade',
  'ceaselessedge', 'crosspoison', 'cut', 'furycutter', 'kowtowcleave',
  'leafblade', 'mightycleave', 'nightslash', 'psyblade', 'psychocut',
  'razorleaf', 'razorshell', 'sacredsword', 'secretsword', 'slash',
  'solarblade', 'stoneaxe', 'tachyoncutter', 'xscissor',
];

/**
 * 必定發動、但仍然算「附加效果」的招：強行會加成它們。
 *
 * 上游只給 effect_chance，分不出「100% 的附加效果」和「必定發動的自身能力下降」
 * （近身戰、過熱那一類強行不加成）。抓取腳本因此把 100 一律排除，
 * 真的吃強行的那幾招在這裡補回來。這份名單不求完整，只收對戰上會遇到的。
 */
export const sheerForceExtra = ['fakeout', 'tropkick'];

/** 招式 id → 要補上的旗標。 */
export const manualMoveFlags = Object.fromEntries(
  SLICING.map((id) => [id, ['slicing']])
);
