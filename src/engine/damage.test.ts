/**
 * 傷害引擎的對拍測試。
 *
 * 讀的是 public/data/reg/sv-reg-i.json —— 也就是使用者實際會拿到的那份快照，
 * 不是另外捏的假資料。這樣測試同時在驗兩件事：引擎算得對，以及資料管線
 * 真的把效果原語寫進去了。
 *
 * 期望值都是手算出來的（計算過程寫在各自的註解裡），不是把目前的輸出
 * 錄下來當答案 —— 否則算錯的時候測試也會跟著錯。
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { buildDex } from '../data/dex';
import type { RegulationData, StatKey } from '../data/types';
import { calculate, planHits, type FieldState, type SideBuild } from './damage';

const data: RegulationData = JSON.parse(
  readFileSync(join(__dirname, '..', '..', 'public', 'data', 'reg', 'sv-reg-i.json'), 'utf8')
);
const dex = buildDex(data);

const ZERO: Record<StatKey, number> = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
const MAX_IV: Record<StatKey, number> = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };

function mon(speciesId: string, patch: Partial<SideBuild> = {}): SideBuild {
  return {
    speciesId,
    level: 50,
    natureId: 'hardy',
    ivs: { ...MAX_IV },
    invest: { ...ZERO },
    abilityId: null,
    itemId: null,
    boosts: { ...ZERO },
    status: 'none',
    hpPercent: 1,
    teraActive: false,
    teraType: null,
    ...patch,
  };
}

const FIELD: FieldState = {
  format: 'single',
  weather: 'none',
  terrain: 'none',
  reflect: false,
  lightScreen: false,
  crit: false,
  targetCount: 1,
  attackerWasHit: false,
  multiHitCount: null,
};

const calc = (
  attacker: SideBuild, defender: SideBuild, moveId: string, field: Partial<FieldState> = {}
) => calculate({ dex, attacker, defender, moveId, field: { ...FIELD, ...field } });

/** 招式資料本身有沒有被管線寫進效果，是其他測試的前提。 */
function effectTypes(moveId: string): string[] {
  return (dex.moves.get(moveId)?.effects ?? []).map((e) => e.type);
}

describe('資料管線有把效果原語寫進快照', () => {
  it.each([
    ['knockoff', 'powerMultiplierIf'],
    ['facade', 'powerMultiplierIf'],
    ['acrobatics', 'powerMultiplierIf'],
    ['hex', 'powerMultiplierIf'],
    ['revenge', 'powerMultiplierIf'],
    ['avalanche', 'powerMultiplierIf'],
    ['bodypress', 'useDefenseAsAttack'],
    ['foulplay', 'useTargetAttack'],
    ['psyshock', 'targetPhysicalDefense'],
    ['secretsword', 'targetPhysicalDefense'],
    ['wickedblow', 'alwaysCrit'],
    ['surgingstrikes', 'alwaysCrit'],
    ['seismictoss', 'fixedDamageLevel'],
    ['nightshade', 'fixedDamageLevel'],
    ['superfang', 'fixedDamageTargetHp'],
    ['grassknot', 'powerByTargetWeight'],
    ['lowkick', 'powerByTargetWeight'],
    ['heavyslam', 'powerByWeightRatio'],
    ['heatcrash', 'powerByWeightRatio'],
    ['waterspout', 'powerByAttackerHp'],
    ['eruption', 'powerByAttackerHp'],
    ['bulletseed', 'multiHit'],
    ['dualwingbeat', 'multiHit'],
    ['tripleaxel', 'multiHit'],
  ])('%s 有 %s', (moveId, type) => {
    expect(effectTypes(moveId)).toContain(type);
  });

  it('全圖鑑有體重', () => {
    expect(dex.species.get('pikachu')?.weight).toBe(6);
    expect(dex.species.get('groudon')?.weight).toBe(950);
  });
});

describe('基準：沒有特殊效果的招', () => {
  // 皮卡丘（特攻 70）十萬伏特（威力 90）打妙蛙草（特防 100），50 級。
  //   基礎 = floor(floor(22 × 90 × 70 ÷ 100) ÷ 50) + 2 = floor(1386 ÷ 50) + 2 = 29
  //   最小 = floor(29 × 0.85) = 24 → 本系 pokeRound(24 × 1.5) = 36 → 電對草 ×0.5 = 18
  //   最大 = 29 → 本系 pokeRound(43.5) = 43（.5 捨去）→ ×0.5 = 21
  it('皮卡丘十萬伏特打妙蛙草 = 18–21', () => {
    const r = calc(mon('pikachu'), mon('ivysaur'), 'thunderbolt');
    expect(r.ok).toBe(true);
    expect([r.min, r.max]).toEqual([18, 21]);
    expect(r.hits).toBe(1);
  });
});

describe('1. 條件加成招', () => {
  it('拍落：守方有道具時傷害變高', () => {
    const atk = mon('tyranitar');
    const bare = calc(atk, mon('ivysaur'), 'knockoff');
    const held = calc(atk, mon('ivysaur', { itemId: 'leftovers' }), 'knockoff');
    expect(held.max).toBeGreaterThan(bare.max);
    // 威力 65 → pokeRound(97.5) = 97，倍率約 1.49
    expect(held.max / bare.max).toBeGreaterThan(1.4);
    expect(held.notes.join()).toContain('守方有道具');
  });

  it('硬撐：中毒時威力加倍', () => {
    const healthy = calc(mon('ursaring'), mon('ivysaur'), 'facade');
    const poisoned = calc(mon('ursaring', { status: 'poison' }), mon('ivysaur'), 'facade');
    expect(poisoned.max).toBeGreaterThan(healthy.max * 1.9);
  });

  it('硬撐：燒傷時威力加倍，而且不吃燒傷的物理減半', () => {
    const healthy = calc(mon('ursaring'), mon('ivysaur'), 'facade');
    const burned = calc(mon('ursaring', { status: 'burn' }), mon('ivysaur'), 'facade');
    // 若燒傷減半仍然生效，這裡會退回約 1 倍
    expect(burned.max).toBeGreaterThan(healthy.max * 1.9);
    expect(burned.notes.join()).toContain('燒傷的物理減半對這一招無效');
  });

  it('一般物理招在燒傷時仍然減半（確認上面不是把燒傷整個關掉）', () => {
    const healthy = calc(mon('ursaring'), mon('ivysaur'), 'bodyslam');
    const burned = calc(mon('ursaring', { status: 'burn' }), mon('ivysaur'), 'bodyslam');
    expect(burned.max).toBeLessThan(healthy.max * 0.6);
  });

  it('雜技：沒有道具時威力加倍', () => {
    const withItem = calc(mon('talonflame', { itemId: 'leftovers' }), mon('ivysaur'), 'acrobatics');
    const noItem = calc(mon('talonflame'), mon('ivysaur'), 'acrobatics');
    expect(noItem.max).toBeGreaterThan(withItem.max * 1.9);
  });

  it('禍不單行：守方有異常狀態時威力加倍', () => {
    const atk = mon('gengar');
    const normal = calc(atk, mon('ivysaur'), 'hex');
    const burned = calc(atk, mon('ivysaur', { status: 'burn' }), 'hex');
    expect(burned.max).toBeGreaterThan(normal.max * 1.9);
  });

  it('報復與雪崩：本回合被打過才加倍', () => {
    for (const id of ['revenge', 'avalanche']) {
      const calm = calc(mon('machamp'), mon('ivysaur'), id);
      const hit = calc(mon('machamp'), mon('ivysaur'), id, { attackerWasHit: true });
      expect(hit.max, id).toBeGreaterThan(calm.max * 1.9);
    }
  });
});

