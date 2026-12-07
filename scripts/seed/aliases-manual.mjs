/**
 * 人工別名知識庫。
 *
 * 官方的台灣／中國大陸／香港譯名（含舊譯）由 scripts/fetch-aliases.mjs
 * 從 52Poké Wiki 的 {{名字/entry}} 結構化區塊自動抓取，**不需要寫在這裡**。
 *
 * 這份檔案只放自動抓取拿不到的東西：
 *   - 民間譯名、盜版卡帶譯名
 *   - 對戰圈的通稱與黑話（「看門狗」「電摩托」「香菇」）
 *   - 52Poké 連不上時的備援（所以刻意保留幾筆官方舊譯做為最低保障）
 *
 * 鍵名是 PokéAPI 的 species identifier 去掉連字號（mr-mime → mrmime）。
 * 寧缺勿濫：沒把握的譯名不要加，錯誤的別名會讓搜尋結果變髒。
 */

export const manualAliases = {
  // --- 第一世代：香港／台灣舊譯（52Poké 連不上時的備援） ---
  bulbasaur: ['奇異種子', '奇異種籽'],
  squirtle: ['車厘龜'],
  pikachu: ['比卡超', '皮神'],
  psyduck: ['傻鴨'],
  mewtwo: ['超夢夢'],
  lapras: ['乘龍'],
  porygon: ['3D龍', '三地龍'],
  scyther: ['飛天螳螂'],
  pinsir: ['大甲'],
  magmar: ['鴨嘴火龍'],
  electabuzz: ['電擊獸'],
  farfetchd: ['大蔥鴨'],

  // --- 對戰圈通稱 / 黑話 ---
  charizard: ['噴', '噴噴', '噴龍'],
  gengar: ['鬼'],
  dragonite: ['肥龍'],
  snorlax: ['卡比'],
  garchomp: ['烈咬', '陸鯊'],
  tyranitar: ['班基', '沙暴龍'],
  metagross: ['巨金'],
  landorus: ['土地'],
  incineroar: ['貓', '老虎', '咆哮虎'],
  rillaboom: ['猴', '猩猩', '鼓手'],
  amoonguss: ['香菇', '蘑菇'],
  torkoal: ['炭龜', '龜'],
  indeedee: ['貓奶媽'],
  mimikyu: ['假皮卡丘'],
  regieleki: ['電柱', '柱子'],
  dondozo: ['魚', '大魚'],
  tatsugiri: ['壽司', '散壽司'],
  ursaluna: ['熊'],
  chandelure: ['燈', '燈火靈'],
  magearna: ['鋼妖', '機器人'],

  // --- 第九世代：悖謬寶可夢與傳說 ---
  koraidon: ['故', '看門狗', '摩托車'],
  miraidon: ['密', '電摩托'],
  fluttermane: ['振翼', '飄飄', 'fm'],
  ironbundle: ['包袱', 'ib'],
  ironhands: ['手', '臂膀', 'ih'],
  ironcrown: ['頭殼'],
  zacian: ['劍'],
  zamazenta: ['盾'],
  necrozma: ['日食', '月蝕', 'dm'],
  ogerpon: ['椪柑', '面具', '桃'],
};
