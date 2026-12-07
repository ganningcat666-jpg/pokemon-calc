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
