#!/usr/bin/env node
/**
 * 資料管線：單一資料源 → 各 regulation 的「自包含快照」+ manifest。
 *
 * 這支腳本就是「每次平衡更新不用改程式」的執行者：
 *   1. 從上游（這裡是 scripts/seed/，正式環境換成社群資料集或爬蟲）讀取資料
 *   2. 依 regulation 過濾、產生自包含快照（舊 regulation 永遠不會被新資料汙染）
 *   3. 和現行 public/data/ 內容做 diff
 *   4. 變動量超過門檻就拒絕發布（diff 守門），避免上游壞掉直接傳染給使用者
 *   5. 通過才 bump dataVersion、寫檔、產生 changelog
 *
 * 用法：
 *   node scripts/build-data.mjs          # 產生並寫入
 *   node scripts/build-data.mjs --check  # 只檢查不寫入（CI 用）
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pokedex } from './seed/pokedex.mjs';
import { moves } from './seed/moves.mjs';
import { items } from './seed/items.mjs';
import { abilities } from './seed/abilities.mjs';
import { typeChart, typeNames, natures, championsRemovedNatures, mechanicsByPlatform } from './seed/mechanics.mjs';
import { zhuyinMap, keyboardToZhuyin } from './seed/zhuyin.mjs';
import { manualAliases } from './seed/aliases-manual.mjs';
import { moveEffects } from './seed/move-effects.mjs';
import { itemExtras } from './seed/item-effects.mjs';
import { manualMoveFlags, sheerForceExtra } from './seed/move-flags-manual.mjs';
import { championsRoster } from './seed/champions-roster.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'public', 'data');
const CHECK_ONLY = process.argv.includes('--check');

/** 資料結構版本。只有「結構」改變時才 +1，這時舊版 App 會停在最後一個相容版本。 */
const SCHEMA_VERSION = 2;

/** diff 守門門檻：任一類別變動超過這個比例就不自動發布。 */
const DIFF_GUARD_RATIO = 0.25;

/**
 * Regulation 定義本身也是資料。要開新賽制只要在這裡加一筆。
 * 真實專案應該從上游的 regulation 檔讀取，而不是寫在這裡。
 */
const REGULATIONS = [
  {
    id: 'champions-reg-m-d',
    platform: 'champions',
    name: 'Champions 賽制 M-D',
    // Champions 也吃全圖鑑的種族值／招式／特性（都是 PokéAPI 的事實），
    // 但可用的寶可夢由賽制自己的 roster 決定。
    fullDex: true,
    roster: championsRoster,
    startsAt: championsRoster.startsAt,
    endsAt: championsRoster.endsAt,
    // 太晶在 Champions 仍未實裝；超級進化是這個遊戲的招牌。
    // 來源沒提 Dynamax 與 Z 招式，當成沒有。
    gimmicks: { mega: true, tera: false, dynamax: false, zmove: false },
    bans: [],
  },
  {
    id: 'sv-reg-i',
    platform: 'sv',
    name: '本傳 賽制 I',
    // 這個賽制吃全圖鑑：寶可夢／招式／特性來自 PokéAPI，道具仍只用人工表
    fullDex: true,
    startsAt: '2025-09-01',
    endsAt: null,
    gimmicks: { mega: false, tera: true, dynamax: false, zmove: false },
    bans: [],
  },
];

/**
 * 從 src/engine/effects.ts 把註冊過的原語名稱讀出來，驗證人工表沒有寫錯字。
 *
 * 寫錯的 type 在執行期只會變成一條黃色警示，很容易漏掉；寫錯的 condition
 * 更安靜，會被當成「條件不成立」直接略過，算出來的數字看起來完全正常。
 * 所以在產生資料的時候就擋下來。
 */