describe('2. 特殊計算公式招', () => {
  it('撲擊：用自身防禦當攻擊，所以堆防禦會變強', () => {
    const plain = calc(mon('corviknight'), mon('ivysaur'), 'bodypress');
    const buffed = calc(
      mon('corviknight', { boosts: { ...ZERO, def: 2 } }), mon('ivysaur'), 'bodypress'
    );
    expect(buffed.max).toBeGreaterThan(plain.max * 1.9);
    expect(plain.notes.join()).toContain('以攻方的防禦進行計算');
    // 堆攻擊對它完全沒有用
    const atkBoost = calc(
      mon('corviknight', { boosts: { ...ZERO, atk: 2 } }), mon('ivysaur'), 'bodypress'
    );
    expect(atkBoost.max).toBe(plain.max);
  });

  it('欺詐：用的是守方的攻擊，守方堆攻擊反而讓自己更痛', () => {
    const atk = mon('grimmsnarl');
    const plain = calc(atk, mon('ursaring'), 'foulplay');
    const targetBuffed = calc(atk, mon('ursaring', { boosts: { ...ZERO, atk: 2 } }), 'foulplay');
    expect(targetBuffed.max).toBeGreaterThan(plain.max * 1.9);
    expect(plain.notes.join()).toContain('以守方的攻擊進行計算');
    // 攻方自己堆攻擊沒有用
    const selfBuffed = calc(
      mon('grimmsnarl', { boosts: { ...ZERO, atk: 2 } }), mon('ursaring'), 'foulplay'
    );
    expect(selfBuffed.max).toBe(plain.max);
  });

  it('精神衝擊：特殊招但打物理防禦', () => {
    const atk = mon('indeedee');
    const highDef = calc(atk, mon('ivysaur', { boosts: { ...ZERO, def: 2 } }), 'psyshock');
    const highSpd = calc(atk, mon('ivysaur', { boosts: { ...ZERO, spd: 2 } }), 'psyshock');
    expect(highDef.max).toBeLessThan(highSpd.max);
    expect(highSpd.max).toBe(calc(atk, mon('ivysaur'), 'psyshock').max);
  });

  it('暗冥強擊：必定要害，和手動勾要害的結果一樣', () => {
    const forced = calc(mon('urshifu'), mon('ivysaur'), 'wickedblow');
    const manual = calc(mon('urshifu'), mon('ivysaur'), 'wickedblow', { crit: true });
    expect(forced.max).toBe(manual.max);
    expect(forced.notes.join()).toContain('必定命中要害');
  });

  it('水流連打：必定要害且固定 3 下', () => {
    const r = calc(mon('urshifurapidstrike'), mon('ivysaur'), 'surgingstrikes');
    expect(r.hits).toBe(3);
    expect(r.perHit).toBeDefined();
    expect(r.max).toBe(r.perHit!.max * 3);
  });
});

describe('3. 固定傷害 / 體重 / 血量', () => {
  it('地球上投：傷害等於等級，十六段隨機數全部一樣', () => {
    const r = calc(mon('machamp', { level: 50 }), mon('ivysaur'), 'seismictoss');
    expect(r.min).toBe(50);
    expect(r.max).toBe(50);
    expect(new Set(r.rolls).size).toBe(1);
    // 換等級就換傷害
    expect(calc(mon('machamp', { level: 100 }), mon('ivysaur'), 'seismictoss').min).toBe(100);
  });

  it('地球上投打不到幽靈（格鬥對幽靈無效）', () => {
    const r = calc(mon('machamp'), mon('gengar'), 'seismictoss');
    expect(r.ok).toBe(false);
    expect(r.effectiveness).toBe(0);
  });

  it('黑夜魔影也是等級固定傷害，但打不到一般屬性', () => {
    expect(calc(mon('gengar'), mon('ivysaur'), 'nightshade').min).toBe(50);
    expect(calc(mon('gengar'), mon('ursaring'), 'nightshade').ok).toBe(false);
  });

  it('憤怒門牙：守方現有 HP 的一半', () => {
    const full = calc(mon('raticate'), mon('ivysaur'), 'superfang');
    const defenderHp = full.defenderHp;
    expect(full.min).toBe(Math.floor(defenderHp / 2));

    // 剩一半血的時候，傷害也跟著減半
    const half = calc(mon('raticate'), mon('ivysaur', { hpPercent: 0.5 }), 'superfang');
    expect(half.min).toBe(Math.floor((defenderHp * 0.5) / 2));
  });

  it('打草結：威力只看守方體重', () => {
    const atk = mon('rillaboom');
    // 皮卡丘 6 kg → 威力 20；固拉多 950 kg → 威力 120
    const light = calc(atk, mon('pikachu'), 'grassknot');
    const heavy = calc(atk, mon('groudon'), 'grassknot');
    expect(light.notes.join()).toContain('威力 20');
    expect(heavy.notes.join()).toContain('威力 120');
  });

  it('踢倒：分段門檻正確', () => {
    const atk = mon('machamp');
    const powerOf = (defId: string) => {
      const note = calc(atk, mon(defId), 'lowkick').notes.find((n) => n.includes('威力'));
      return Number(note?.match(/威力 (\d+)/)?.[1]);
    };
    expect(powerOf('pikachu')).toBe(20);       // 6.0 kg   → <10
    expect(powerOf('charizard')).toBe(80);     // 90.5 kg  → 50–99.9
    expect(powerOf('ironhands')).toBe(120);    // 380.7 kg → ≥200
  });

  it('重磅衝撞：威力看攻守體重比', () => {
    // 鐵臂膀 380.7 kg 打皮卡丘 6 kg → 比值 63 倍 → 威力 120
    const crush = calc(mon('ironhands'), mon('pikachu'), 'heavyslam');
    expect(crush.notes.join()).toContain('威力 120');
    // 反過來：皮卡丘打鐵臂膀 → 比值 0.016 → 威力 40
    const weak = calc(mon('pikachu'), mon('ironhands'), 'heavyslam');
    expect(weak.notes.join()).toContain('威力 40');
  });

  it('噴水：威力依攻方剩餘 HP 等比下降', () => {
    const full = calc(mon('kyogre'), mon('ivysaur'), 'waterspout');
    const half = calc(mon('kyogre', { hpPercent: 0.5 }), mon('ivysaur'), 'waterspout');
    const quarter = calc(mon('kyogre', { hpPercent: 0.25 }), mon('ivysaur'), 'waterspout');
    expect(full.notes.join()).toContain('威力 150');
    expect(half.notes.join()).toContain('威力 75');
    expect(quarter.notes.join()).toContain('威力 37');
    expect(half.max).toBeLessThan(full.max);
    expect(quarter.max).toBeLessThan(half.max);
  });
});

