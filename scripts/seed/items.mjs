// 種子道具資料。
// 關鍵設計：程式碼永遠不認得「講究圍巾」這個名字，只認得 effects 裡的原語。
// 新道具上線 = 新增一筆 JSON，不需要改程式，也不需要重新發版。

export const items = [
  { id: 'leftovers', name: { zhHant: '剩飯', en: 'Leftovers' }, aliases: ['飯'],
    effects: [{ type: 'endOfTurnHeal', fraction: 1 / 16 }], platforms: ['sv', 'champions'] },

  { id: 'choicescarf', name: { zhHant: '講究圍巾', en: 'Choice Scarf' }, aliases: ['圍巾', 'scarf'],
    effects: [{ type: 'statMultiplier', stat: 'spe', value: 1.5 }, { type: 'lockMove', cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'choiceband', name: { zhHant: '講究頭帶', en: 'Choice Band' }, aliases: ['頭帶', 'band'],
    effects: [{ type: 'statMultiplier', stat: 'atk', value: 1.5 }, { type: 'lockMove', cosmetic: true }],
    platforms: ['sv'] },

  { id: 'choicespecs', name: { zhHant: '講究眼鏡', en: 'Choice Specs' }, aliases: ['眼鏡', 'specs'],
    effects: [{ type: 'statMultiplier', stat: 'spa', value: 1.5 }, { type: 'lockMove', cosmetic: true }],
    platforms: ['sv'] },

  { id: 'lifeorb', name: { zhHant: '生命寶珠', en: 'Life Orb' }, aliases: ['寶珠', 'lo'],
    effects: [{ type: 'damageMultiplier', value: 1.3 }, { type: 'recoilOfMaxHp', fraction: 0.1 }],
    platforms: ['sv'] },

  { id: 'assaultvest', name: { zhHant: '突擊背心', en: 'Assault Vest' }, aliases: ['背心', 'av'],
    effects: [{ type: 'statMultiplier', stat: 'spd', value: 1.5 }], platforms: ['sv'] },

  { id: 'focussash', name: { zhHant: '氣勢披帶', en: 'Focus Sash' }, aliases: ['披帶', 'sash'],
    effects: [{ type: 'surviveWith1Hp', requiresFullHp: true }], platforms: ['sv', 'champions'] },

  { id: 'expertbelt', name: { zhHant: '達人帶', en: 'Expert Belt' }, aliases: ['達人'],
    effects: [{ type: 'superEffectiveMultiplier', value: 1.2 }], platforms: ['sv', 'champions'] },

  { id: 'charcoal', name: { zhHant: '木炭', en: 'Charcoal' }, aliases: [],
    effects: [{ type: 'typeMultiplier', moveType: 'fire', value: 1.2 }], platforms: ['sv', 'champions'] },

  { id: 'miracleseed', name: { zhHant: '奇蹟種子', en: 'Miracle Seed' }, aliases: ['種子'],
    effects: [{ type: 'typeMultiplier', moveType: 'grass', value: 1.2 }], platforms: ['sv', 'champions'] },

  { id: 'magnet', name: { zhHant: '磁鐵', en: 'Magnet' }, aliases: [],
    effects: [{ type: 'typeMultiplier', moveType: 'electric', value: 1.2 }], platforms: ['sv', 'champions'] },

  { id: 'mysticwater', name: { zhHant: '神秘水滴', en: 'Mystic Water' }, aliases: ['水滴'],
    effects: [{ type: 'typeMultiplier', moveType: 'water', value: 1.2 }], platforms: ['sv', 'champions'] },

  { id: 'nevermeltice', name: { zhHant: '神奇瓷片', en: 'Never-Melt Ice' }, aliases: ['瓷片'],
    effects: [{ type: 'typeMultiplier', moveType: 'ice', value: 1.2 }], platforms: ['sv', 'champions'] },

  { id: 'blackbelt', name: { zhHant: '黑帶', en: 'Black Belt' }, aliases: [],
    effects: [{ type: 'typeMultiplier', moveType: 'fighting', value: 1.2 }], platforms: ['sv', 'champions'] },

  { id: 'spelltag', name: { zhHant: '詛咒之符', en: 'Spell Tag' }, aliases: ['符'],
    effects: [{ type: 'typeMultiplier', moveType: 'ghost', value: 1.2 }], platforms: ['sv', 'champions'] },

  { id: 'metalcoat', name: { zhHant: '金屬膜', en: 'Metal Coat' }, aliases: [],
    effects: [{ type: 'typeMultiplier', moveType: 'steel', value: 1.2 }], platforms: ['sv', 'champions'] },

  { id: 'sitrusberry', name: { zhHant: '文柚果', en: 'Sitrus Berry' }, aliases: ['文柚'],
    effects: [{ type: 'pinchHeal', fraction: 0.25, threshold: 0.5 }], platforms: ['sv', 'champions'] },

  { id: 'lumberry', name: { zhHant: '木子果', en: 'Lum Berry' }, aliases: ['木子'],
    effects: [{ type: 'cureStatus', cosmetic: true }], platforms: ['sv', 'champions'] },

  { id: 'scopelens', name: { zhHant: '焦點鏡', en: 'Scope Lens' }, aliases: ['鏡'],
    effects: [{ type: 'critStage', stages: 1 }], platforms: ['sv', 'champions'] },

  { id: 'shellbell', name: { zhHant: '貝殼之鈴', en: 'Shell Bell' }, aliases: ['鈴'],
    effects: [{ type: 'drainOfDamage', fraction: 0.125, cosmetic: true }], platforms: ['sv', 'champions'] },

  { id: 'weaknesspolicy', name: { zhHant: '弱點保險', en: 'Weakness Policy' }, aliases: ['保險', 'wp'],
    effects: [{ type: 'boostOnSuperEffective', stats: ['atk', 'spa'], stages: 2, cosmetic: true }],
    platforms: ['sv', 'champions'] },

  { id: 'rockyhelmet', name: { zhHant: '堅硬頭盔', en: 'Rocky Helmet' }, aliases: ['頭盔', '鐵刺'],
    effects: [{ type: 'contactRecoilToAttacker', fraction: 1 / 6 }], platforms: ['sv'] },

  { id: 'eviolite', name: { zhHant: '進化奇石', en: 'Eviolite' }, aliases: ['奇石'],
    effects: [{ type: 'statMultiplier', stat: 'def', value: 1.5 }, { type: 'statMultiplier', stat: 'spd', value: 1.5 }],
    platforms: ['sv'] },

  { id: 'heavydutyboots', name: { zhHant: '厚底靴', en: 'Heavy-Duty Boots' }, aliases: ['靴'],
    effects: [{ type: 'ignoreEntryHazards', cosmetic: true }], platforms: ['sv'] },

  { id: 'boosterenergy', name: { zhHant: '驅勁能量', en: 'Booster Energy' }, aliases: ['能量', '驅勁'],
    effects: [{ type: 'triggersParadoxBoost' }], platforms: ['sv'] },
];