function readEngineVocabulary() {
  const path = join(__dirname, '..', 'src', 'engine', 'effects.ts');
  if (!existsSync(path)) return null;
  const src = readFileSync(path, 'utf8');
  // 用字串切片而不是正規表達式：要跨多行抓一整個 Set 字面值，
  // 正規表達式反而更容易寫錯也更難看懂。
  const pick = (name) => {
    const at = src.indexOf(name + ' = new Set<string>([');
    if (at < 0) return null;
    const open = src.indexOf('[', at);
    const close = src.indexOf(']);', open);
    if (close < 0) return null;
    const body = src.slice(open, close);
    return new Set([...body.matchAll(/'([^']+)'/g)].map((x) => x[1]));
  };
  const effects = pick('IMPLEMENTED_EFFECTS');
  const conditions = pick('POWER_CONDITIONS');
  if (!effects || !conditions) return null;
  return { effects, conditions };
}

/** 人工旗標名單必須指到真的存在的招式，而且旗標要是引擎認得的。 */
function validateManualFlags(fullDex) {
  const known = readEngineMoveFlags();
  const problems = [];
  const ids = fullDex ? new Set(fullDex.moves.map((m) => m.id)) : null;
  for (const moveId of sheerForceExtra) {
    if (ids && !ids.has(moveId)) problems.push(`強行名單：招式 "${moveId}" 不存在`);
  }
  for (const [moveId, flags] of Object.entries(manualMoveFlags)) {
    if (ids && !ids.has(moveId)) problems.push(`人工旗標：招式 "${moveId}" 不存在`);
    for (const f of flags) {
      if (known && !known.has(f)) problems.push(`人工旗標：${moveId} 的 "${f}" 不是引擎認得的旗標`);
    }
  }
  return problems;
}

function readEngineMoveFlags() {
  const path = join(__dirname, '..', 'src', 'engine', 'effects.ts');
  if (!existsSync(path)) return null;
  const src = readFileSync(path, 'utf8');
  const at = src.indexOf('MOVE_FLAGS = new Set<string>([');
  if (at < 0) return null;
  const open = src.indexOf('[', at);
  const close = src.indexOf(']);', open);
  if (close < 0) return null;
  return new Set([...src.slice(open, close).matchAll(/'([^']+)'/g)].map((x) => x[1]));
}

function validateMoveEffects() {
  const vocab = readEngineVocabulary();
  if (!vocab) {
    console.warn('[warn] 讀不到 src/engine/effects.ts 的原語清單，略過人工效果表的檢查');
    return [];
  }
  const problems = [];
  const checkList = (owner, list) => {
    for (const e of list) {
      if (!e.cosmetic && !vocab.effects.has(e.type)) {
        problems.push(`${owner}：效果原語 "${e.type}" 沒有在引擎註冊`);
      }
      if (e.type === 'powerMultiplierIf' && !vocab.conditions.has(e.condition)) {
        problems.push(`${owner}：條件 "${e.condition}" 不是合法的 POWER_CONDITIONS`);
      }
    }
  };
  for (const [moveId, list] of Object.entries(moveEffects)) checkList(moveId, list);
  for (const [itemId, spec] of Object.entries(itemExtras)) checkList(itemId, spec.effects ?? []);
  for (const a of abilities) checkList(a.id, a.effects ?? []);
  for (const i of items) checkList(i.id, i.effects ?? []);
  return problems;
}

/**
 * 道具清單：人工名單（items.mjs）+ 補充表（item-effects.mjs），
 * 名字一律改成上游的官方譯名。
 *
 * 名字是事實，上游比我們準（之前人工表把不融冰寫成「神奇瓷片」就是例子）；
 * 效果、別名、賽制是判斷，永遠由人工表說了算。
 */
function buildItems(fullDex) {
  const upstreamNames = new Map((fullDex?.itemNames ?? []).map((i) => [i.id, i.name]));
  const merged = new Map();

  for (const it of items) merged.set(it.id, { ...it });

  for (const [id, spec] of Object.entries(itemExtras)) {
    const prev = merged.get(id);
    const aliases = [...new Set([...(prev?.aliases ?? []), ...(spec.aliases ?? [])])];
    merged.set(id, {
      id,
      name: prev?.name ?? { zhHant: id, en: id },
      ...(aliases.length ? { aliases } : {}),
      // 人工名單已經寫過的效果優先（例如 charcoal 兩邊都有，結果一樣）
      effects: prev?.effects ?? spec.effects ?? [],
      ...(spec.unknockable ? { unknockable: true } : {}),
      ...(spec.requiresHolder ? { requiresHolder: spec.requiresHolder } : {}),
      platforms: prev?.platforms ?? spec.platforms ?? ['sv'],
    });
  }

  let renamed = 0;
  const out = [...merged.values()].map((it) => {
    const name = upstreamNames.get(it.id);
    if (name && name.zhHant !== it.name.zhHant) renamed++;
    return name ? { ...it, name } : it;
  });
  const unknown = out.filter((it) => !upstreamNames.get(it.id)).map((it) => it.id);
  console.log(
    `[item] ${out.length} 個（${renamed} 個換成上游官方譯名）` +
    (unknown.length ? `，上游找不到：${unknown.join(', ')}` : '')
  );
  return out;
}

/**
 * 全圖鑑：上游的「事實」加上人工表的「判斷」。
 *
 *   上游（PokéAPI）給 → 種族值、屬性、特性名單、招式威力／命中／PP／優先度／打擊範圍、官方譯名
 *   人工表給           → effects（效果原語），以及圈內外號
 *
 * 兩邊都有的，數值以上游為準、effects 以人工表為準。
 * 沒有人工 effects 的招式／特性不會被丟掉，而是照常輸出但不標 effectsModelled，
 * 由 UI 說明「附加效果未建模，威力與命中為官方數值」。
 *
 * 道具不在這裡：道具的價值幾乎全在 effects，自動產生一堆沒效果的道具
 * 會讓使用者選了卻沒作用，比沒有更糟，所以道具永遠只用人工表。
 */
function buildFullDex() {
  const gen = readGenerated('pokedex.generated.json');
  if (!gen) return null;

  const seedPokemon = new Map(pokedex.map((p) => [p.id, p]));
  const seedMoves = new Map(moves.map((m) => [m.id, m]));
  const seedAbilities = new Map(abilities.map((a) => [a.id, a]));

  const outPokemon = gen.pokemon.map((p) => {
    const seed = seedPokemon.get(p.id);
    return {
      id: p.id,
      name: p.name,
      ...(seed?.aliases?.length ? { aliases: seed.aliases } : {}),
      types: p.types,
      base: p.base,
      abilities: p.abilities,
      ...(p.dex != null ? { dex: p.dex } : {}),
      ...(p.mega ? { mega: true } : {}),
      ...(p.weight ? { weight: p.weight } : {}),
      // 沒進 SV 的（過去世代、超級進化…）仍然留著讓人算，但標出來
      ...(p.svLegal === false ? { svLegal: false } : {}),
    };
  });

  // Z 招式、極巨招式之類沒有任何寶可夢「學得會」的條目留著只會讓選單變難用。
  // 判斷方式是資料驅動的：沒出現在任何一份學習表裡就不收，人工表寫過的一律保留。
  const sheerForceSet = new Set(sheerForceExtra);
  const learnable = new Set();
  for (const list of Object.values(gen.learnsets ?? {})) for (const id of list) learnable.add(id);
  const keepMove = (m) => learnable.size === 0 || learnable.has(m.id) || seedMoves.has(m.id);

  const outMoves = gen.moves.filter(keepMove).map((m) => {
    const seed = seedMoves.get(m.id);
    const patch = moveEffects[m.id];
    const effects = patch ?? seed?.effects ?? [];
    const modelled = !!patch || !!seed;
    // 固定傷害與依局勢算威力的招，上游的 power 是空的，但我們算得出來，
    // 所以要把 unverified 拿掉，否則 UI 會擋著說「威力不固定」。
    const computable = effects.some((e) =>
      e.type === 'fixedDamageLevel' || e.type === 'fixedDamageTargetHp' ||
      e.type === 'powerByTargetWeight' || e.type === 'powerByWeightRatio' ||
      e.type === 'powerByAttackerHp'
    );
    // unverified 要從 rest 裡拆出來，否則 ...rest 會把上游標的那個帶回去，
    // 下面的條件只能「加上」旗標，拿不掉。
    const { hasExtraEffect, unverified, ...rest } = m;
    void hasExtraEffect;
    // 上游沒有 slicing 旗標，鋒銳要靠人工名單補上
    const extraFlags = manualMoveFlags[m.id];
    const flags = extraFlags
      ? [...new Set([...(rest.flags ?? []), ...extraFlags])].sort()
      : rest.flags;
    return {
      ...rest,
      ...(flags?.length ? { flags } : {}),
      ...(sheerForceSet.has(m.id) ? { hasSecondary: true } : {}),
      // 威力由局勢決定的招，上游 power 是 null，給個 0 當佔位，引擎會覆寫掉
      ...(computable && rest.power === null ? { power: 0 } : {}),
      effects,
      ...(modelled ? { effectsModelled: true } : {}),
      ...((unverified || seed?.unverified) && !computable ? { unverified: true } : {}),
    };
  });
  // 人工表裡有、上游沒有的招（例如 Champions 新招）也要留著
  const genMoveIds = new Set(gen.moves.map((m) => m.id));
  for (const m of byPlatform(moves, 'sv')) {
    if (!genMoveIds.has(m.id)) {
      const { platforms, ...rest } = m;
      void platforms;
      outMoves.push({ ...rest, effectsModelled: true });
    }
  }

  const outAbilities = gen.abilities.map((a) => {
    const seed = seedAbilities.get(a.id);
    return {
      id: a.id,
      name: a.name,
      effects: seed?.effects ?? [],
      ...(seed ? { effectsModelled: true } : {}),
    };
  });
  const genAbilityIds = new Set(gen.abilities.map((a) => a.id));
  for (const a of abilities) {
    if (!genAbilityIds.has(a.id)) outAbilities.push({ ...a, effectsModelled: true });
  }

  // 學習表存成「招式陣列的索引」而不是字串 id：
  // 七萬多組合，存字串是存索引的三倍大。
  const moveIndex = new Map(outMoves.map((m, i) => [m.id, i]));
  const learnsets = {};
  for (const [speciesId, list] of Object.entries(gen.learnsets ?? {})) {
    const idx = [];
    for (const id of list) {
      const i = moveIndex.get(id);
      if (i !== undefined) idx.push(i);
    }
    if (idx.length) learnsets[speciesId] = idx;
  }

  const dropped = gen.moves.length - gen.moves.filter(keepMove).length;
  if (dropped) console.log(`[fulldex] 略過 ${dropped} 招沒有任何寶可夢學得會的條目（Z 招式／極巨招式等）`);

  const modelledMoves = outMoves.filter((m) => m.effectsModelled).length;
  const combos = Object.values(learnsets).reduce((n, l) => n + l.length, 0);
  console.log(
    `[fulldex] ${outPokemon.length} 隻 / ${outMoves.length} 招（${modelledMoves} 招有人工效果）` +
    ` / ${outAbilities.length} 特性 / 學習表 ${Object.keys(learnsets).length} 筆 ${combos} 組合`
  );

  return { pokemon: outPokemon, moves: outMoves, abilities: outAbilities, learnsets, itemNames: gen.items ?? [] };
}

/**
 * 把賽制的 roster 展開成「這個賽制可以用的 id 集合」。
 *
 * roster 列的是基礎型態。超級進化另外處理：賽制說明只寫「前一賽制的全部超級進化
 * 都可用，再加 4 個新的」，沒有逐一列出的來源，所以改成「roster species 的
 * 超級進化型態一律收」，由上游決定有哪些（PokéAPI 已經收錄 Champions 時代的超級進化）。
 *
 * roster 裡有對不到的 id 就直接讓管線失敗 —— 悄悄少幾隻比整個壞掉更難發現。
 */
function resolveRoster(roster, fullDex) {
  const byId = new Map(fullDex.pokemon.map((p) => [p.id, p]));
  const missing = roster.ids.filter((id) => !byId.has(id));
  if (missing.length > 0) {
    throw new Error(`roster ${roster.regulation} 有 ${missing.length} 個對不到的 id：${missing.join(', ')}`);
  }

  const allow = new Set(roster.ids);
  let megas = 0;
  if (roster.includeMegaForms) {
    const dexes = new Set(roster.ids.map((id) => byId.get(id).dex));
    for (const p of fullDex.pokemon) {
      if (p.mega && p.dex != null && dexes.has(p.dex) && !allow.has(p.id)) {
        allow.add(p.id);
        megas++;
      }
    }
  }
  console.log(`[roster] ${roster.regulation}：${roster.ids.length} 筆基礎型態 + ${megas} 個超級進化 = ${allow.size}`);
  return allow;
}

const byPlatform = (list, platform) =>
  list.filter((e) => !e.platforms || e.platforms.includes(platform));

const dropSvLegal = (p) => {
  const { svLegal, ...rest } = p;
  void svLegal;
  return rest;
};

/**
 * 人工招式表裡有、上游沒有的招（Champions 限定招）也要留著。
 * 上游的招式對兩個平台都通用 —— 招式的威力與屬性不會因為換遊戲就變。
 * 但 Champions 沒有學習表，所以「這隻學不學得會」目前不會擋。
 */
function mergeSeedMoves(fullMoves, platform) {
  const known = new Set(fullMoves.map((m) => m.id));
  const extra = byPlatform(moves, platform)
    .filter((m) => !known.has(m.id))
    .map((m) => {
      const { platforms, ...rest } = m;
      void platforms;
      return { ...rest, effectsModelled: true };
    });
  return extra.length > 0 ? [...fullMoves, ...extra] : fullMoves;
}

/** 產生一個 regulation 的自包含快照。 */
function buildRegulation(reg, fullDex, allItems) {
  const mech = mechanicsByPlatform[reg.platform];
  if (!mech) throw new Error(`未知平台：${reg.platform}`);

  const regNatures =
    reg.platform === 'champions'
      ? natures.filter((n) => !championsRemovedNatures.includes(n.id))
      : natures;

  const strip = (e) => {
    const { platforms, ...rest } = e;
    void platforms;
    return rest;
  };

  // 吃全圖鑑的賽制用上游資料；其餘（Champions）維持人工名單，
  // 因為 Champions 的 roster 與招式池是賽制限定的，上游拿不到。
  const useFull = reg.fullDex && fullDex;
  const allowed = useFull && reg.roster ? resolveRoster(reg.roster, fullDex) : null;

  const snap = {
    id: reg.id,
    platform: reg.platform,
    name: reg.name,
    startsAt: reg.startsAt,
    endsAt: reg.endsAt,
    gimmicks: reg.gimmicks,
    mechanics: mech,
    natures: regNatures,
    typeChart,
    typeNames,
    pokemon: useFull
      ? fullDex.pokemon
          .filter((p) => (allowed ? allowed.has(p.id) : true) && !reg.bans.includes(p.id))
          // svLegal 是本傳的概念，放進 Champions 快照只會誤導
          .map((p) => (reg.platform === 'champions' ? dropSvLegal(p) : p))
      : byPlatform(pokedex, reg.platform).filter((p) => !reg.bans.includes(p.id)).map(strip),
    moves: useFull
      ? mergeSeedMoves(fullDex.moves, reg.platform)
      : byPlatform(moves, reg.platform).map(strip).map((m) =>
          moveEffects[m.id] ? { ...m, effects: moveEffects[m.id] } : m
        ),
    items: byPlatform(allItems, reg.platform).map(strip),
    abilities: useFull ? fullDex.abilities : abilities.map(strip),
  };

  // 學習表來自 PokéAPI 的 scarlet-violet version group，只對本傳成立。
  // Champions 的招式池是賽制限定的，上游沒有 —— 硬把本傳的學習表套上去，
  // UI 會寫「只列學得會的 N」，等於宣稱一個我們證明不了的合法性，所以不給。
  if (useFull && reg.platform === 'sv') snap.learnsets = fullDex.learnsets;

  return snap;
}

/** 回傳每個類別的 id 集合，用來算 diff。 */
/** 讀取抓取腳本產生的檔案；沒有就回傳 null（讓管線還是能跑）。 */
function readGenerated(name) {
  const path = join(__dirname, 'seed', name);
  if (!existsSync(path)) {
    console.warn(`[warn] 找不到 ${name}，請先執行對應的 fetch 腳本`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    console.warn(`[warn] ${name} 解析失敗：${e.message}`);
    return null;
  }
}

/**
 * 組出全圖鑑別名表：上游抓到的官方／舊譯名，加上人工知識庫的民間譯名。
 * 人工表在這裡合併而不是在抓取階段，所以改民間譯名不必重新連網。
 */
function buildAliasTable() {
  const generated = readGenerated('aliases.generated.json');
  if (!generated) {
    // 完全沒有上游資料時，至少把人工表輸出，搜尋仍可用
    return {
      generatedAt: null,
      sources: { manual: true },
      entries: Object.fromEntries(
        Object.entries(manualAliases).map(([id, aliases]) => [id, { aliases }])
      ),
    };
  }

  const entries = {};
  let manualApplied = 0;
  for (const [id, entry] of Object.entries(generated.entries)) {
    const set = new Set(entry.aliases);
    const manual = manualAliases[id];
    if (manual) {
      manualApplied++;
      for (const m of manual) if (m && m !== entry.primary) set.add(m);
    }
    entries[id] = {
      dex: entry.dex,
      primary: entry.primary,
      aliases: [...set],
      ...(entry.regions ? { regions: entry.regions } : {}),
      ...(manual ? { manual } : {}),
    };
  }

  // 人工表裡有、但上游沒有的鍵（例如地區形態的自訂鍵）也要留著
  for (const [id, aliases] of Object.entries(manualAliases)) {
    if (!entries[id]) entries[id] = { aliases, manual: aliases };
  }

  console.log(`[alias] ${Object.keys(entries).length} 筆，其中 ${manualApplied} 筆套用人工別名`);
  return { generatedAt: generated.generatedAt, sources: generated.sources, entries };
}

function buildZhuyinTable() {
  const grouped = readGenerated('zhuyin.generated.json') ?? {};
  const chars = Object.values(grouped).reduce((n, s) => n + s.length, 0);
  console.log(`[zhuyin] ${chars} 字（${Object.keys(grouped).length} 種注音）`);
  return grouped;
}

function fingerprint(snapshot) {
  return {
    pokemon: snapshot.pokemon.map((e) => e.id),
    moves: snapshot.moves.map((e) => e.id),
    items: snapshot.items.map((e) => e.id),
    abilities: snapshot.abilities.map((e) => e.id),
  };
}

function diffCounts(oldIds = [], newIds = []) {
  const oldSet = new Set(oldIds);
  const newSet = new Set(newIds);
  const added = newIds.filter((id) => !oldSet.has(id));
  const removed = oldIds.filter((id) => !newSet.has(id));
  return { added, removed, base: Math.max(oldIds.length, 1) };
}

function readExisting(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function todayVersion(previous) {
  const d = new Date();
  const stamp = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  if (previous && previous.startsWith(stamp)) {
    const n = Number(previous.slice(stamp.length + 1)) || 1;
    return `${stamp}-${n + 1}`;
  }
  return `${stamp}-1`;
}

function main() {
  mkdirSync(join(OUT_DIR, 'reg'), { recursive: true });

  const effectProblems = validateMoveEffects();
  if (effectProblems.length > 0) {
    console.error('[效果表] 人工效果表寫錯了，拒絕產生資料：');
    for (const p of effectProblems) console.error('  - ' + p);
    process.exit(1);
  }

  const fullDex = buildFullDex();
  if (!fullDex) console.warn('[warn] 沒有全圖鑑資料，本傳賽制會退回種子名單（請先執行 npm run data:pokedex）');

  const flagProblems = validateManualFlags(fullDex);
  if (flagProblems.length > 0) {
    console.error('[旗標] 人工旗標名單有問題，拒絕產生資料：');
    for (const p of flagProblems) console.error('  - ' + p);
    process.exit(1);
  }
  const allItems = buildItems(fullDex);
  const snapshots = REGULATIONS.map((reg) => buildRegulation(reg, fullDex, allItems));
  const problems = [];
  const changelog = [];

  for (const snap of snapshots) {
    const path = join(OUT_DIR, 'reg', `${snap.id}.json`);
    const existing = readExisting(path);
    if (!existing) {
      changelog.push(`新增賽制 ${snap.id}（${snap.pokemon.length} 隻 / ${snap.moves.length} 招 / ${snap.items.length} 道具）`);
      continue;
    }
    const oldFp = fingerprint(existing);
    const newFp = fingerprint(snap);
    for (const key of Object.keys(newFp)) {
      const { added, removed, base } = diffCounts(oldFp[key], newFp[key]);
      if (added.length === 0 && removed.length === 0) continue;
      const ratio = (added.length + removed.length) / base;
      const line = `${snap.id}/${key}：+${added.length} -${removed.length}`;
      changelog.push(line);
      if (ratio > DIFF_GUARD_RATIO) {
        problems.push(
          `${line}（變動 ${(ratio * 100).toFixed(0)}% 超過門檻 ${DIFF_GUARD_RATIO * 100}%）` +
            `\n    新增：${added.join(', ') || '（無）'}` +
            `\n    移除：${removed.join(', ') || '（無）'}`
        );
      }
    }
  }

  if (problems.length > 0) {
    console.error('[diff 守門] 變動量過大，拒絕自動發布：');
    for (const p of problems) console.error('  - ' + p);
    console.error('\n上游可能壞掉。確認無誤後再用 --force 或人工合併。');
    if (!process.argv.includes('--force')) process.exit(1);
  }

  if (CHECK_ONLY) {
    console.log('[check] 通過，無異常變動。');
    if (changelog.length) console.log(changelog.map((l) => '  - ' + l).join('\n'));
    return;
  }

  const manifestPath = join(OUT_DIR, 'manifest.json');
  const prev = readExisting(manifestPath);
  const dataVersion = todayVersion(prev?.dataVersion);

  for (const snap of snapshots) {
    writeFileSync(join(OUT_DIR, 'reg', `${snap.id}.json`), JSON.stringify(snap), 'utf8');
  }

  // shared.json 只留鍵盤對照與手寫的破音字修正（會蓋過自動產生的注音）
  writeFileSync(
    join(OUT_DIR, 'shared.json'),
    JSON.stringify({ zhuyinOverrides: zhuyinMap, keyboardToZhuyin }),
    'utf8'
  );

  const aliasTable = buildAliasTable();
  writeFileSync(join(OUT_DIR, 'aliases.json'), JSON.stringify(aliasTable), 'utf8');
  writeFileSync(join(OUT_DIR, 'zhuyin.json'), JSON.stringify(buildZhuyinTable()), 'utf8');

  const manifest = {
    schemaVersion: SCHEMA_VERSION,
    dataVersion,
    generatedAt: new Date().toISOString(),
    defaultRegulation: REGULATIONS[0].id,
    shared: 'shared.json',
    aliases: 'aliases.json',
    zhuyin: 'zhuyin.json',
    changelog,
    regulations: snapshots.map((s) => ({
      id: s.id,
      platform: s.platform,
      name: s.name,
      startsAt: s.startsAt,
      endsAt: s.endsAt,
      file: `reg/${s.id}.json`,
    })),
  };
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

  console.log(`[build-data] 已寫入 ${snapshots.length} 個賽制快照，dataVersion = ${dataVersion}`);
  for (const s of snapshots) {
    const ls = s.learnsets ? `／學習表 ${Object.keys(s.learnsets).length} 筆` : '';
    console.log(`  - ${s.id}: ${s.pokemon.length} 隻 / ${s.moves.length} 招 / ${s.items.length} 道具 / ${s.abilities.length} 特性${ls}`);
  }
  if (changelog.length) console.log('  變更：\n' + changelog.map((l) => '    - ' + l).join('\n'));
}

main();