describe('4. 連續攻擊招', () => {
  const seed = dex.moves.get('bulletseed')!;

  it('2～5 下的招預設算 3 下', () => {
    expect(planHits(seed, [], FIELD)).toMatchObject({ hits: 3, range: { min: 2, max: 5 } });
  });

  it('可以指定段數，而且會被夾在合法範圍內', () => {
    expect(planHits(seed, [], { ...FIELD, multiHitCount: 5 }).hits).toBe(5);
    expect(planHits(seed, [], { ...FIELD, multiHitCount: 9 }).hits).toBe(5);
    expect(planHits(seed, [], { ...FIELD, multiHitCount: 1 }).hits).toBe(2);
  });

  it('機靈骰子把下限拉到 4', () => {
    const dice = dex.items.get('loadeddice')!.effects;
    expect(planHits(seed, dice, FIELD)).toMatchObject({ hits: 4, range: { min: 4, max: 5 } });
    // 仍然可以自己選 5
    expect(planHits(seed, dice, { ...FIELD, multiHitCount: 5 }).hits).toBe(5);
    // 但選不到 3
    expect(planHits(seed, dice, { ...FIELD, multiHitCount: 3 }).hits).toBe(4);
  });

  it('連續攻擊（特性）直接打滿 5 下', () => {
    const skillLink = dex.abilities.get('skilllink')!.effects;
    expect(planHits(seed, skillLink, FIELD).hits).toBe(5);
  });

  it('總傷害等於單下乘以段數', () => {
    const r = calc(mon('breloom'), mon('ivysaur'), 'bulletseed', { multiHitCount: 4 });
    expect(r.hits).toBe(4);
    expect(r.min).toBe(r.perHit!.min * 4);
    expect(r.max).toBe(r.perHit!.max * 4);
  });

  it('固定 2 下的招不給段數選項', () => {
    const plan = planHits(dex.moves.get('dualwingbeat')!, [], FIELD);
    expect(plan.hits).toBe(2);
    expect(plan.range).toBeUndefined();
  });

  it('三旋擊：三下威力 20/40/60，不是 20×3', () => {
    const plan = planHits(dex.moves.get('tripleaxel')!, [], FIELD);
    expect(plan).toMatchObject({ hits: 3, powerPerHit: [20, 40, 60] });

    const r = calc(mon('cinderace'), mon('ivysaur'), 'tripleaxel');
    expect(r.hits).toBe(3);
    // 若誤算成 20×3，總傷害會剛好等於單下的三倍；遞增威力下必定更高
    expect(r.max).toBeGreaterThan(r.perHit!.max * 3);
  });

  it('三連鑽：三下同威力，總和就是單下的三倍', () => {
    const r = calc(mon('palafin'), mon('ivysaur'), 'tripledive');
    expect(r.hits).toBe(3);
    expect(r.max).toBe(r.perHit!.max * 3);
  });
});


// ===========================================================================
// 特性、道具與太晶化
//
// 期望值一樣是手算的。共用的算式：
//   基礎傷害 = floor(floor(floor(22 × 威力 × 攻擊) / 防禦) / 50) + 2
//   單下傷害 = chain(floor(基礎 × 隨機數 / 100) × 本系) × 相剋 × 最終倍率
//   能力實數 = floor((2 × 種族值 + 個體值) × 50 / 100) + 5     （等級 50、努力值 0）
// 下面每一條都把代進去的數字寫出來，方便日後對帳。
// ===========================================================================

describe('特性：能力倍率', () => {
  // 瑪力露麗 攻擊種族 50 → floor((100+31)×0.5)+5 = 70；大力士 ×2 = 140
  it('大力士把攻擊實數值變成兩倍', () => {
    const plain = calc(mon('azumarill'), mon('snorlax'), 'closecombat');
    const huge = calc(mon('azumarill', { abilityId: 'hugepower' }), mon('snorlax'), 'closecombat');
    expect(plain.attackStat).toBe(70);
    expect(huge.attackStat).toBe(140);
  });

  it('瑜伽之力和大力士是同一個效果', () => {
    const a = calc(mon('azumarill', { abilityId: 'hugepower' }), mon('snorlax'), 'closecombat');
    const b = calc(mon('azumarill', { abilityId: 'purepower' }), mon('snorlax'), 'closecombat');
    expect(b.attackStat).toBe(a.attackStat);
  });

  // 坐騎山羊 防禦種族 62 → floor((124+31)×0.5)+5 = 82；毛皮大衣 ×2 = 164
  it('毛皮大衣把物理防禦變成兩倍', () => {
    expect(calc(mon('snorlax'), mon('gogoat'), 'closecombat').defenseStat).toBe(82);
    expect(
      calc(mon('snorlax'), mon('gogoat', { abilityId: 'furcoat' }), 'closecombat').defenseStat
    ).toBe(164);
  });

  // 雪絨蛾 特防種族 105 → floor((210+31)×0.5)+5 = 110；冰鱗粉 ×2 = 220
  it('冰鱗粉把特殊防禦變成兩倍', () => {
    expect(calc(mon('gallade'), mon('frosmoth'), 'boomburst').defenseStat).toBe(110);
    expect(
      calc(mon('gallade'), mon('frosmoth', { abilityId: 'icescales' }), 'boomburst').defenseStat
    ).toBe(220);
  });

  it('冰鱗粉不影響物理招', () => {
    expect(
      calc(mon('snorlax'), mon('frosmoth', { abilityId: 'icescales' }), 'closecombat').defenseStat
    ).toBe(80);
  });
});

describe('特性：四災', () => {
  // 災禍之劍掛在攻方身上，降的是守方的防禦：水箭龜 120 → floor(120×0.75) = 90
  it('災禍之劍降低守方的物理防禦', () => {
    const r = calc(mon('snorlax', { abilityId: 'swordofruin' }), mon('blastoise'), 'closecombat');
    expect(r.defenseStat).toBe(90);
    // 22×120×130 = 343200 → /90 = 3813 → /50 = 76 → +2 = 78
    expect(r.max).toBe(78);
    expect(r.min).toBe(66); // floor(78×0.85) = 66
  });

  // 災禍之簡掛在守方身上，降的是攻方的攻擊：卡比獸 130 → floor(130×0.75) = 97
  it('災禍之簡降低攻方的攻擊', () => {
    const r = calc(mon('snorlax'), mon('blastoise', { abilityId: 'tabletsofruin' }), 'closecombat');
    expect(r.attackStat).toBe(97);
  });

  it('災禍之玉降低守方的特殊防禦、災禍之鼎降低攻方的特攻', () => {
    // 卡比獸 特防 130 → floor(130×0.75) = 97
    expect(
      calc(mon('clawitzer', { abilityId: 'beadsofruin' }), mon('snorlax'), 'darkpulse').defenseStat
    ).toBe(97);
    // 鋼炮臂蝦 特攻 140 → floor(140×0.75) = 105
    expect(
      calc(mon('clawitzer'), mon('snorlax', { abilityId: 'vesselofruin' }), 'darkpulse').attackStat
    ).toBe(105);
  });

  it('破格無視不了四災', () => {
    const r = calc(
      mon('pinsir', { abilityId: 'moldbreaker' }),
      mon('blastoise', { abilityId: 'tabletsofruin' }),
      'closecombat'
    );
    expect(r.attackStat).toBe(108); // floor(145×0.75)
  });
});

