/**
 * 資料載入器 —— 「平衡更新不用發版」的客戶端部分。
 *
 * 載入策略 stale-while-revalidate：
 *   1. 先用本地快取（有的話）→ 畫面立刻可用，離線也能用
 *   2. 沒有快取就用 App 內建的那份（dist/data/，隨 APK 一起打包）
 *   3. 背景去 CDN 抓 manifest，比對 dataVersion
 *   4. 有新版且 schemaVersion 在支援範圍內 → 下載、寫入快取、通知 UI「有新資料」
 *
 * schemaVersion 是關鍵的安全閥：
 *   只有資料「結構」改變才會動到它。舊版 App 遇到不支援的 schema 會停在
 *   最後一個相容版本，而不是被新資料炸掉。
 */

import type { AliasTable, Manifest, RegulationData, SharedData, ZhuyinGrouped } from './types';

/** 這版 App 能讀的 schema 範圍。資料檔超出範圍就不套用。 */
export const SUPPORTED_SCHEMA = { min: 1, max: 2 };

/** 內建資料的位置（相對路徑，Capacitor 的 file:// 也能讀）。 */
const BUNDLED_BASE = './data';

const KEY = {
  manifest: 'pokecalc.data.manifest',
  shared: 'pokecalc.data.shared',
  aliases: 'pokecalc.data.aliases',
  zhuyin: 'pokecalc.data.zhuyin',
  reg: (id: string) => `pokecalc.data.reg.${id}`,
  remoteBase: 'pokecalc.settings.remoteBase',
  lastCheck: 'pokecalc.data.lastCheck',
};

/** 預設的資料 CDN。換成你自己的 GitHub Pages / R2 位址即可。 */
export const DEFAULT_REMOTE_BASE = 'https://example.invalid/pokemon-calc-data';

export type DataSource = 'cache' | 'bundled' | 'remote';

export interface DataBundle {
  manifest: Manifest;
  shared: SharedData;
  /** 全圖鑑別名表；schema v1 的資料沒有這個，會是 null */
  aliases: AliasTable | null;
  /** 展開後的 字 → 注音 對照表 */
  zhuyin: Record<string, string>;
  /** 未展開的分組格式，寫入快取時用（展開後會大四倍） */
  zhuyinRaw?: ZhuyinGrouped | null;
  regulation: RegulationData;
  source: DataSource;
}

/**
 * 把分組格式 { "ㄓㄨㄥ": "中忠鐘…" } 展開成 { "中": "ㄓㄨㄥ", … }。
 * 手寫的破音字修正最後蓋上去。
 */
export function expandZhuyin(
  grouped: ZhuyinGrouped | null, overrides: Record<string, string> = {}
): Record<string, string> {
  const out: Record<string, string> = {};
  if (grouped) {
    for (const [zhuyin, chars] of Object.entries(grouped)) {
      for (const ch of chars) out[ch] = zhuyin;
    }
  }
  return { ...out, ...overrides };
}

export interface UpdateInfo {
  manifest: Manifest;
  changelog: string[];
}

// --- 小工具 ------------------------------------------------------------

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false; // 容量滿或隱私模式：不讓它中斷流程
  }
}

function parse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** dataVersion 格式為 YYYY.MM.DD-N，先比日期再比流水號。 */
export function isNewer(candidate: string, current: string): boolean {
  const split = (v: string): [string, number] => {
    const i = v.lastIndexOf('-');
    return i === -1 ? [v, 0] : [v.slice(0, i), Number(v.slice(i + 1)) || 0];
  };
  const [dateA, seqA] = split(candidate);
  const [dateB, seqB] = split(current);
  if (dateA !== dateB) return dateA > dateB;
  return seqA > seqB;
}

export function schemaSupported(m: Manifest): boolean {
  return m.schemaVersion >= SUPPORTED_SCHEMA.min && m.schemaVersion <= SUPPORTED_SCHEMA.max;
}

