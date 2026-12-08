#!/usr/bin/env node
/**
 * 從 PokéAPI 的開源 CSV 抓全圖鑑，產生 scripts/seed/pokedex.generated.json。
 *
 * 這支腳本的邊界很清楚：
 *
 *   可以自動抓的 = 事實    種族值、屬性、特性名單、招式威力／命中／PP／優先度／打擊範圍、譯名
 *   不能自動抓的 = 判斷    效果原語（effects）—— 那要人決定用哪個原語怎麼組
 *
 * 所以這裡產生的招式與特性一律 effects: []，由 scripts/seed/moves.mjs、
 * abilities.mjs 的人工資料覆寫。沒有被覆寫、而上游說它「有額外效果」的招式，
 * 會被標 effectsUnverified: true，UI 顯示「效果未建模，只計基礎傷害」。
 *
 * 道具刻意不自動產生：道具的價值幾乎全在 effects 上，
 * 自動抓一堆沒有效果的道具只會讓使用者選了卻沒作用，比沒有更糟。
 *
 * 用法：
 *   node scripts/fetch-pokedex.mjs
 *   node scripts/fetch-pokedex.mjs --no-learnsets   # 跳過最大的那張表，快速驗證用
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { csv, LANG, identifierMap } from './lib/upstream.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, 'seed', 'pokedex.generated.json');
const NO_LEARNSETS = process.argv.includes('--no-learnsets');

/** 本傳目前的世代。SV = scarlet-violet 這個 version group。 */
const SV_VERSION_GROUP = 'scarlet-violet';

/** PokéAPI stats.csv 的 id → 我們的欄位名。 */
const STAT_BY_ID = { 1: 'hp', 2: 'atk', 3: 'def', 4: 'spa', 5: 'spd', 6: 'spe' };

/** move_damage_classes.csv 的 id。 */
const CATEGORY_BY_ID = { 1: 'status', 2: 'physical', 3: 'special' };

/**
 * move_targets.csv 的 identifier → 引擎認得的 target。
 * 引擎只在意「這招是不是擴散招」（src/engine/damage.ts 的 isSpread），
 * 其餘一律收斂成 normal / self / 場地，不要發明新詞。
 */
const TARGET_MAP = {
  'all-opponents': 'allAdjacentFoes',
  'all-other-pokemon': 'allAdjacent',
  'all-pokemon': 'allAdjacent',
  'ally': 'ally',
  'user': 'self',
  'users-field': 'self',
  'user-and-allies': 'self',
  'all-allies': 'self',
  'user-or-ally': 'self',
  'opponents-field': 'foeSide',
  'entire-field': 'field',
  'selected-pokemon': 'normal',
  'selected-pokemon-me-first': 'normal',
  'random-opponent': 'normal',
  'specific-move': 'normal',
  'fainting-pokemon': 'normal',
};

/** PokéAPI 的 identifier 轉成我們的 id：去掉連字號。 */
const toId = (identifier) => identifier.replace(/-/g, '');

/** 取某個語言的名稱表：關聯 id → 名稱。 */
function namesByLang(rows, idKey, lang, nameKey = 'name') {
  const out = new Map();
  for (const r of rows) {
    if (Number(r.local_language_id) !== lang) continue;
    out.set(r[idKey], r[nameKey]);
  }
  return out;
}

/** 沒有中文名時，把 identifier 變成還能看的英文。 */
const prettify = (identifier) =>
  identifier.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

