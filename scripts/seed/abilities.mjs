// 種子特性資料。同樣只用效果原語描述，程式不認得特性名稱。

export const abilities = [
  { id: 'blaze', name: { zhHant: '猛火', en: 'Blaze' },
    effects: [{ type: 'pinchTypeMultiplier', moveType: 'fire', value: 1.5, threshold: 1 / 3 }] },
  { id: 'overgrow', name: { zhHant: '茂盛', en: 'Overgrow' },
    effects: [{ type: 'pinchTypeMultiplier', moveType: 'grass', value: 1.5, threshold: 1 / 3 }] },
  { id: 'torrent', name: { zhHant: '激流', en: 'Torrent' },
    effects: [{ type: 'pinchTypeMultiplier', moveType: 'water', value: 1.5, threshold: 1 / 3 }] },

  { id: 'solarpower', name: { zhHant: '太陽之力', en: 'Solar Power' },
    effects: [{ type: 'weatherStatMultiplier', weather: 'sun', stat: 'spa', value: 1.5 },
              { type: 'endOfTurnDamage', fraction: 0.125, weather: 'sun', cosmetic: true }] },

  { id: 'drought', name: { zhHant: '日照', en: 'Drought' }, effects: [{ type: 'setsWeather', weather: 'sun' }] },
  { id: 'drizzle', name: { zhHant: '降雨', en: 'Drizzle' }, effects: [{ type: 'setsWeather', weather: 'rain' }] },
  { id: 'sandstream', name: { zhHant: '揚沙', en: 'Sand Stream' }, effects: [{ type: 'setsWeather', weather: 'sand' }] },
  { id: 'snowwarning', name: { zhHant: '降雪', en: 'Snow Warning' }, effects: [{ type: 'setsWeather', weather: 'snow' }] },

  { id: 'psychicsurge', name: { zhHant: '精神場地製造者', en: 'Psychic Surge' },
    effects: [{ type: 'setsTerrain', terrain: 'psychic' }] },
  { id: 'grassysurge', name: { zhHant: '青草場地製造者', en: 'Grassy Surge' },
    effects: [{ type: 'setsTerrain', terrain: 'grassy' }] },

  { id: 'intimidate', name: { zhHant: '威嚇', en: 'Intimidate' },
    effects: [{ type: 'onEntryFoeStatDrop', stat: 'atk', stages: 1, cosmetic: true }] },

  { id: 'protosynthesis', name: { zhHant: '古代活性', en: 'Protosynthesis' },
    effects: [{ type: 'paradoxBoost', trigger: 'sun', normal: 1.3, speed: 1.5 }] },
  { id: 'quarkdrive', name: { zhHant: '夸克充能', en: 'Quark Drive' },
    effects: [{ type: 'paradoxBoost', trigger: 'electricTerrain', normal: 1.3, speed: 1.5 }] },

  { id: 'multiscale', name: { zhHant: '多重鱗片', en: 'Multiscale' },
    effects: [{ type: 'damageTakenMultiplier', value: 0.5, requiresFullHp: true }] },
  { id: 'prismarmor', name: { zhHant: '棱鏡裝甲', en: 'Prism Armor' },
    effects: [{ type: 'damageTakenMultiplier', value: 0.75, onlySuperEffective: true }] },

  { id: 'flashfire', name: { zhHant: '引火', en: 'Flash Fire' },
    effects: [{ type: 'typeImmunity', moveType: 'fire' }] },
  { id: 'transistor', name: { zhHant: '電晶體', en: 'Transistor' },
    effects: [{ type: 'typeMultiplier', moveType: 'electric', value: 1.3 }] },
  { id: 'orichalcumpulse', name: { zhHant: '緋紅脈動', en: 'Orichalcum Pulse' },
    effects: [{ type: 'setsWeather', weather: 'sun' },
              { type: 'weatherStatMultiplier', weather: 'sun', stat: 'atk', value: 4 / 3 }] },
  { id: 'hadronengine', name: { zhHant: '強子引擎', en: 'Hadron Engine' },
    effects: [{ type: 'setsTerrain', terrain: 'electric' },
              { type: 'terrainStatMultiplier', terrain: 'electric', stat: 'spa', value: 4 / 3 }] },

  { id: 'intrepidsword', name: { zhHant: '不撓之劍', en: 'Intrepid Sword' },
    effects: [{ type: 'onEntrySelfBoost', stat: 'atk', stages: 1, cosmetic: true }] },
  { id: 'dauntlessshield', name: { zhHant: '不屈之盾', en: 'Dauntless Shield' },
    effects: [{ type: 'onEntrySelfBoost', stat: 'def', stages: 1, cosmetic: true }] },

  { id: 'guts', name: { zhHant: '毅力', en: 'Guts' },
    effects: [{ type: 'statusStatMultiplier', stat: 'atk', value: 1.5 }, { type: 'ignoreBurnDrop' }] },
  { id: 'unaware', name: { zhHant: '純樸', en: 'Unaware' },
    effects: [{ type: 'ignoresFoeBoosts' }] },
  { id: 'disguise', name: { zhHant: '畫皮', en: 'Disguise' },
    effects: [{ type: 'blocksFirstHit', cosmetic: true }] },

  // 以下特性不影響傷害計算，標 cosmetic 以免誤觸「未支援效果」警示。
  { id: 'regenerator', name: { zhHant: '再生力', en: 'Regenerator' }, effects: [{ type: 'switchHeal', cosmetic: true }] },
  { id: 'effectspore', name: { zhHant: '孢子', en: 'Effect Spore' }, effects: [{ type: 'contactStatus', cosmetic: true }] },
  { id: 'innerfocus', name: { zhHant: '精神力', en: 'Inner Focus' }, effects: [{ type: 'flinchImmune', cosmetic: true }] },
  { id: 'cursedbody', name: { zhHant: '詛咒之軀', en: 'Cursed Body' }, effects: [{ type: 'disableChance', cosmetic: true }] },
  { id: 'whitesmoke', name: { zhHant: '白色煙霧', en: 'White Smoke' }, effects: [{ type: 'statDropImmune', cosmetic: true }] },
  { id: 'soulheart', name: { zhHant: '魂心', en: 'Soul-Heart' }, effects: [{ type: 'boostOnFaint', cosmetic: true }] },
  { id: 'flamebody', name: { zhHant: '火焰之軀', en: 'Flame Body' }, effects: [{ type: 'contactStatus', cosmetic: true }] },
  { id: 'defiant', name: { zhHant: '不服輸', en: 'Defiant' }, effects: [{ type: 'boostOnStatDrop', cosmetic: true }] },
  { id: 'bulletproof', name: { zhHant: '防彈', en: 'Bulletproof' }, effects: [{ type: 'ballMoveImmune', cosmetic: true }] },
  { id: 'oblivious', name: { zhHant: '遲鈍', en: 'Oblivious' }, effects: [{ type: 'statusImmune', cosmetic: true }] },
  { id: 'commander', name: { zhHant: '發號施令', en: 'Commander' }, effects: [{ type: 'commander', cosmetic: true }] },

  // 連續攻擊：2～5 下的招必定打滿 5 下（和機靈骰子同一個原語，只是下限不同）
  { id: 'skilllink', name: { zhHant: '連續攻擊', en: 'Skill Link' }, effects: [{ type: 'multiHitMinimum', value: 5 }] },
];