async function fetchJson<T>(url: string, timeoutMs = 8000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

// --- 設定 --------------------------------------------------------------

export function getRemoteBase(): string {
  return safeGet(KEY.remoteBase) ?? DEFAULT_REMOTE_BASE;
}

export function setRemoteBase(base: string): void {
  safeSet(KEY.remoteBase, base.replace(/\/+$/, ''));
}

// --- 載入 --------------------------------------------------------------

/** 讀內建資料（APK 裡的那份）。 */
async function loadFromBase(base: string, regId?: string): Promise<Omit<DataBundle, 'source'>> {
  const manifest = await fetchJson<Manifest>(`${base}/manifest.json`);
  if (!schemaSupported(manifest)) {
    throw new Error(
      `資料 schema v${manifest.schemaVersion} 超出此版 App 支援範圍（v${SUPPORTED_SCHEMA.min}–v${SUPPORTED_SCHEMA.max}），請更新 App。`
    );
  }
  const wanted = regId ?? manifest.defaultRegulation;
  const entry = manifest.regulations.find((r) => r.id === wanted) ?? manifest.regulations[0];
  if (!entry) throw new Error('manifest 裡沒有任何賽制資料。');

  // 別名表與注音表是加分項，缺了只是搜尋少幾種打法，不該讓整個 App 起不來
  const [shared, regulation, aliases, zhuyinGrouped] = await Promise.all([
    fetchJson<SharedData>(`${base}/${manifest.shared}`),
    fetchJson<RegulationData>(`${base}/${entry.file}`),
    optional<AliasTable>(manifest.aliases && `${base}/${manifest.aliases}`),
    optional<ZhuyinGrouped>(manifest.zhuyin && `${base}/${manifest.zhuyin}`),
  ]);

  return {
    manifest,
    shared,
    aliases,
    zhuyin: expandZhuyin(zhuyinGrouped, shared.zhuyinOverrides),
    zhuyinRaw: zhuyinGrouped,
    regulation,
  };
}

/** 抓得到就回資料，抓不到回 null —— 給非必要的資料檔用。 */
async function optional<T>(url: string | undefined | null | false): Promise<T | null> {
  if (!url) return null;
  try {
    return await fetchJson<T>(url);
  } catch {
    return null;
  }
}

/** 從快取組出一份資料；缺任何一塊就回 null。 */
function loadFromCache(regId?: string): Omit<DataBundle, 'source'> | null {
  const manifest = parse<Manifest>(safeGet(KEY.manifest));
  if (!manifest || !schemaSupported(manifest)) return null;
  const shared = parse<SharedData>(safeGet(KEY.shared));
  if (!shared) return null;
  const wanted = regId ?? manifest.defaultRegulation;
  const regulation = parse<RegulationData>(safeGet(KEY.reg(wanted)));
  if (!regulation) return null;
  const aliases = parse<AliasTable>(safeGet(KEY.aliases));
  const zhuyinGrouped = parse<ZhuyinGrouped>(safeGet(KEY.zhuyin));
  return {
    manifest, shared, regulation, aliases,
    zhuyin: expandZhuyin(zhuyinGrouped, shared.zhuyinOverrides),
    zhuyinRaw: zhuyinGrouped,
  };
}

/**
 * 開機載入：快取優先，沒有才用內建。
 * 永遠會回傳可用的資料（除非連內建的都壞了），絕不會卡在載入畫面。
 */
export async function loadInitial(regId?: string): Promise<DataBundle> {
  // 先看一眼 App 內建的 manifest（本機檔案，很便宜）。
  // 使用者更新 App 之後，內建資料會比快取新 —— 這時一定要用內建的那份，
  // 否則新版 App 會一直讀到舊 schema 的快取，白白少掉新資料。
  let bundledManifest: Manifest | null = null;
  try {
    bundledManifest = await fetchJson<Manifest>(`${BUNDLED_BASE}/manifest.json`);
  } catch {
    bundledManifest = null;
  }

  const cachedManifest = parse<Manifest>(safeGet(KEY.manifest));
  const cacheUsable =
    !!cachedManifest &&
    schemaSupported(cachedManifest) &&
    (!bundledManifest || !isNewer(bundledManifest.dataVersion, cachedManifest.dataVersion));

  if (cacheUsable) {
    const cached = loadFromCache(regId);
    if (cached) return { ...cached, source: 'cache' };
  }

  // 快取沒有、壞了或過期 → 用內建的，並覆寫快取
  const bundled = await loadFromBase(BUNDLED_BASE, regId);
  clearCache();
  cacheBundle(bundled);
  return { ...bundled, source: 'bundled' };
}

/** 切換賽制：先找快取，再找內建，最後才連線抓。 */
export async function loadRegulation(manifest: Manifest, regId: string): Promise<RegulationData> {
  const cached = parse<RegulationData>(safeGet(KEY.reg(regId)));
  if (cached) return cached;
  const entry = manifest.regulations.find((r) => r.id === regId);
  if (!entry) throw new Error(`找不到賽制 ${regId}`);
  try {
    return await fetchJson<RegulationData>(`${BUNDLED_BASE}/${entry.file}`);
  } catch {
    const data = await fetchJson<RegulationData>(`${getRemoteBase()}/${entry.file}`);
    safeSet(KEY.reg(regId), JSON.stringify(data));
    return data;
  }
}

function cacheBundle(bundle: Omit<DataBundle, 'source'>): void {
  safeSet(KEY.manifest, JSON.stringify(bundle.manifest));
  safeSet(KEY.shared, JSON.stringify(bundle.shared));
  safeSet(KEY.reg(bundle.regulation.id), JSON.stringify(bundle.regulation));
  if (bundle.aliases) safeSet(KEY.aliases, JSON.stringify(bundle.aliases));
  if (bundle.zhuyinRaw) safeSet(KEY.zhuyin, JSON.stringify(bundle.zhuyinRaw));
}

// --- 背景更新 ----------------------------------------------------------

/**
 * 背景檢查有沒有新資料。失敗（離線、CDN 掛掉）就安靜地回 null，
 * 使用者繼續用手上的資料，不會看到錯誤畫面。
 */
export async function checkForUpdate(current: Manifest): Promise<UpdateInfo | null> {
  const base = getRemoteBase();
  try {
    const remote = await fetchJson<Manifest>(`${base}/manifest.json`, 6000);
    safeSet(KEY.lastCheck, new Date().toISOString());
    if (!schemaSupported(remote)) return null; // 舊版 App：安靜地停在相容版本
    if (!isNewer(remote.dataVersion, current.dataVersion)) return null;
    return { manifest: remote, changelog: remote.changelog ?? [] };
  } catch {
    return null;
  }
}

/** 下載並套用更新。回傳套用後的資料。 */
export async function applyUpdate(update: UpdateInfo, regId: string): Promise<DataBundle> {
  const base = getRemoteBase();
  const manifest = update.manifest;
  const entry = manifest.regulations.find((r) => r.id === regId) ?? manifest.regulations[0];

  const [shared, regulation, aliases, zhuyinGrouped] = await Promise.all([
    fetchJson<SharedData>(`${base}/${manifest.shared}`),
    fetchJson<RegulationData>(`${base}/${entry.file}`),
    optional<AliasTable>(manifest.aliases && `${base}/${manifest.aliases}`),
    optional<ZhuyinGrouped>(manifest.zhuyin && `${base}/${manifest.zhuyin}`),
  ]);

  const bundle = {
    manifest, shared, regulation, aliases,
    zhuyin: expandZhuyin(zhuyinGrouped, shared.zhuyinOverrides),
    zhuyinRaw: zhuyinGrouped,
  };
  cacheBundle(bundle);
  return { ...bundle, source: 'remote' as const };
}

export function getLastCheck(): string | null {
  return safeGet(KEY.lastCheck);
}

/** 清掉所有快取，下次開機回到 App 內建的那份。 */
export function clearCache(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('pokecalc.data.')) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* 忽略 */
  }
}