describe('特性：招式加成（算在基礎威力那一段）', () => {
  // 巨鉗螳螂 攻擊 150、水箭龜 防禦 120、電光一閃威力 40、一般打水 ×1 且非本系
  // 無特性：22×40×150 = 132000 → /120 = 1100 → /50 = 22 → +2 = 24
  // 技術高手：威力 40 → pokeRound(40×6144/4096) = 60
  //           22×60×150 = 198000 → /120 = 1650 → /50 = 33 → +2 = 35
  it('技術高手讓威力 60 以下的招 ×1.5', () => {
    expect(calc(mon('scizor'), mon('blastoise'), 'quickattack').max).toBe(24);
    const t = calc(mon('scizor', { abilityId: 'technician' }), mon('blastoise'), 'quickattack');
    expect(t.max).toBe(35);
    expect(t.min).toBe(29); // floor(35×0.85) = 29
  });

  it('技術高手碰到威力超過 60 的招不發動', () => {
    // 22×120×150 = 396000 → /120 = 3300 → /50 = 66 → +2 = 68
    expect(calc(mon('scizor'), mon('blastoise'), 'closecombat').max).toBe(68);
    expect(
      calc(mon('scizor', { abilityId: 'technician' }), mon('blastoise'), 'closecombat').max
    ).toBe(68);
  });

  // 硬爪 ×1.3 → 4096 進位後是 5325：pokeRound(120×5325/4096) = pokeRound(156.006) = 156
  // 22×156×130 = 446160 → /120 = 3718 → /50 = 74 → +2 = 76
  it('硬爪讓接觸招 ×1.3', () => {
    expect(calc(mon('snorlax'), mon('blastoise'), 'closecombat').max).toBe(59);
    const t = calc(mon('snorlax', { abilityId: 'toughclaws' }), mon('blastoise'), 'closecombat');
    expect(t.max).toBe(76);
    expect(t.min).toBe(64); // floor(76×0.85) = 64
  });

  it('硬爪碰到非接觸招不發動', () => {
    // 岩崩沒有接觸旗標
    const plain = calc(mon('pinsir'), mon('blastoise'), 'rockslide');
    const claws = calc(mon('pinsir', { abilityId: 'toughclaws' }), mon('blastoise'), 'rockslide');
    expect(claws.max).toBe(plain.max);
  });

  // 鐵拳 ×1.2 → 4915：pokeRound(75×4915/4096) = pokeRound(90.001) = 90
  // 22×90×140 = 277200 → /85 = 3261 → /50 = 65 → +2 = 67
  it('鐵拳讓拳類招 ×1.2', () => {
    expect(calc(mon('hariyama'), mon('snorlax'), 'firepunch').max).toBe(56);
    const t = calc(mon('hariyama', { abilityId: 'ironfist' }), mon('snorlax'), 'firepunch');
    expect(t.max).toBe(67);
    expect(t.min).toBe(56); // floor(67×0.85) = 56
  });

  // 強行 ×1.3：pokeRound(75×5325/4096) = pokeRound(97.504) = 98（這裡會進位）
  // 22×98×122 = 263032 → /85 = 3094 → /50 = 61 → +2 = 63
  it('強行讓有附加效果的招 ×1.3', () => {
    expect(calc(mon('nidoking'), mon('snorlax'), 'firepunch').max).toBe(49);
    const t = calc(mon('nidoking', { abilityId: 'sheerforce' }), mon('snorlax'), 'firepunch');
    expect(t.max).toBe(63);
    expect(t.min).toBe(53); // floor(63×0.85) = 53
  });

  it('強行碰到沒有附加效果的招不發動', () => {
    const plain = calc(mon('gallade'), mon('snorlax'), 'leafblade');
    const sf = calc(mon('gallade', { abilityId: 'sheerforce' }), mon('snorlax'), 'leafblade');
    expect(sf.max).toBe(plain.max);
  });

  it('近身戰的「自身能力下降」不是附加效果，強行不加成', () => {
    // 上游把它記成 effect_chance = 100，資料管線必須把這種排除掉
    expect(dex.moves.get('closecombat')?.hasSecondary).toBeUndefined();
    const plain = calc(mon('nidoking'), mon('snorlax'), 'closecombat');
    const sf = calc(mon('nidoking', { abilityId: 'sheerforce' }), mon('snorlax'), 'closecombat');
    expect(sf.max).toBe(plain.max);
  });

  // 超級發射器 ×1.5：pokeRound(80×6144/4096) = 120
  // 22×120×140 = 369600 → /130 = 2843 → /50 = 56 → +2 = 58
  it('超級發射器讓波動招 ×1.5', () => {
    expect(calc(mon('clawitzer'), mon('snorlax'), 'darkpulse').max).toBe(39);
    const t = calc(mon('clawitzer', { abilityId: 'megalauncher' }), mon('snorlax'), 'darkpulse');
    expect(t.max).toBe(58);
    expect(t.min).toBe(49); // floor(58×0.85) = 49
  });

  // 鋒銳 ×1.5：pokeRound(90×6144/4096) = 135
  // 22×135×145 = 430650 → /85 = 5066 → /50 = 101 → +2 = 103
  it('鋒銳讓切割招 ×1.5（切割旗標由人工表補）', () => {
    expect(dex.moves.get('leafblade')?.flags).toContain('slicing');
    expect(calc(mon('gallade'), mon('snorlax'), 'leafblade').max).toBe(69);
    const t = calc(mon('gallade', { abilityId: 'sharpness' }), mon('snorlax'), 'leafblade');
    expect(t.max).toBe(103);
    expect(t.min).toBe(87); // floor(103×0.85) = 87
  });

  // 龐克搖滾 ×1.3：pokeRound(140×5325/4096) = pokeRound(182.007) = 182
  // 22×182×134 = 536536 → /130 = 4127 → /50 = 82 → +2 = 84
  it('龐克搖滾讓聲音招 ×1.3', () => {
    expect(calc(mon('toxtricity'), mon('snorlax'), 'boomburst').max).toBe(65);
    const t = calc(mon('toxtricity', { abilityId: 'punkrock' }), mon('snorlax'), 'boomburst');
    expect(t.max).toBe(84);
    expect(t.min).toBe(71); // floor(84×0.85) = 71
  });

  // 守方的龐克搖滾：22×140×85 = 261800 → /90 = 2908 → /50 = 58 → +2 = 60
  // 最終倍率 0.5：pokeRound(60×0.5) = 30、pokeRound(51×0.5) = 25
  it('龐克搖滾挨到聲音招時傷害減半', () => {
    expect(calc(mon('gallade'), mon('toxtricity'), 'boomburst').max).toBe(60);
    const t = calc(mon('gallade'), mon('toxtricity', { abilityId: 'punkrock' }), 'boomburst');
    expect(t.max).toBe(30);
    expect(t.min).toBe(25);
  });

  it('資料管線有把旗標寫進快照', () => {
    expect(dex.moves.get('firepunch')?.flags).toEqual(['contact', 'punch']);
    expect(dex.moves.get('darkpulse')?.flags).toEqual(['pulse']);
    expect(dex.moves.get('boomburst')?.flags).toEqual(['sound']);
    expect(dex.moves.get('crunch')?.flags).toContain('bite');
    expect(dex.moves.get('rockslide')?.flags ?? []).not.toContain('contact');
  });
});

describe('特性：減傷與破格', () => {
  // 凱羅斯 攻擊 145、快龍 防禦 115、岩崩 75、岩石打龍/飛行 = 2 倍
  // 22×75×145 = 239250 → /115 = 2080 → /50 = 41 → +2 = 43
  // 滿血多重鱗片：floor(43×2) = 86 → pokeRound(86×0.5) = 43
  it('多重鱗片在滿血時把傷害減半', () => {
    const plain = calc(mon('pinsir'), mon('dragonite'), 'rockslide');
    expect(plain.max).toBe(86);
    const ms = calc(mon('pinsir'), mon('dragonite', { abilityId: 'multiscale' }), 'rockslide');
    expect(ms.max).toBe(43);
    expect(ms.min).toBe(36); // floor(43×0.85) = 36 → ×2 = 72 → pokeRound(36) = 36
  });

  it('多重鱗片不是滿血就不發動', () => {
    const r = calc(
      mon('pinsir'),
      mon('dragonite', { abilityId: 'multiscale', hpPercent: 0.99 }),
      'rockslide'
    );
    expect(r.max).toBe(86);
  });

  it('破格無視多重鱗片', () => {
    const r = calc(
      mon('pinsir', { abilityId: 'moldbreaker' }),
      mon('dragonite', { abilityId: 'multiscale' }),
      'rockslide'
    );
    expect(r.max).toBe(86);
    expect(r.notes.join()).toContain('無視守方特性');
  });

  // 露奈雅拉 防禦 109：22×75×145 = 239250 → /109 = 2194 → /50 = 43 → +2 = 45
  it('破格無視不了幻影防守', () => {
    expect(calc(mon('pinsir'), mon('lunala'), 'rockslide').max).toBe(45);
    const r = calc(
      mon('pinsir', { abilityId: 'moldbreaker' }),
      mon('lunala', { abilityId: 'shadowshield' }),
      'rockslide'
    );
    expect(r.max).toBe(22); // pokeRound(45×0.5) = 22
    expect(r.min).toBe(19); // floor(45×0.85) = 38 → pokeRound(19) = 19
  });

  // 厚脂肪砍的是攻方的攻擊實數值：140 → floor(140×0.5) = 70
  // 22×75×70 = 115500 → /85 = 1358 → /50 = 27 → +2 = 29
  it('厚脂肪把火、冰招的攻擊砍半', () => {
    const r = calc(mon('hariyama'), mon('snorlax', { abilityId: 'thickfat' }), 'firepunch');
    expect(r.attackStat).toBe(70);
    expect(r.max).toBe(29);
    expect(r.min).toBe(24); // floor(29×0.85) = 24
  });

  it('厚脂肪對其他屬性沒有作用', () => {
    const r = calc(mon('hariyama'), mon('snorlax', { abilityId: 'thickfat' }), 'closecombat');
    expect(r.attackStat).toBe(140);
  });

  // 火焰拳打巨鉗螳螂：蟲 2 × 鋼 2 = 4 倍
  // 22×75×140 = 231000 → /120 = 1925 → /50 = 38 → +2 = 40 → ×4 = 160
  it('堅硬岩石只在效果絕佳時減傷 ×0.75', () => {
    expect(calc(mon('hariyama'), mon('scizor'), 'firepunch').max).toBe(160);
    expect(
      calc(mon('hariyama'), mon('scizor', { abilityId: 'solidrock' }), 'firepunch').max
    ).toBe(120); // pokeRound(160×0.75)
    // 一般倍率的招不減
    const plain = calc(mon('snorlax'), mon('scizor'), 'closecombat');
    const rock = calc(mon('snorlax'), mon('scizor', { abilityId: 'solidrock' }), 'closecombat');
    expect(rock.max).toBe(plain.max);
  });
});

