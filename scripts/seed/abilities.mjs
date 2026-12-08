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
    effects: [{ type: 'onEntryFoeStatDrop', stat: 'atk', stages: 1 }] },

  { id: 'protosynthesis', name: { zhHant: '古代活性', en: 'Protosynthesis' },
    effects: [{ type: 'paradoxBoost', trigger: 'sun', normal: 1.3, speed: 1.5 }] },
  { id: 'quarkdrive', name: { zhHant: '夸克充能', en: 'Quark Drive' },
    effects: [{ type: 'paradoxBoost', trigger: 'electricTerrain', normal: 1.3, speed: 1.5 }] },

  { id: 'multiscale', name: { zhHant: '多重鱗片', en: 'Multiscale' },
    effects: [{ type: 'damageTakenMultiplier', value: 0.5, requiresFullHp: true }] },
  { id: 'prismarmor', name: { zhHant: '稜鏡裝甲', en: 'Prism Armor' },
    effects: [{ type: 'damageTakenMultiplier', value: 0.75, onlySuperEffective: true, unignorable: true }] },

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

  // ── 能力倍率 ────────────────────────────────────────────────────
  // 大力士／瑜伽之力是攻擊 ×2，毛皮大衣是防禦 ×2。
  // 冰鱗粉實際上是「特殊招傷害減半」，但和特防 ×2 等價，用現有原語就夠。
  { id: 'hugepower', name: { zhHant: '大力士', en: 'Huge Power' },
    effects: [{ type: 'statMultiplier', stat: 'atk', value: 2 }] },
  { id: 'purepower', name: { zhHant: '瑜伽之力', en: 'Pure Power' },
    effects: [{ type: 'statMultiplier', stat: 'atk', value: 2 }] },
  { id: 'furcoat', name: { zhHant: '毛皮大衣', en: 'Fur Coat' },
    effects: [{ type: 'statMultiplier', stat: 'def', value: 2 }] },
  { id: 'icescales', name: { zhHant: '冰鱗粉', en: 'Ice Scales' },
    effects: [{ type: 'statMultiplier', stat: 'spd', value: 2 }] },

  // ── 招式加成 ────────────────────────────────────────────────────
  // 這幾個都算在「基礎威力」那一段，引擎用 4096 倍率鏈一次套用。
  { id: 'technician', name: { zhHant: '技術高手', en: 'Technician' },
    effects: [{ type: 'lowPowerMultiplier', maxPower: 60, value: 1.5 }] },
  { id: 'adaptability', name: { zhHant: '適應力', en: 'Adaptability' },
    effects: [{ type: 'adaptability' }] },
  { id: 'toughclaws', name: { zhHant: '硬爪', en: 'Tough Claws' },
    effects: [{ type: 'moveFlagMultiplier', flag: 'contact', value: 1.3 }] },
  // 強行：有「發動機率」的附加效果換成威力 ×1.3，附加效果本身不再發動。
  { id: 'sheerforce', name: { zhHant: '強行', en: 'Sheer Force' },
    effects: [{ type: 'secondaryEffectMultiplier', value: 1.3 }] },
  // 鋒銳吃的 slicing 旗標上游沒有，由 scripts/seed/move-flags-manual.mjs 補。
  { id: 'sharpness', name: { zhHant: '鋒銳', en: 'Sharpness' },
    effects: [{ type: 'moveFlagMultiplier', flag: 'slicing', value: 1.5 }] },
  // 龐克搖滾：打出去的聲音招 ×1.3，挨到的聲音招減半。
  { id: 'punkrock', name: { zhHant: '龐克搖滾', en: 'Punk Rock' },
    effects: [
      { type: 'moveFlagMultiplier', flag: 'sound', value: 1.3 },
      { type: 'moveFlagDamageTakenMultiplier', flag: 'sound', value: 0.5 },
    ] },
  { id: 'ironfist', name: { zhHant: '鐵拳', en: 'Iron Fist' },
    effects: [{ type: 'moveFlagMultiplier', flag: 'punch', value: 1.2 }] },
  { id: 'megalauncher', name: { zhHant: '超級發射器', en: 'Mega Launcher' },
    effects: [{ type: 'moveFlagMultiplier', flag: 'pulse', value: 1.5 }] },
  { id: 'strongjaw', name: { zhHant: '強壯之顎', en: 'Strong Jaw' },
    effects: [{ type: 'moveFlagMultiplier', flag: 'bite', value: 1.5 }] },

  // ── 減傷 ────────────────────────────────────────────────────────
  // 幻影防守和多重鱗片效果一樣，但它是破格無視不了的那一掛。
  { id: 'shadowshield', name: { zhHant: '幻影防守', en: 'Shadow Shield' },
    effects: [{ type: 'damageTakenMultiplier', value: 0.5, requiresFullHp: true, unignorable: true }] },
  // 厚脂肪／耐熱砍的是對方的攻擊實數值，不是最後的傷害倍率。
  { id: 'thickfat', name: { zhHant: '厚脂肪', en: 'Thick Fat' },
    effects: [{ type: 'foeTypeAttackMultiplier', moveTypes: ['fire', 'ice'], value: 0.5 }] },
  { id: 'heatproof', name: { zhHant: '耐熱', en: 'Heatproof' },
    effects: [{ type: 'foeTypeAttackMultiplier', moveTypes: ['fire'], value: 0.5 }] },
  { id: 'solidrock', name: { zhHant: '堅硬岩石', en: 'Solid Rock' },
    effects: [{ type: 'damageTakenMultiplier', value: 0.75, onlySuperEffective: true }] },
  { id: 'filter', name: { zhHant: '過濾', en: 'Filter' },
    effects: [{ type: 'damageTakenMultiplier', value: 0.75, onlySuperEffective: true }] },

  // ── 破格 ────────────────────────────────────────────────────────
  // 出招時無視守方特性。四災、幻影防守、稜鏡裝甲標了 unignorable，破格擋不掉。
  { id: 'moldbreaker', name: { zhHant: '破格', en: 'Mold Breaker' },
    effects: [{ type: 'moldBreaker' }] },
  { id: 'turboblaze', name: { zhHant: '渦輪火焰', en: 'Turboblaze' },
    effects: [{ type: 'moldBreaker' }] },
  { id: 'teravolt', name: { zhHant: '兆級電壓', en: 'Teravolt' },
    effects: [{ type: 'moldBreaker' }] },

  // ── 四災 ────────────────────────────────────────────────────────
  // 降的是「場上其他所有寶可夢」的某一項能力，所以用 foeStatMultiplier：
  // 掛在持有者身上，作用在對面。四災彼此可以疊，也不受破格影響。
  { id: 'swordofruin', name: { zhHant: '災禍之劍', en: 'Sword of Ruin' },
    effects: [{ type: 'foeStatMultiplier', stat: 'def', value: 0.75, unignorable: true }] },
  { id: 'beadsofruin', name: { zhHant: '災禍之玉', en: 'Beads of Ruin' },
    effects: [{ type: 'foeStatMultiplier', stat: 'spd', value: 0.75, unignorable: true }] },
  { id: 'vesselofruin', name: { zhHant: '災禍之鼎', en: 'Vessel of Ruin' },
    effects: [{ type: 'foeStatMultiplier', stat: 'spa', value: 0.75, unignorable: true }] },
  { id: 'tabletsofruin', name: { zhHant: '災禍之簡', en: 'Tablets of Ruin' },
    effects: [{ type: 'foeStatMultiplier', stat: 'atk', value: 0.75, unignorable: true }] },

  // ── 天氣與場地 ──────────────────────────────────────────────────
  // 飄浮：地面招無效，而且不接地（所以場地對它也沒用）。
  { id: 'levitate', name: { zhHant: '飄浮', en: 'Levitate' },
    effects: [{ type: 'typeImmunity', moveType: 'ground' }, { type: 'ungrounded' }] },

  // 無關天氣／氣閘：場上的天氣效果整個消失（兩邊都算）。
  { id: 'cloudnine', name: { zhHant: '無關天氣', en: 'Cloud Nine' },
    effects: [{ type: 'ignoresWeather' }] },
  { id: 'airlock', name: { zhHant: '氣閘', en: 'Air Lock' },
    effects: [{ type: 'ignoresWeather' }] },

  // 場地製造者（青草與精神場地原本就有）
  { id: 'electricsurge', name: { zhHant: '電氣製造者', en: 'Electric Surge' },
    effects: [{ type: 'setsTerrain', terrain: 'electric' }] },
  { id: 'mistysurge', name: { zhHant: '薄霧製造者', en: 'Misty Surge' },
    effects: [{ type: 'setsTerrain', terrain: 'misty' }] },

  // 不吃天氣殘傷的那一票。沙之力、撥沙之類還有別的效果，這裡只建模免疫的部分。
  { id: 'sandveil', name: { zhHant: '沙隱', en: 'Sand Veil' },
    effects: [{ type: 'weatherResidualImmune' }] },
  { id: 'sandforce', name: { zhHant: '沙之力', en: 'Sand Force' },
    effects: [{ type: 'weatherResidualImmune' }] },
  { id: 'sandrush', name: { zhHant: '撥沙', en: 'Sand Rush' },
    effects: [{ type: 'weatherResidualImmune' }] },
  { id: 'snowcloak', name: { zhHant: '雪隱', en: 'Snow Cloak' },
    effects: [{ type: 'weatherResidualImmune' }] },
  { id: 'magicguard', name: { zhHant: '魔法防守', en: 'Magic Guard' },
    effects: [{ type: 'weatherResidualImmune' }] },
  { id: 'overcoat', name: { zhHant: '防塵', en: 'Overcoat' },
    effects: [{ type: 'weatherResidualImmune' }] },

  // 乾燥皮膚：水招無效、火招多吃 25%；日照下每回合扣 1/8、下雨回 1/8。
  { id: 'dryskin', name: { zhHant: '乾燥皮膚', en: 'Dry Skin' },
    effects: [
      { type: 'typeImmunity', moveType: 'water' },
      { type: 'typeDamageTakenMultiplier', moveTypes: ['fire'], value: 1.25, label: '乾燥皮膚' },
      { type: 'endOfTurnDamage', fraction: 1 / 8, weather: 'sun' },
      { type: 'endOfTurnHeal', fraction: 1 / 8, weather: 'rain' },
    ] },

  // 常見的屬性吸收特性（傷害上就是免疫）
  { id: 'voltabsorb', name: { zhHant: '蓄電', en: 'Volt Absorb' },
    effects: [{ type: 'typeImmunity', moveType: 'electric' }] },
  { id: 'lightningrod', name: { zhHant: '避雷針', en: 'Lightning Rod' },
    effects: [{ type: 'typeImmunity', moveType: 'electric' }] },
  { id: 'waterabsorb', name: { zhHant: '儲水', en: 'Water Absorb' },
    effects: [{ type: 'typeImmunity', moveType: 'water' }] },
  { id: 'stormdrain', name: { zhHant: '引水', en: 'Storm Drain' },
    effects: [{ type: 'typeImmunity', moveType: 'water' }] },
  { id: 'sapsipper', name: { zhHant: '食草', en: 'Sap Sipper' },
    effects: [{ type: 'typeImmunity', moveType: 'grass' }] },
];
