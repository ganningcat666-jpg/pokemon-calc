#!/usr/bin/env node
/**
 * 抓取全圖鑑譯名，產生 scripts/seed/aliases.generated.json。
 *
 * 這支只負責「上游資料」。民間譯名與圈內黑話放在 scripts/seed/aliases-manual.mjs，
 * 由 build-data.mjs 在產生快照時合併 —— 改人工表不必重新連網抓一次。
 *
 * 兩個上游：
 *   1. PokéAPI 的開源 CSV —— 全 1025 種的官方名稱
 *      （en / ja / ja-hrkt / ko / zh-Hant 台灣 / zh-Hans 中國大陸）
 *   2. 神奇寶貝百科（52Poké Wiki）的 MediaWiki API —— 各地區譯名，含舊譯
 *      每頁的 {{名字/entry|地區|名稱}} 區塊是結構化的，cn / tw / hk 會列出
 *      多行，舊譯名（比卡超、奇異種子…）就在那些多出來的行裡。
 *
 * 抓不到時不會讓整個管線失敗：PokéAPI 掛掉會中止（那是基底資料），
 * 52Poké 掛掉只會少掉舊譯名，並在輸出裡記錄 sources 狀態，
 * 由 scripts/seed/aliases-manual.mjs 的人工知識庫補齊。
 *
 * 用法：
 *   node scripts/fetch-aliases.mjs              # 抓取並寫檔
 *   node scripts/fetch-aliases.mjs --skip-wiki  # 只用 PokéAPI（離線／CI 快速模式）
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, 'seed', 'aliases.generated.json');

const UA = 'pokemon-calc-data-pipeline/0.1 (open-source damage calculator)';
const POKEAPI = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv';
const WIKI_API = 'https://wiki.52poke.com/api.php';

const SKIP_WIKI = process.argv.includes('--skip-wiki');

/** PokéAPI languages.csv 的語言代號 */
const LANG = { jaHrkt: 1, ko: 3, zhHant: 4, en: 9, ja: 11, zhHans: 12 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, { json = false, timeout = 30000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return json ? await res.json() : await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/** PokéAPI 的 CSV 很單純，但名稱欄位可能含逗號，所以還是正經解析。 */
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift();
  return rows.filter((r) => r.length === header.length).map((r) =>
    Object.fromEntries(header.map((h, i) => [h, r[i]]))
  );
}

/** 去掉維基標記，只留可讀的名稱。 */
function cleanWikiText(s) {
  let out = s;
  // {{langtt|ja|ピカチュウ|Pikachū}} → ピカチュウ
  out = out.replace(/\{\{langtt\|[^|}]*\|([^|}]*)(\|[^}]*)?\}\}/g, '$1');
  // {{JP|不思議|ふしぎ}} → 不思議
  out = out.replace(/\{\{JP\|([^|}]*)(\|[^}]*)?\}\}/g, '$1');
  // {{tt|顯示|說明}} → 顯示
  out = out.replace(/\{\{tt\|([^|}]*)(\|[^}]*)?\}\}/g, '$1');
  // 其餘模板、連結、標籤一律清掉
  out = out.replace(/\{\{[^{}]*\}\}/g, '');
  out = out.replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2');
  out = out.replace(/<[^>]+>/g, '');
  out = out.replace(/'{2,}/g, '');
  return out.trim();
}

/**
 * 從一頁的 wikitext 取出各地區譯名。
 * 目標格式：{{名字/entry|hk|比卡超|tt=羚邦、群英|來自日文名粵語音譯。|row=0}}
 */
function parseNameSection(wikitext) {
  const start = wikitext.indexOf('{{名字/header');
  if (start === -1) return null;
  // 區塊結束在 end=yes 或下一個章節標題
  const endMarker = wikitext.indexOf('|end=yes}}', start);
  const nextSection = wikitext.indexOf('\n==', start);
  let end = wikitext.length;
  if (endMarker !== -1) end = endMarker + 10;
  else if (nextSection !== -1) end = nextSection;
  const block = wikitext.slice(start, end);

  const out = { cn: [], tw: [], hk: [], zh_nin: [] };
  for (const m of block.matchAll(/\{\{名字\/entry\|([a-z_]+)\|([^|}\n]*(?:\{\{[^}]*\}\}[^|}\n]*)*)/g)) {
    const region = m[1];
    if (!(region in out)) continue;
    const name = cleanWikiText(m[2]);
    if (name && !out[region].includes(name)) out[region].push(name);
  }
  // simp= 參數提供簡體寫法（例如 妙蛙種子 / 妙蛙种子）
  for (const m of block.matchAll(/\{\{名字\/entry\|(cn|tw|hk|zh_nin)\|[^}]*?\|simp=([^|}\n]+)/g)) {
    const name = cleanWikiText(m[2]);
    if (name && !out[m[1]].includes(name)) out[m[1]].push(name);
  }
  return out;
}