describe('特性：威嚇', () => {
  // 卡比獸 攻擊 130，威嚇 −1 階 → floor(130 × 2/3) = 86
  // 22×120×86 = 227040 → /100 = 2270 → /50 = 45 → +2 = 47
  it('威嚇把攻方的攻擊降一階並算進傷害', () => {
    expect(calc(mon('snorlax'), mon('arcanine'), 'closecombat').max).toBe(70);
    const r = calc(mon('snorlax'), mon('arcanine', { abilityId: 'intimidate' }), 'closecombat');
    expect(r.attackStat).toBe(86);
    expect(r.max).toBe(47);
    expect(r.min).toBe(39); // floor(47×0.85) = 39
    expect(r.notes.join()).toContain('降了 1 階');
  });

  it('威嚇和自己調的能力階級會疊加', () => {
    // +1 階和威嚇的 −1 階抵銷，回到原本的 130
    const r = calc(
      mon('snorlax', { boosts: { hp: 0, atk: 1, def: 0, spa: 0, spd: 0, spe: 0 } }),
      mon('arcanine', { abilityId: 'intimidate' }),
      'closecombat'
    );
    expect(r.attackStat).toBe(130);
  });

  it('威嚇不影響特攻招', () => {
    const plain = calc(mon('clawitzer'), mon('arcanine'), 'darkpulse');
    const intim = calc(mon('clawitzer'), mon('arcanine', { abilityId: 'intimidate' }), 'darkpulse');
    expect(intim.attackStat).toBe(plain.attackStat);
  });
});

describe('太晶化與適應力', () => {
  // 鐵螯龍蝦 攻擊 140、卡比獸 防禦 85、蟹鉗錘 100、水打一般 ×1
  // 22×100×140 = 308000 → /85 = 3623 → /50 = 72 → +2 = 74
  const base = () => calc(mon('crawdaunt'), mon('snorlax'), 'crabhammer');

  it('一般本系是 1.5 倍', () => {
    const r = base();
    expect(r.max).toBe(111); // pokeRound(74×1.5)
    expect(r.min).toBe(93); // floor(74×0.85) = 62 → pokeRound(93)
  });

  it('適應力把本系拉到 2 倍', () => {
    const r = calc(mon('crawdaunt', { abilityId: 'adaptability' }), mon('snorlax'), 'crabhammer');
    expect(r.max).toBe(148);
    expect(r.min).toBe(124);
  });

  it('太晶成原本就有的屬性是 2 倍', () => {
    const r = calc(
      mon('crawdaunt', { teraActive: true, teraType: 'water' }), mon('snorlax'), 'crabhammer'
    );
    expect(r.max).toBe(148);
    expect(r.min).toBe(124);
  });

  it('太晶 + 適應力是 2.25 倍', () => {
    const r = calc(
      mon('crawdaunt', { abilityId: 'adaptability', teraActive: true, teraType: 'water' }),
      mon('snorlax'), 'crabhammer'
    );
    expect(r.max).toBe(166); // pokeRound(74×2.25) = pokeRound(166.5) = 166
    expect(r.min).toBe(139); // pokeRound(62×2.25) = pokeRound(139.5) = 139
  });

  it('太晶成新屬性時，原本屬性的招掉回 1.5 倍', () => {
    const r = calc(
      mon('crawdaunt', { teraActive: true, teraType: 'fire' }), mon('snorlax'), 'crabhammer'
    );
    expect(r.max).toBe(111);
  });

  it('守方太晶後，相剋表看的是太晶屬性', () => {
    expect(calc(mon('pinsir'), mon('dragonite'), 'rockslide').effectiveness).toBe(2);
    const r = calc(
      mon('pinsir'), mon('dragonite', { teraActive: true, teraType: 'steel' }), 'rockslide'
    );
    expect(r.effectiveness).toBe(0.5);
  });

  it('星晶不換防禦屬性', () => {
    const r = calc(
      mon('pinsir'), mon('dragonite', { teraActive: true, teraType: 'stellar' }), 'rockslide'
    );
    expect(r.effectiveness).toBe(2);
    expect(r.max).toBe(86);
  });

  it('星晶讓原本就有的屬性照 2 倍算', () => {
    const r = calc(
      mon('crawdaunt', { teraActive: true, teraType: 'stellar' }), mon('snorlax'), 'crabhammer'
    );
    expect(r.max).toBe(148);
    expect(r.min).toBe(124);
  });

  // 近身戰：22×120×140 = 369600 → /85 = 4348 → /50 = 86 → +2 = 88，格鬥打一般 ×2
  it('星晶讓非本系招也有 1.2 倍', () => {
    expect(calc(mon('crawdaunt'), mon('snorlax'), 'closecombat').max).toBe(176); // 88×2
    const r = calc(
      mon('crawdaunt', { teraActive: true, teraType: 'stellar' }), mon('snorlax'), 'closecombat'
    );
    expect(r.max).toBe(212); // pokeRound(88×1.2) = 106 → ×2 = 212
    expect(r.min).toBe(178); // floor(88×0.85) = 74 → pokeRound(88.8) = 89 → ×2 = 178
  });

  it('星晶 + 適應力對非本系招沒有額外加成', () => {
    const a = calc(
      mon('crawdaunt', { teraActive: true, teraType: 'stellar' }), mon('snorlax'), 'closecombat'
    );
    const b = calc(
      mon('crawdaunt', { abilityId: 'adaptability', teraActive: true, teraType: 'stellar' }),
      mon('snorlax'), 'closecombat'
    );
    expect(b.max).toBe(a.max);
  });
});