async function main() {
  console.log('抓取 PokéAPI CSV…');

  const [
    pokemonRows, speciesRows, statRows, typeRows, abilityRows,
    types, abilities, abilityNames, speciesNames,
    forms, formNames,
    moves, moveNames, targets,
    moveFlags, moveFlagMap,
    itemRows, itemNames,
  ] = await Promise.all([
    csv('pokemon'), csv('pokemon_species'), csv('pokemon_stats'),
    csv('pokemon_types'), csv('pokemon_abilities'),
    csv('types'), csv('abilities'), csv('ability_names'), csv('pokemon_species_names'),
    csv('pokemon_forms'), csv('pokemon_form_names'),
    csv('moves'), csv('move_names'), csv('move_targets'),
    csv('move_flags'), csv('move_flag_map'),
    csv('items'), csv('item_names'),
  ]);

  // ---- 對照表 -------------------------------------------------------------
  const typeById = identifierMap(types);
  const abilityIdentById = identifierMap(abilities);
  const abilityZh = namesByLang(abilityNames, 'ability_id', LANG.zhHant);
  const abilityEn = namesByLang(abilityNames, 'ability_id', LANG.en);
  const speciesZh = namesByLang(speciesNames, 'pokemon_species_id', LANG.zhHant);
  const speciesEn = namesByLang(speciesNames, 'pokemon_species_id', LANG.en);
  const speciesIdentById = identifierMap(speciesRows);
  const speciesDexById = new Map(speciesRows.map((r) => [r.id, Number(r.id)]));
  const moveZh = namesByLang(moveNames, 'move_id', LANG.zhHant);
  const moveEn = namesByLang(moveNames, 'move_id', LANG.en);
  const targetById = identifierMap(targets);

  // 招式旗標。只留會影響傷害的那幾個：硬爪看 contact、鐵拳看 punch、
  // 龐克搖滾看 sound、超級發射器看 pulse，另外 bite / ballistics 也先留著。
  // 注意上游沒有第九世代新增的 slicing（鋒銳要用的），那個只能人工列。
  const KEEP_FLAGS = new Set(['contact', 'punch', 'sound', 'pulse', 'bite', 'ballistics']);
  const flagIdentById = identifierMap(moveFlags);
  const flagsOfMove = new Map();
  for (const r of moveFlagMap) {
    const ident = flagIdentById.get(r.move_flag_id);
    if (!ident || !KEEP_FLAGS.has(ident)) continue;
    let list = flagsOfMove.get(r.move_id);
    if (!list) flagsOfMove.set(r.move_id, (list = []));
    list.push(ident);
  }

  // 型態名稱：pokemon_id → 中文型態名（靈獸形態、連擊流…）
  const defaultFormByPokemon = new Map();
  for (const f of forms) {
    if (!defaultFormByPokemon.has(f.pokemon_id) || f.is_default === '1') {
      defaultFormByPokemon.set(f.pokemon_id, f);
    }
  }
  const formZh = namesByLang(formNames, 'pokemon_form_id', LANG.zhHant, 'form_name');
  const formEn = namesByLang(formNames, 'pokemon_form_id', LANG.en, 'form_name');

  // ---- 每隻寶可夢的數值 ----------------------------------------------------
  const statsOf = new Map();
  for (const r of statRows) {
    const key = STAT_BY_ID[Number(r.stat_id)];
    if (!key) continue;
    let s = statsOf.get(r.pokemon_id);
    if (!s) statsOf.set(r.pokemon_id, (s = {}));
    s[key] = Number(r.base_stat);
  }

  const typesOf = new Map();
  for (const r of typeRows.slice().sort((a, b) => Number(a.slot) - Number(b.slot))) {
    const t = typeById.get(r.type_id);
    if (!t || t === 'unknown' || t === 'shadow') continue;
    let list = typesOf.get(r.pokemon_id);
    if (!list) typesOf.set(r.pokemon_id, (list = []));
    list.push(t);
  }

  const abilitiesOf = new Map();
  for (const r of abilityRows.slice().sort((a, b) => Number(a.slot) - Number(b.slot))) {
    const ident = abilityIdentById.get(r.ability_id);
    if (!ident) continue;
    let list = abilitiesOf.get(r.pokemon_id);
    if (!list) abilitiesOf.set(r.pokemon_id, (list = []));
    list.push(toId(ident));
  }

  // ---- 組出圖鑑 -----------------------------------------------------------
  /** 用「種族值+屬性+特性」當指紋，純外觀差異的型態會被折疊掉。 */
  const fingerprintOf = (p) =>
    `${p.types.join('/')}|${Object.values(p.base).join(',')}|${p.abilities.join(',')}`;

  const bySpeciesFingerprint = new Map();
  const pokemon = [];
  let skippedCosmetic = 0;

  for (const row of pokemonRows) {
    // 極巨化與首領型態不存在於本傳 SV 與 Champions，純噪音
    if (/-gmax$|-totem(-|$)/.test(row.identifier)) { skippedCosmetic++; continue; }

    const base = statsOf.get(row.id);
    const t = typesOf.get(row.id);
    if (!base || !t || t.length === 0) continue;
    if (base.hp === undefined) continue;

    const speciesId = row.species_id;
    const zhSpecies = speciesZh.get(speciesId);
    const enSpecies = speciesEn.get(speciesId) ?? prettify(speciesIdentById.get(speciesId) ?? row.identifier);
    const isDefault = row.is_default === '1';

    // PokéAPI 把一些「只有一種型態」的寶可夢也寫成帶後綴的 identifier
    // （mimikyu-disguised、eiscue-ice、morpeko-full-belly…）。
    // 預設型態一律用種族的 identifier，這樣 id 才是大家認得的 mimikyu。
    const identifier = isDefault ? (speciesIdentById.get(speciesId) ?? row.identifier) : row.identifier;

    const entry = {
      id: toId(identifier),
      dex: speciesDexById.get(speciesId) ?? null,
      // 超級進化型態。identifier 會有獨立的 mega 區段（charizard-mega-x、absol-mega-z、
      // tatsugiri-curly-mega）。不能只看字串裡有沒有 "mega"，
      // 否則大竺葵（meganium）和巨鉗蜻蜓（yanmega）會被誤判。
      ...(row.identifier.split('-').includes('mega') ? { mega: true } : {}),
      name: { zhHant: zhSpecies ?? enSpecies, en: enSpecies },
      types: t,
      base: {
        hp: base.hp, atk: base.atk, def: base.def,
        spa: base.spa, spd: base.spd, spe: base.spe,
      },
      abilities: abilitiesOf.get(row.id) ?? [],
      // 上游的 weight 單位是公斤的十分之一（海克托公克）：60 = 6.0 kg。
      // 打草結、重磅衝撞這類依體重算威力的招需要它。
      weight: Number(row.weight) / 10,
    };

    if (!isDefault) {
      // 型態名稱接在種族名後面：噴火龍（超級噴火龍Ｘ）
      const form = defaultFormByPokemon.get(row.id);
      const zhForm = form ? formZh.get(form.id) : null;
      const enForm = form ? formEn.get(form.id) : null;
      const suffix = zhForm || enForm || prettify(row.identifier.slice((speciesIdentById.get(speciesId) ?? '').length + 1));
      if (suffix) {
        entry.name.zhHant = `${entry.name.zhHant}（${suffix}）`;
        entry.name.en = enForm ? `${enSpecies} (${enForm})` : prettify(row.identifier);
      }

      // 和本體完全同數值同屬性同特性的，是純外觀型態，不收
      const fp = fingerprintOf(entry);
      const baseFp = bySpeciesFingerprint.get(speciesId);
      if (baseFp && baseFp === fp) { skippedCosmetic++; continue; }
    } else {
      bySpeciesFingerprint.set(speciesId, fingerprintOf(entry));
    }

    entry._pid = row.id; // 暫存：對 learnset 用，輸出前會刪掉
    pokemon.push(entry);
  }

  console.log(`[dex] ${pokemon.length} 筆（折疊掉 ${skippedCosmetic} 個純外觀型態）`);

  // ---- 招式 ---------------------------------------------------------------
  const moveList = [];
  const moveIdByPid = new Map();
  for (const m of moves) {
    const category = CATEGORY_BY_ID[Number(m.damage_class_id)];
    if (!category) continue;
    const type = typeById.get(m.type_id);
    if (!type || type === 'unknown' || type === 'shadow') continue;

    const id = toId(m.identifier);
    moveIdByPid.set(m.id, id);

    const num = (v) => (v === '' || v === undefined ? null : Number(v));
    const secondaryChance = num(m.effect_chance) ?? 0;
    moveList.push({
      id,
      name: { zhHant: moveZh.get(m.id) ?? moveEn.get(m.id) ?? prettify(m.identifier), en: moveEn.get(m.id) ?? prettify(m.identifier) },
      type,
      category,
      power: num(m.power),
      accuracy: num(m.accuracy),
      pp: num(m.pp),
      priority: Number(m.priority ?? 0),
      target: TARGET_MAP[targetById.get(m.target_id)] ?? 'normal',
      // 上游說它有「額外效果」（effect_id 1 = 單純造成傷害，沒有附加效果）。
      hasExtraEffect: Number(m.effect_id) !== 1,
      // 旗標：接觸、拳、音、脈衝…特性加成要靠它判斷
      ...(flagsOfMove.get(m.id)?.length ? { flags: flagsOfMove.get(m.id).sort() } : {}),
      // 有「發動機率」的附加效果 → 強行（Sheer Force）會把它換成 ×1.3 傷害。
      // 上游把近身戰、過熱這類「必定發動的自身能力下降」也記成 effect_chance = 100，
      // 但強行不加成那一類，所以 100 不算。真的是 100% 卻吃強行的少數招
      // （偷襲、熱帶踢）由 scripts/seed/move-flags-manual.mjs 補。
      ...(secondaryChance > 0 && secondaryChance < 100 ? { hasSecondary: true } : {}),
      // 威力不固定的招（地球上投、踢倒、重磅衝撞、電球…）上游的 power 是空的。
      // 這種招算不出數字，標 unverified 讓 UI 顯示「威力不固定」而不是算出假的 0。
      ...(category !== 'status' && num(m.power) === null ? { unverified: true } : {}),
    });
  }
  console.log(`[move] ${moveList.length} 招`);

  // ---- 特性（只有名字，效果留給人工表） -------------------------------------
  const abilityList = abilities
    .filter((a) => a.is_main_series === '1')
    .map((a) => ({
      id: toId(a.identifier),
      name: {
        zhHant: abilityZh.get(a.id) ?? abilityEn.get(a.id) ?? prettify(a.identifier),
        en: abilityEn.get(a.id) ?? prettify(a.identifier),
      },
    }));
  console.log(`[ability] ${abilityList.length} 個`);

  // ---- 道具名稱 -----------------------------------------------------------
  // 只抓名字。道具的價值幾乎全在 effects 上，而 effects 是判斷不是事實，
  // 所以效果一律由 scripts/seed/ 的人工表提供，這裡不碰。
  const itemZh = namesByLang(itemNames, 'item_id', LANG.zhHant);
  const itemEn = namesByLang(itemNames, 'item_id', LANG.en);
  // 上游有重複列（roseli-berry 出現兩次，其中一列沒有任何譯名），
  // 直接後寫前會把有中文名的那列蓋掉。所以有中文名的優先。
  const itemById = new Map();
  for (const r of itemRows) {
    const id = toId(r.identifier);
    const zh = itemZh.get(r.id);
    const prev = itemById.get(id);
    if (prev && !zh) continue;
    itemById.set(id, {
      id,
      name: {
        zhHant: zh ?? itemEn.get(r.id) ?? prettify(r.identifier),
        en: itemEn.get(r.id) ?? prettify(r.identifier),
      },
    });
  }
  const itemList = [...itemById.values()];
  if (itemList.length !== itemRows.length) {
    console.log(`[item] 上游有 ${itemRows.length - itemList.length} 列重複道具，保留有譯名的那列`);
  }
  console.log(`[item] ${itemList.length} 個道具名稱`);

  // ---- 招式學習表 ----------------------------------------------------------
  const learnsets = {};
  let svSpecies = 0;
  if (!NO_LEARNSETS) {
    const [versionGroups, pokemonMoves] = await Promise.all([
      csv('version_groups'), csv('pokemon_moves'),
    ]);
    const svVg = versionGroups.find((v) => v.identifier === SV_VERSION_GROUP);
    if (!svVg) throw new Error(`找不到 version group：${SV_VERSION_GROUP}`);
    console.log(`[learnset] ${SV_VERSION_GROUP} = version_group ${svVg.id}`);

    // 兩張表：SV 的，以及「全部世代的聯集」。
    // 沒進 SV 的寶可夢用聯集，否則牠在 App 裡會一招都選不了。
    const sv = new Map();
    const all = new Map();
    for (const r of pokemonMoves) {
      const moveId = moveIdByPid.get(r.move_id);
      if (!moveId) continue;
      let a = all.get(r.pokemon_id);
      if (!a) all.set(r.pokemon_id, (a = new Set()));
      a.add(moveId);
      if (r.version_group_id === svVg.id) {
        let s = sv.get(r.pokemon_id);
        if (!s) sv.set(r.pokemon_id, (s = new Set()));
        s.add(moveId);
      }
    }

    for (const p of pokemon) {
      const inSv = sv.get(p._pid);
      const pool = inSv ?? all.get(p._pid);
      p.svLegal = !!inSv;
      if (inSv) svSpecies++;
      if (pool && pool.size) learnsets[p.id] = [...pool].sort();
    }

    const total = Object.values(learnsets).reduce((n, l) => n + l.length, 0);
    console.log(`[learnset] ${Object.keys(learnsets).length} 筆，共 ${total} 組合（SV 可用 ${svSpecies} 筆）`);
  }

  for (const p of pokemon) delete p._pid;

  // ---- 寫檔 ---------------------------------------------------------------
  mkdirSync(dirname(OUT), { recursive: true });
  const out = {
    generatedAt: new Date().toISOString(),
    sources: {
      pokeapi: true,
      versionGroup: NO_LEARNSETS ? null : SV_VERSION_GROUP,
      learnsets: !NO_LEARNSETS,
    },
    pokemon,
    moves: moveList,
    abilities: abilityList,
    items: itemList,
    learnsets,
  };
  writeFileSync(OUT, JSON.stringify(out), 'utf8');

  const kb = (Buffer.byteLength(JSON.stringify(out), 'utf8') / 1024).toFixed(0);
  console.log(`[done] 已寫入 ${OUT}（${kb} KB）`);
}

main().catch((e) => {
  console.error('[fetch-pokedex] 失敗：', e.message);
  process.exit(1);
});
