/**
 * 上游抓取的共用工具：HTTP、CSV 解析、節流。
 *
 * fetch-aliases.mjs 與 fetch-pokedex.mjs 共用這裡的東西。
 * 這個檔案不該有任何「寶可夢知識」，只負責把 bytes 變成 rows。
 */

export const UA = 'pokemon-calc-data-pipeline/0.1 (open-source damage calculator)';

/** PokéAPI 的開源 CSV（同一份資料也是 pokeapi.co 背後的來源）。 */
export const POKEAPI = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv';

/** PokéAPI languages.csv 的語言代號。 */
export const LANG = { jaHrkt: 1, ko: 3, zhHant: 4, en: 9, ja: 11, zhHans: 12 };

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function get(url, { json = false, timeout = 60000 } = {}) {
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

/**
 * CSV 解析。PokéAPI 的檔案多半很單純，但名稱欄位可能含逗號與引號，
 * 所以還是正經走一次狀態機，不要用 split(',')。
 */
export function parseCsv(text) {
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

/** 抓一張 PokéAPI CSV 並解析。 */
export async function csv(name) {
  const text = await get(`${POKEAPI}/${name}.csv`);
  const rows = parseCsv(text);
  console.log(`[csv] ${name}: ${rows.length} 列`);
  return rows;
}

/** 依 key 分組。 */
export function groupBy(rows, key) {
  const out = new Map();
  for (const r of rows) {
    const k = r[key];
    let list = out.get(k);
    if (!list) out.set(k, (list = []));
    list.push(r);
  }
  return out;
}

/** id -> identifier 的對照表。 */
export function identifierMap(rows, idKey = 'id', valueKey = 'identifier') {
  return new Map(rows.map((r) => [r[idKey], r[valueKey]]));
}