describe('道具：屬性強化與半減果', () => {
  it('全 18 種屬性強化道具都在快照裡，而且都是 ×1.2', () => {
    const boosters = [...dex.items.values()].filter((i) =>
      i.effects.some((e) => e.type === 'typeMultiplier')
    );
    expect(boosters).toHaveLength(18);
    const types = new Set(
      boosters.map((i) => i.effects.find((e) => e.type === 'typeMultiplier')!.moveType)
    );
    expect(types.size).toBe(18);
    for (const i of boosters) {
      expect(i.effects.find((e) => e.type === 'typeMultiplier')!.value).toBe(1.2);
    }
  });

  it('全 18 種半減果都在快照裡', () => {
    const berries = [...dex.items.values()].filter((i) =>
      i.effects.some((e) => e.type === 'typeDamageTakenMultiplier')
    );
    expect(berries).toHaveLength(18);
  });

  // 火焰拳打巨鉗螳螂 4 倍 = 160；巧可果再 ×0.5
  it('巧可果在被火屬性打到效果絕佳時減半', () => {
    const r = calc(mon('hariyama'), mon('scizor', { itemId: 'occaberry' }), 'firepunch');
    expect(r.max).toBe(80);
    expect(r.min).toBe(68); // 136 → pokeRound(68)
  });

  it('不是效果絕佳時半減果不發動', () => {
    // 火打水是 0.5 倍：22×75×140 = 231000 → /120 = 1925 → /50 = 38 → +2 = 40 → floor(40×0.5) = 20
    const plain = calc(mon('hariyama'), mon('blastoise'), 'firepunch');
    const berry = calc(mon('hariyama'), mon('blastoise', { itemId: 'occaberry' }), 'firepunch');
    expect(plain.max).toBe(20);
    expect(berry.max).toBe(20);
  });

  // 燈漿果不看效果絕佳：一般屬性打誰都不會是效果絕佳，加了條件就永遠不發動
  it('燈漿果不管倍率都讓一般招減半', () => {
    // 22×140×85 = 261800 → /125 = 2094 → /50 = 41 → +2 = 43
    expect(calc(mon('gallade'), mon('blastoise'), 'boomburst').max).toBe(43);
    const r = calc(mon('gallade'), mon('blastoise', { itemId: 'chilanberry' }), 'boomburst');
    expect(r.max).toBe(21); // pokeRound(43×0.5) = 21
    expect(r.min).toBe(18); // floor(43×0.85) = 36 → pokeRound(18) = 18
  });

  it('機靈骰子用的是上游的官方譯名', () => {
    expect(dex.items.get('loadeddice')?.name.zhHant).toBe('老千骰子');
  });
});

describe('道具：打不落與持有者限制', () => {
  it('超級石、面具、朽劍朽盾都標了 unknockable', () => {
    for (const id of ['wellspringmask', 'hearthflamemask', 'cornerstonemask', 'rustedsword']) {
      expect(dex.items.get(id)?.unknockable).toBe(true);
    }
    expect(dex.items.get('lifeorb')?.unknockable).toBeUndefined();
  });

  // 拍落威力 65。守方拿生命寶珠 → pokeRound(65×1.5) = 97
  // 22×97×130 = 277420 → /104 = 2667 → /50 = 53 → +2 = 55
  it('守方拿一般道具時拍落有 ×1.5', () => {
    const r = calc(
      mon('snorlax'), mon('ogerponwellspringmask', { itemId: 'lifeorb' }), 'knockoff'
    );
    expect(r.max).toBe(55);
    expect(r.min).toBe(46); // floor(55×0.85) = 46
  });

  // 面具打不落 → 威力維持 65
  // 22×65×130 = 185900 → /104 = 1787 → /50 = 35 → +2 = 37
  it('守方拿打不落的道具時拍落沒有加成', () => {
    const r = calc(
      mon('snorlax'), mon('ogerponwellspringmask', { itemId: 'wellspringmask' }), 'knockoff'
    );
    expect(r.max).toBe(37);
    expect(r.notes.join()).toContain('打不落');
  });

  // 面具只對厄鬼椪有效：22×120×140 = 369600 → /120 = 3080 → /50 = 61 → +2 = 63
  // 再 ×1.2 → pokeRound(75.6) = 76
  it('面具給厄鬼椪拿才有 ×1.2', () => {
    const plain = calc(mon('ogerponwellspringmask'), mon('blastoise'), 'closecombat');
    expect(plain.max).toBe(63);
    const held = calc(
      mon('ogerponwellspringmask', { itemId: 'wellspringmask' }), mon('blastoise'), 'closecombat'
    );
    expect(held.max).toBe(76);
    expect(held.min).toBe(64); // floor(63×0.85) = 53 → pokeRound(63.6) = 64
  });

  it('面具給別人拿等於沒拿，而且會講出來', () => {
    const r = calc(mon('snorlax', { itemId: 'wellspringmask' }), mon('blastoise'), 'closecombat');
    expect(r.max).toBe(59); // 和沒拿道具一樣
    expect(r.notes.join()).toContain('只對特定寶可夢有效');
  });
});


// ===========================================================================
// 天氣與場地
//
// 天氣倍率算在「基礎傷害」那一段（擴散之後、急所之前），
// 場地倍率算在最終倍率，所以兩者的取整位置不同 —— 下面的算式都寫出來了。
// ===========================================================================

describe('天氣：防禦加成', () => {
  // 班基拉斯 特防 120 →沙暴中 floor(120×1.5) = 180
  // 鋼炮臂蝦 特攻 140、惡之波動 80、惡打岩石/惡 = 0.5 倍
  it('沙暴讓岩石屬性的特防 ×1.5', () => {
    const plain = calc(mon('clawitzer'), mon('tyranitar'), 'darkpulse');
    expect(plain.defenseStat).toBe(120);
    expect(plain.max).toBe(21); // 22×80×140=246400 → /120=2053 → /50=41 → +2=43 → ×0.5

    const sand = calc(mon('clawitzer'), mon('tyranitar'), 'darkpulse', { weather: 'sand' });
    expect(sand.defenseStat).toBe(180);
    expect(sand.max).toBe(14); // /180=1368 → /50=27 → +2=29 → ×0.5
    expect(sand.min).toBe(12); // floor(29×0.85)=24 → ×0.5
  });

  // 暴雪王 防禦 95 → 雪中 floor(95×1.5) = 142
  it('雪讓冰屬性的防禦 ×1.5', () => {
    const plain = calc(mon('snorlax'), mon('abomasnow'), 'closecombat');
    expect(plain.defenseStat).toBe(95);
    expect(plain.max).toBe(148); // 343200/95=3612 → /50=72 → +2=74 → ×2

    const snow = calc(mon('snorlax'), mon('abomasnow'), 'closecombat', { weather: 'snow' });
    expect(snow.defenseStat).toBe(142);
    expect(snow.max).toBe(100); // 343200/142=2416 → /50=48 → +2=50 → ×2
    expect(snow.min).toBe(84); // floor(50×0.85)=42 → ×2
  });

  it('沙暴只加特防、雪只加防禦', () => {
    // 沙暴不會動到物理防禦
    expect(calc(mon('snorlax'), mon('tyranitar'), 'closecombat', { weather: 'sand' }).defenseStat)
      .toBe(calc(mon('snorlax'), mon('tyranitar'), 'closecombat').defenseStat);
    // 雪不會動到特防
    expect(calc(mon('clawitzer'), mon('abomasnow'), 'darkpulse', { weather: 'snow' }).defenseStat)
      .toBe(calc(mon('clawitzer'), mon('abomasnow'), 'darkpulse').defenseStat);
  });

  it('太晶之後的屬性也算數', () => {
    // 卡比獸太晶成岩石，在沙暴裡一樣吃得到特防加成：130 → floor(130×1.5) = 195
    const r = calc(
      mon('clawitzer'),
      mon('snorlax', { teraActive: true, teraType: 'rock' }),
      'darkpulse',
      { weather: 'sand' }
    );
    expect(r.defenseStat).toBe(195);
  });
});

