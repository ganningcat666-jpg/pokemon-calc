// 種子寶可夢資料。
// 正式環境應由 scripts/build-data.mjs 從上游資料集（Showdown 衍生的社群資料）自動產生，
// 這裡手寫一份是為了讓 App 離線就能跑，並示範 schema 形狀。
// platforms 決定這筆會被寫進哪些 regulation 快照。

export const pokedex = [
  { id: 'charizard', name: { zhHant: '噴火龍', en: 'Charizard' }, aliases: ['噴', '噴龍', 'zard'],
    types: ['fire', 'flying'], base: { hp: 78, atk: 84, def: 78, spa: 109, spd: 85, spe: 100 },
    abilities: ['blaze', 'solarpower'], platforms: ['sv', 'champions'] },

  { id: 'dragonite', name: { zhHant: '快龍', en: 'Dragonite' }, aliases: ['肥龍'],
    types: ['dragon', 'flying'], base: { hp: 91, atk: 134, def: 95, spa: 100, spd: 100, spe: 80 },
    abilities: ['innerfocus', 'multiscale'], platforms: ['sv', 'champions'] },

  { id: 'gengar', name: { zhHant: '耿鬼', en: 'Gengar' }, aliases: ['鬼'],
    types: ['ghost', 'poison'], base: { hp: 60, atk: 65, def: 60, spa: 130, spd: 75, spe: 110 },
    abilities: ['cursedbody'], platforms: ['sv', 'champions'] },

  { id: 'fluttermane', name: { zhHant: '振翼髮', en: 'Flutter Mane' }, aliases: ['振翼', '飄飄', 'fm'],
    types: ['ghost', 'fairy'], base: { hp: 55, atk: 55, def: 55, spa: 135, spd: 135, spe: 135 },
    abilities: ['protosynthesis'], platforms: ['sv', 'champions'] },

  { id: 'ironbundle', name: { zhHant: '鐵包袱', en: 'Iron Bundle' }, aliases: ['包袱', 'ib'],
    types: ['ice', 'water'], base: { hp: 56, atk: 80, def: 114, spa: 124, spd: 60, spe: 136 },
    abilities: ['quarkdrive'], platforms: ['sv', 'champions'] },

  { id: 'ironhands', name: { zhHant: '鐵臂膀', en: 'Iron Hands' }, aliases: ['手', '臂膀', 'ih'],
    types: ['fighting', 'electric'], base: { hp: 154, atk: 140, def: 108, spa: 50, spd: 68, spe: 50 },
    abilities: ['quarkdrive'], platforms: ['sv', 'champions'] },

  { id: 'amoonguss', name: { zhHant: '敗露球菇', en: 'Amoonguss' }, aliases: ['香菇', '蘑菇'],
    types: ['grass', 'poison'], base: { hp: 114, atk: 85, def: 70, spa: 85, spd: 80, spe: 30 },
    abilities: ['regenerator', 'effectspore'], platforms: ['sv', 'champions'] },

  { id: 'incineroar', name: { zhHant: '熾焰咆哮虎', en: 'Incineroar' }, aliases: ['貓', '老虎', '咆哮虎'],
    types: ['fire', 'dark'], base: { hp: 95, atk: 115, def: 90, spa: 80, spd: 90, spe: 60 },
    abilities: ['intimidate', 'blaze'], platforms: ['sv', 'champions'] },

  { id: 'indeedeefemale', name: { zhHant: '愛管侍（雌）', en: 'Indeedee-F' }, aliases: ['貓奶媽', '愛管侍'],
    types: ['psychic', 'normal'], base: { hp: 70, atk: 55, def: 65, spa: 95, spd: 105, spe: 85 },
    abilities: ['psychicsurge'], platforms: ['sv', 'champions'] },

  { id: 'torkoal', name: { zhHant: '煤炭龜', en: 'Torkoal' }, aliases: ['炭龜', '龜'],
    types: ['fire'], base: { hp: 70, atk: 85, def: 140, spa: 85, spd: 70, spe: 20 },
    abilities: ['drought', 'whitesmoke'], platforms: ['sv', 'champions'] },

  { id: 'mimikyu', name: { zhHant: '謎擬Ｑ', en: 'Mimikyu' }, aliases: ['q', '假皮卡丘'],
    types: ['ghost', 'fairy'], base: { hp: 55, atk: 90, def: 80, spa: 50, spd: 105, spe: 96 },
    abilities: ['disguise'], platforms: ['sv', 'champions'] },

  { id: 'magearna', name: { zhHant: '瑪機雅娜', en: 'Magearna' }, aliases: ['鋼妖', '機器人'],
    types: ['steel', 'fairy'], base: { hp: 80, atk: 95, def: 115, spa: 130, spd: 115, spe: 65 },
    abilities: ['soulheart'], platforms: ['sv', 'champions'] },

  { id: 'koraidon', name: { zhHant: '故勒頓', en: 'Koraidon' }, aliases: ['故', '看門狗', '摩托車'],
    types: ['fighting', 'dragon'], base: { hp: 100, atk: 135, def: 115, spa: 85, spd: 100, spe: 135 },
    abilities: ['orichalcumpulse'], platforms: ['sv', 'champions'] },

  { id: 'miraidon', name: { zhHant: '密勒頓', en: 'Miraidon' }, aliases: ['密', '電摩托'],
    types: ['electric', 'dragon'], base: { hp: 100, atk: 85, def: 100, spa: 135, spd: 115, spe: 135 },
    abilities: ['hadronengine'], platforms: ['sv', 'champions'] },

  { id: 'zaciancrowned', name: { zhHant: '蒼響（劍之王）', en: 'Zacian-Crowned' }, aliases: ['劍', '蒼響'],
    types: ['fairy', 'steel'], base: { hp: 92, atk: 170, def: 115, spa: 80, spd: 115, spe: 148 },
    abilities: ['intrepidsword'], platforms: ['sv', 'champions'] },

  { id: 'zamazentacrowned', name: { zhHant: '藏瑪然特（盾之王）', en: 'Zamazenta-Crowned' }, aliases: ['盾', '藏瑪然特'],
    types: ['fighting', 'steel'], base: { hp: 92, atk: 130, def: 145, spa: 80, spd: 145, spe: 128 },
    abilities: ['dauntlessshield'], platforms: ['sv', 'champions'] },

  { id: 'necrozmadusk', name: { zhHant: '日食奈克洛茲瑪', en: 'Necrozma-Dusk-Mane' }, aliases: ['日食', 'dm'],
    types: ['psychic', 'steel'], base: { hp: 97, atk: 157, def: 127, spa: 113, spd: 109, spe: 77 },
    abilities: ['prismarmor'], platforms: ['sv'] },

  { id: 'arcanine', name: { zhHant: '風速狗', en: 'Arcanine' }, aliases: ['狗'],
    types: ['fire'], base: { hp: 90, atk: 110, def: 80, spa: 100, spd: 80, spe: 95 },
    abilities: ['intimidate', 'flashfire'], platforms: ['sv', 'champions'] },

  { id: 'rillaboom', name: { zhHant: '轟擂金剛猩', en: 'Rillaboom' }, aliases: ['猴', '猩猩', '鼓手'],
    types: ['grass'], base: { hp: 100, atk: 125, def: 90, spa: 60, spd: 70, spe: 85 },
    abilities: ['grassysurge', 'overgrow'], platforms: ['sv', 'champions'] },

  { id: 'regieleki', name: { zhHant: '雷吉艾勒奇', en: 'Regieleki' }, aliases: ['電柱', '柱子'],
    types: ['electric'], base: { hp: 80, atk: 100, def: 50, spa: 100, spd: 50, spe: 200 },
    abilities: ['transistor'], platforms: ['sv', 'champions'] },

  { id: 'ogerpon', name: { zhHant: '厄鬼椪（碧草面具）', en: 'Ogerpon' }, aliases: ['椪柑', '面具', '桃'],
    types: ['grass'], base: { hp: 80, atk: 120, def: 84, spa: 60, spd: 96, spe: 110 },
    abilities: ['defiant'], platforms: ['sv'] },

  { id: 'ursaluna', name: { zhHant: '月月熊', en: 'Ursaluna' }, aliases: ['熊'],
    types: ['ground', 'normal'], base: { hp: 130, atk: 140, def: 105, spa: 45, spd: 80, spe: 50 },
    abilities: ['guts', 'bulletproof'], platforms: ['sv', 'champions'] },

  { id: 'chandelure', name: { zhHant: '水晶燈火靈', en: 'Chandelure' }, aliases: ['燈', '燈火靈'],
    types: ['ghost', 'fire'], base: { hp: 60, atk: 55, def: 90, spa: 145, spd: 90, spe: 80 },
    abilities: ['flashfire', 'flamebody'], platforms: ['sv', 'champions'] },

  { id: 'dondozo', name: { zhHant: '吃吼霸', en: 'Dondozo' }, aliases: ['魚', '大魚'],
    types: ['water'], base: { hp: 150, atk: 100, def: 115, spa: 65, spd: 65, spe: 35 },
    abilities: ['unaware', 'oblivious'], platforms: ['sv', 'champions'] },

  { id: 'tatsugiri', name: { zhHant: '米立龍', en: 'Tatsugiri' }, aliases: ['壽司'],
    types: ['dragon', 'water'], base: { hp: 68, atk: 50, def: 60, spa: 120, spd: 95, spe: 82 },
    abilities: ['commander'], platforms: ['sv', 'champions'] },

  { id: 'ironcrown', name: { zhHant: '鐵頭殼', en: 'Iron Crown' }, aliases: ['頭殼'],
    types: ['steel', 'psychic'], base: { hp: 90, atk: 72, def: 100, spa: 122, spd: 108, spe: 98 },
    abilities: ['quarkdrive'], platforms: ['sv', 'champions'] },
];