async function fetchPokeapi() {
  console.log('[1/3] 取得 PokéAPI 開源圖鑑資料…');
  const [speciesCsv, namesCsv] = await Promise.all([
    get(`${POKEAPI}/pokemon_species.csv`),
    get(`${POKEAPI}/pokemon_species_names.csv`),
  ]);

  const species = parseCsv(speciesCsv);
  const names = parseCsv(namesCsv);

  const byId = new Map();
  for (const s of species) {
    byId.set(s.id, { dex: Number(s.id), id: s.identifier.replace(/-/g, ''), slug: s.identifier, names: {} });
  }
  for (const n of names) {
    const entry = byId.get(n.pokemon_species_id);
    if (!entry) continue;
    const lid = Number(n.local_language_id);
    for (const [key, id] of Object.entries(LANG)) {
      if (lid === id) entry.names[key] = n.name;
    }
  }
  console.log(`      取得 ${byId.size} 種寶可夢的官方名稱`);
  return [...byId.values()].sort((a, b) => a.dex - b.dex);
}

async function fetchWikiNames(entries) {
  console.log('[2/3] 取得 52Poké Wiki 各地區譯名（含舊譯）…');
  const titles = entries.map((e) => e.names.zhHans).filter(Boolean);
  const result = new Map();
  const BATCH = 40;
  let missing = 0;

  for (let i = 0; i < titles.length; i += BATCH) {
    const slice = titles.slice(i, i + BATCH);
    const url =
      `${WIKI_API}?action=query&prop=revisions&rvprop=content&rvslots=main` +
      `&redirects=1&format=json&formatversion=2&titles=${encodeURIComponent(slice.join('|'))}`;
    try {
      const data = await get(url, { json: true });
      // redirects 會讓標題改變，用 normalized/redirects 對回原標題
      const backMap = new Map();
      for (const r of data.query?.redirects ?? []) backMap.set(r.to, r.from);
      for (const n of data.query?.normalized ?? []) backMap.set(n.to, n.from);

      for (const page of data.query?.pages ?? []) {
        const original = backMap.get(page.title) ?? page.title;
        if (page.missing) { missing++; continue; }
        const text = page.revisions?.[0]?.slots?.main?.content;
        if (!text) { missing++; continue; }
        const parsed = parseNameSection(text);
        if (parsed) result.set(original, parsed);
      }
    } catch (e) {
      console.warn(`      批次 ${i}–${i + BATCH} 失敗（${e.message}），略過`);
    }
    process.stdout.write(`\r      ${Math.min(i + BATCH, titles.length)}/${titles.length}`);
    await sleep(250); // 對維基客氣一點
  }
  console.log(`\n      解析到 ${result.size} 頁，${missing} 頁查無名稱區塊`);
  return result;
}

function buildAliases(entries, wikiNames) {
  console.log('[3/3] 合併並去重…');
  const out = {};
  let withOld = 0;

  for (const e of entries) {
    const primary = e.names.zhHant || e.names.zhHans || e.names.en;
    const set = new Set();

    const add = (v) => {
      if (!v) return;
      const t = String(v).trim();
      if (!t || t === primary) return;
      set.add(t);
    };

    // 官方名稱（含中國大陸譯名）
    add(e.names.zhHans);
    add(e.names.zhHant);
    add(e.names.en);
    add(e.names.ja);
    add(e.names.jaHrkt);
    add(e.names.ko);

    // 52Poké 的各地區譯名：台灣舊譯、香港舊譯都在這裡
    const wiki = wikiNames.get(e.names.zhHans);
    const regions = {};
    if (wiki) {
      for (const [region, list] of Object.entries(wiki)) {
        // 只留下和現行官方名不同的，否則 1025 筆都會存一份重複資料
        const old = list.filter((n) => n && n !== primary && n !== e.names.zhHans);
        if (old.length) regions[region] = old;
        for (const n of list) add(n);
      }
      if (Object.keys(regions).length) withOld++;
    }

    out[e.id] = {
      dex: e.dex,
      primary,
      aliases: [...set],
      ...(Object.keys(regions).length ? { regions } : {}),
    };
  }

  console.log(`      ${Object.keys(out).length} 筆，其中 ${withOld} 筆帶有地區／舊譯名`);
  return out;
}

async function main() {
  const entries = await fetchPokeapi();

  let wikiNames = new Map();
  let wikiOk = false;
  if (!SKIP_WIKI) {
    try {
      wikiNames = await fetchWikiNames(entries);
      wikiOk = wikiNames.size > 0;
    } catch (e) {
      console.warn(`      52Poké 整體失敗（${e.message}），改用人工知識庫補齊`);
    }
  } else {
    console.log('[2/3] --skip-wiki：略過 52Poké');
  }

  const aliases = buildAliases(entries, wikiNames);

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(
    OUT,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        sources: {
          pokeapi: { ok: true, url: POKEAPI },
          wiki52poke: { ok: wikiOk, url: WIKI_API, pages: wikiNames.size },
        },
        entries: aliases,
      },
      null,
      0
    ),
    'utf8'
  );
  console.log(`完成 → ${OUT}`);
}

main().catch((e) => {
  console.error('抓取失敗：', e.message);
  process.exit(1);
});