describe('天氣：殘傷', () => {
  it('沙暴每回合扣 1/16，岩石／地面／鋼免疫', () => {
    // 卡比獸 HP 235 → floor(235/16) = 14
    expect(calc(mon('clawitzer'), mon('snorlax'), 'darkpulse', { weather: 'sand' }).defenderResidual)
      .toBe(14);
    // 班基拉斯是岩石
    expect(calc(mon('clawitzer'), mon('tyranitar'), 'darkpulse', { weather: 'sand' }).defenderResidual)
      .toBe(0);
    // 烈咬陸鯊是地面
    expect(calc(mon('clawitzer'), mon('garchomp'), 'darkpulse', { weather: 'sand' }).defenderResidual)
      .toBe(0);
  });

  it('第九世代的雪不造成殘傷', () => {
    expect(calc(mon('clawitzer'), mon('snorlax'), 'darkpulse', { weather: 'snow' }).defenderResidual)
      .toBe(0);
  });

  it('特性可以免疫沙暴的殘傷', () => {
    const r = calc(
      mon('clawitzer'), mon('snorlax', { abilityId: 'magicguard' }), 'darkpulse', { weather: 'sand' }
    );
    expect(r.defenderResidual).toBe(0);
  });

  it('青草場地每回合回復 1/16（負值代表回血）', () => {
    expect(calc(mon('clawitzer'), mon('snorlax'), 'darkpulse', { terrain: 'grassy' }).defenderResidual)
      .toBe(-14);
    // 沒有接地就不會回
    expect(calc(mon('clawitzer'), mon('pelipper'), 'darkpulse', { terrain: 'grassy' }).defenderResidual)
      .toBe(0);
  });
});

describe('天氣：無關天氣／氣閘', () => {
  // 鐵掌力霸王 攻擊 140、火焰拳 75、卡比獸 防禦 85
  // 基礎 56，大晴天再 ×1.5 → pokeRound(84) = 84
  it('大晴天讓火招 ×1.5', () => {
    expect(calc(mon('hariyama'), mon('snorlax'), 'firepunch').max).toBe(56);
    const sun = calc(mon('hariyama'), mon('snorlax'), 'firepunch', { weather: 'sun' });
    expect(sun.max).toBe(84);
    expect(sun.min).toBe(71); // floor(84×0.85) = 71
  });

  it('守方的無關天氣讓天氣整個失效', () => {
    const r = calc(
      mon('hariyama'), mon('snorlax', { abilityId: 'cloudnine' }), 'firepunch', { weather: 'sun' }
    );
    expect(r.max).toBe(56);
    expect(r.notes.join()).toContain('天氣效果消失');
  });

  it('攻方的氣閘一樣有效，而且連沙暴的防禦加成也一起沒了', () => {
    const r = calc(
      mon('clawitzer', { abilityId: 'airlock' }), mon('tyranitar'), 'darkpulse', { weather: 'sand' }
    );
    expect(r.defenseStat).toBe(120);
    expect(r.defenderResidual).toBe(0);
  });
});

describe('場地：接地判斷', () => {
  // 鋼炮臂蝦 特攻 140、十萬伏特 90、卡比獸 特防 130
  // 22×90×140 = 277200 → /130 = 2132 → /50 = 42 → +2 = 44
  it('電氣場地讓接地攻方的電招 ×1.3', () => {
    expect(calc(mon('clawitzer'), mon('snorlax'), 'thunderbolt').max).toBe(44);
    const t = calc(mon('clawitzer'), mon('snorlax'), 'thunderbolt', { terrain: 'electric' });
    expect(t.max).toBe(57); // pokeRound(44×1.3)
    expect(t.min).toBe(48); // floor(44×0.85)=37 → pokeRound(48.1)=48
  });

  // 大嘴鷗 特攻 115：22×90×115 = 227700 → /130 = 1751 → /50 = 35 → +2 = 37
  it('飛行屬性的攻方沒有接地，吃不到場地加成', () => {
    const plain = calc(mon('pelipper'), mon('snorlax'), 'thunderbolt');
    expect(plain.max).toBe(37);
    const t = calc(mon('pelipper'), mon('snorlax'), 'thunderbolt', { terrain: 'electric' });
    expect(t.max).toBe(37);
    expect(t.notes.join()).toContain('沒有接地');
  });

  it('飄浮特性也算沒有接地', () => {
    const t = calc(
      mon('clawitzer', { abilityId: 'levitate' }), mon('snorlax'), 'thunderbolt',
      { terrain: 'electric' }
    );
    expect(t.max).toBe(44);
  });

  it('太晶成飛行會變成沒有接地', () => {
    const t = calc(
      mon('clawitzer', { teraActive: true, teraType: 'flying' }), mon('snorlax'), 'thunderbolt',
      { terrain: 'electric' }
    );
    expect(t.notes.join()).toContain('沒有接地');
  });

  // 凱羅斯 攻擊 145、龍之爪 80、烈咬陸鯊／快龍 防禦都是 115，龍打龍都是 2 倍
  // 22×80×145 = 255200 → /115 = 2219 → /50 = 44 → +2 = 46 → ×2 = 92
  it('薄霧場地看「守方」接不接地', () => {
    expect(calc(mon('pinsir'), mon('garchomp'), 'dragonclaw').max).toBe(92);
    expect(calc(mon('pinsir'), mon('dragonite'), 'dragonclaw').max).toBe(92);

    // 烈咬陸鯊是地面，接地 → 龍招減半
    const grounded = calc(mon('pinsir'), mon('garchomp'), 'dragonclaw', { terrain: 'misty' });
    expect(grounded.max).toBe(46); // pokeRound(92×0.5)
    expect(grounded.min).toBe(39); // floor(46×0.85)=39 → ×2=78 → pokeRound(39)

    // 快龍是飛行，不接地 → 不減
    const flying = calc(mon('pinsir'), mon('dragonite'), 'dragonclaw', { terrain: 'misty' });
    expect(flying.max).toBe(92);
  });

  it('氣球也讓守方變成沒有接地', () => {
    const r = calc(
      mon('pinsir'), mon('garchomp', { itemId: 'airballoon' }), 'dragonclaw', { terrain: 'misty' }
    );
    expect(r.max).toBe(92);
  });
});

describe('場地：招式反應', () => {
  // 凱羅斯 攻擊 145、地震 100、卡比獸 防禦 85
  // 22×100×145 = 319000 → /85 = 3752 → /50 = 75 → +2 = 77
  it('青草場地讓地震對接地目標減半', () => {
    expect(calc(mon('pinsir'), mon('snorlax'), 'earthquake').max).toBe(77);
    const g = calc(mon('pinsir'), mon('snorlax'), 'earthquake', { terrain: 'grassy' });
    expect(g.max).toBe(38); // pokeRound(77×0.5) = 38
    expect(g.min).toBe(32); // floor(77×0.85)=65 → pokeRound(32.5)=32
  });

  it('青草場地不會順便加成地震（它只加草招）', () => {
    const g = calc(mon('pinsir'), mon('snorlax'), 'earthquake', { terrain: 'grassy' });
    expect(g.notes.join()).not.toContain('威力 ×1.3');
  });

  // 艾路雷朵 特攻 85、廣域戰力 80、卡比獸 特防 130、超能力本系 1.5
  // 無場地：22×80×85 = 149600 → /130 = 1150 → /50 = 23 → +2 = 25 → ×1.5 = 37
  // 精神場地：威力 pokeRound(80×6144/4096) = 120，最終再 ×1.3
  //           22×120×85 = 224400 → /130 = 1726 → /50 = 34 → +2 = 36
  //           ×1.5 = 54 → ×1.3 = pokeRound(70.2) = 70
  it('廣域戰力在精神場地威力 ×1.5（場地本身的 ×1.3 另外算）', () => {
    expect(calc(mon('gallade'), mon('snorlax'), 'expandingforce').max).toBe(37);
    const t = calc(mon('gallade'), mon('snorlax'), 'expandingforce', { terrain: 'psychic' });
    expect(t.max).toBe(70);
    expect(t.min).toBe(58); // floor(36×0.85)=30 → ×1.5=45 → pokeRound(58.5)=58
  });

  // 電力上升：目標也要接地才有 ×2
  // 卡比獸接地：威力 140 → 22×140×140 = 431200 → /130 = 3316 → /50 = 66 → +2 = 68 → ×1.3
  it('電力上升要目標也接地才加倍', () => {
    const grounded = calc(mon('clawitzer'), mon('snorlax'), 'risingvoltage', { terrain: 'electric' });
    expect(grounded.max).toBe(88); // pokeRound(68×1.3)
    expect(grounded.min).toBe(74); // floor(68×0.85)=57 → pokeRound(74.1)=74

    // 大嘴鷗是飛行：沒有 ×2，但攻方自己接地，場地的 ×1.3 照樣有
    // 22×70×140 = 215600 → /90 = 2395 → /50 = 47 → +2 = 49 → 電打水/飛行 = 4 倍
    const flying = calc(mon('clawitzer'), mon('pelipper'), 'risingvoltage', { terrain: 'electric' });
    expect(flying.max).toBe(255); // 49×4 = 196 → pokeRound(196×1.3) = 255
    expect(flying.notes.join()).toContain('守方沒有接地');
  });
});

describe('天氣：招式反應', () => {
  // 坐騎山羊 特攻 117、日光束 120、卡比獸 特防 130、草本系 1.5
  // 22×120×117 = 308880 → /130 = 2376 → /50 = 47 → +2 = 49 → ×1.5 = pokeRound(73.5) = 73
  it('日光束在雨、沙、雪裡威力減半', () => {
    expect(calc(mon('gogoat'), mon('snorlax'), 'solarbeam').max).toBe(73);
    // 威力 pokeRound(120×2048/4096) = 60
    // 22×60×117 = 154440 → /130 = 1188 → /50 = 23 → +2 = 25 → ×1.5 = 37
    for (const weather of ['rain', 'sand', 'snow'] as const) {
      expect(calc(mon('gogoat'), mon('snorlax'), 'solarbeam', { weather }).max).toBe(37);
    }
  });

  it('日光束在大晴天不減（那是它的主場）', () => {
    expect(calc(mon('gogoat'), mon('snorlax'), 'solarbeam', { weather: 'sun' }).max).toBe(73);
  });

  // 鋼炮臂蝦 特攻 140、卡比獸 特防 130、水本系 1.5
  // 衝浪 90：22×90×140 = 277200 → /130 = 2132 → /50 = 42 → +2 = 44
  //          大晴天 ×0.5 → pokeRound(22) = 22 → ×1.5 = 33
  it('一般水招在大晴天減半', () => {
    expect(calc(mon('clawitzer'), mon('snorlax'), 'surf').max).toBe(66); // 44 → ×1.5 = 66
    expect(calc(mon('clawitzer'), mon('snorlax'), 'surf', { weather: 'sun' }).max).toBe(33);
  });

  // 水蒸氣 80：22×80×140 = 246400 → /130 = 1895 → /50 = 37 → +2 = 39
  //            大晴天不減反增 ×1.5 → pokeRound(58.5) = 58 → ×1.5 = 87
  it('水蒸氣在大晴天不減反增', () => {
    expect(calc(mon('clawitzer'), mon('snorlax'), 'hydrosteam').max).toBe(58); // 39 → ×1.5
    const sun = calc(mon('clawitzer'), mon('snorlax'), 'hydrosteam', { weather: 'sun' });
    expect(sun.max).toBe(87);
    expect(sun.min).toBe(73); // floor(58×0.85)=49 → pokeRound(73.5)=73
    expect(sun.notes.join()).toContain('不減反增');
  });
});

// ===========================================================================
// Champions 賽制 M-D
// ===========================================================================

describe('Champions 賽制 M-D', () => {
  const champData: RegulationData = JSON.parse(
    readFileSync(
      join(__dirname, '..', '..', 'public', 'data', 'reg', 'champions-reg-m-d.json'), 'utf8'
    )
  );
  const champ = buildDex(champData);

  it('賽制本身的資訊對得上官方頁面', () => {
    expect(champData.name).toContain('M-D');
    expect(champData.startsAt).toBe('2026-12-02');
    expect(champData.endsAt).toBe('2027-03-03');
    // 超級進化是 Champions 的招牌，太晶還沒實裝
    expect(champData.gimmicks.mega).toBe(true);
    expect(champData.gimmicks.tera).toBe(false);
    expect(champData.mechanics.tera.enabled).toBe(false);
  });

  it('可用寶可夢是 roster 的 286 筆加上它們的超級進化', () => {
    expect(champData.pokemon).toHaveLength(373);
    expect(champData.pokemon.filter((p) => p.mega)).toHaveLength(87);
  });

  it('M-D 新增的四個超級進化都在', () => {
    for (const id of ['latiasmega', 'latiosmega', 'heatranmega', 'tatsugiricurlymega']) {
      expect(champ.species.get(id), id).toBeDefined();
    }
  });

  it('M-D 新增的寶可夢都在', () => {
    for (const id of [
      'grumpig', 'flygon', 'zangoose', 'seviper', 'kecleon', 'regirock', 'regice', 'registeel',
      'latias', 'latios', 'porygonz', 'heatran', 'regigigas', 'cryogonal', 'cobalion',
      'terrakion', 'virizion', 'regieleki', 'regidrago', 'grafaiai', 'flamigo', 'dondozo',
      'tatsugiri',
    ]) {
      expect(champ.species.get(id), id).toBeDefined();
    }
  });

  it('不在 roster 上的不會混進來', () => {
    // 超夢、代歐奇希斯系的超級進化：基礎種族不在 roster，連帶排除
    for (const id of ['mewtwomegax', 'rayquazamega', 'dianciemega']) {
      expect(champ.species.get(id), id).toBeUndefined();
    }
    // 本傳的悖謬寶可夢沒有進 Champions
    for (const id of ['fluttermane', 'ironhands', 'roaringmoon']) {
      expect(champ.species.get(id), id).toBeUndefined();
    }
  });

  it('有實際差異的型態分開留著', () => {
    for (const id of [
      'taurospaldeacombatbreed', 'taurospaldeablazebreed', 'taurospaldeaaquabreed',
      'rotomheat', 'rotomwash', 'lycanrocmidnight', 'lycanrocdusk',
      'indeedeefemale', 'gourgeistsuper', 'toxtricitylowkey',
    ]) {
      expect(champ.species.get(id), id).toBeDefined();
    }
  });

  it('不給學習表 —— 本傳的招式池不能拿來宣稱 Champions 的合法性', () => {
    expect(champData.learnsets).toBeUndefined();
  });

  it('svLegal 是本傳的概念，不會出現在 Champions 快照裡', () => {
    expect(champData.pokemon.some((p) => 'svLegal' in p)).toBe(false);
  });

  it('太晶關掉時，太晶設定不會影響本系倍率', () => {
    // 烈咬陸鯊用龍之爪打卡比獸。就算把太晶打開，Champions 也該當成沒這回事。
    const plain = calculate({
      dex: champ, attacker: mon('garchomp'), defender: mon('snorlax'),
      moveId: 'dragonclaw', field: FIELD,
    });
    const tera = calculate({
      dex: champ,
      attacker: mon('garchomp', { teraActive: true, teraType: 'dragon' }),
      defender: mon('snorlax'), moveId: 'dragonclaw', field: FIELD,
    });
    expect(tera.max).toBe(plain.max);
  });

  it('天氣與場地的機制資料兩個平台都有', () => {
    expect(champData.mechanics.weatherDefenseBoosts.sand.speciesType).toBe('rock');
    expect(champData.mechanics.weatherDefenseBoosts.snow.speciesType).toBe('ice');
    expect(champData.mechanics.terrainGroundedOnly).toBe(true);
    expect(champData.mechanics.terrainSide.misty).toBe('defender');
  });
});
