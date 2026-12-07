#!/usr/bin/env node
/**
 * 產生全中文字的注音對照表 scripts/seed/zhuyin.generated.json。
 *
 * 來源：mozillazg/pinyin-data（開源拼音表，CC BY 4.0 + MIT）
 * 作法：拼音 → 注音 用標準規則換算，取每個字的第一個（最常用）讀音。
 *
 * 為什麼要做這件事：
 *   使用者自訂的別名可以是任何中文字（「我的噴噴」「奶媽菇」），
 *   手寫的注音表不可能涵蓋。有了全字表，注音搜尋才對自訂別名也有效。
 *
 * scripts/seed/zhuyin.mjs 裡的手寫表會蓋過自動產生的結果，
 * 用來修正破音字（寶可夢名稱裡的讀音不一定是最常用的那個）。
 */

import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, 'seed', 'zhuyin.generated.json');
const SRC = 'https://raw.githubusercontent.com/mozillazg/pinyin-data/master/pinyin.txt';
const UA = 'pokemon-calc-data-pipeline/0.1 (open-source damage calculator)';

const INITIALS = {
  b: 'ㄅ', p: 'ㄆ', m: 'ㄇ', f: 'ㄈ',
  d: 'ㄉ', t: 'ㄊ', n: 'ㄋ', l: 'ㄌ',
  g: 'ㄍ', k: 'ㄎ', h: 'ㄏ',
  j: 'ㄐ', q: 'ㄑ', x: 'ㄒ',
  zh: 'ㄓ', ch: 'ㄔ', sh: 'ㄕ', r: 'ㄖ',
  z: 'ㄗ', c: 'ㄘ', s: 'ㄙ',
};

const FINALS = {
  a: 'ㄚ', o: 'ㄛ', e: 'ㄜ', E: 'ㄝ',
  ai: 'ㄞ', ei: 'ㄟ', ao: 'ㄠ', ou: 'ㄡ',
  an: 'ㄢ', en: 'ㄣ', ang: 'ㄤ', eng: 'ㄥ', er: 'ㄦ',
  i: 'ㄧ', ia: 'ㄧㄚ', ie: 'ㄧㄝ', iao: 'ㄧㄠ', iou: 'ㄧㄡ',
  ian: 'ㄧㄢ', in: 'ㄧㄣ', iang: 'ㄧㄤ', ing: 'ㄧㄥ', iong: 'ㄩㄥ',
  u: 'ㄨ', ua: 'ㄨㄚ', uo: 'ㄨㄛ', uai: 'ㄨㄞ', uei: 'ㄨㄟ',
  uan: 'ㄨㄢ', uen: 'ㄨㄣ', uang: 'ㄨㄤ', ueng: 'ㄨㄥ', ong: 'ㄨㄥ',
  v: 'ㄩ', ve: 'ㄩㄝ', van: 'ㄩㄢ', vn: 'ㄩㄣ',
};

/** 空韻：zhi chi shi ri zi ci si 只有聲母，沒有韻母 */
const EMPTY_RHYME = new Set(['zhi', 'chi', 'shi', 'ri', 'zi', 'ci', 'si']);

/** 無法用規則推導的單字音節 */
const WHOLE = {
  er: 'ㄦ', e: 'ㄜ', a: 'ㄚ', o: 'ㄛ', ai: 'ㄞ', ei: 'ㄟ', ao: 'ㄠ', ou: 'ㄡ',
  an: 'ㄢ', en: 'ㄣ', ang: 'ㄤ', eng: 'ㄥ', E: 'ㄝ',
  m: 'ㄇ', n: 'ㄋ', ng: 'ㄫ', hm: 'ㄏㄇ', hng: 'ㄏㄫ',
};

function pinyinToZhuyin(rawPinyin) {
  let s = rawPinyin.trim().toLowerCase();
  s = s.replace(/[üǖǘǚǜ]/g, 'v');
  const hasEHat = /[êếềểễ]/.test(s);
  s = s.replace(/[êếềểễ]/g, 'e');
  s = s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
  if (!s) return '';
  if (hasEHat && s === 'e') return 'ㄝ';

  if (EMPTY_RHYME.has(s)) return INITIALS[s.slice(0, -1)] ?? '';
  if (WHOLE[s]) return WHOLE[s];

  // y / w 開頭的音節還原成 i / u / v 開頭
  if (s[0] === 'y') {
    const rest = s.slice(1);
    if (rest.startsWith('u')) s = 'v' + rest.slice(1);      // yu→v, yue→ve, yuan→van, yun→vn
    else if (rest.startsWith('i')) s = rest;                 // yi→i, yin→in, ying→ing
    else s = 'i' + rest;                                     // ya→ia, yao→iao, you→iou…
    if (s === 'iou') s = 'iou';
    if (s === 'iu') s = 'iou';
    if (FINALS[s]) return FINALS[s];
    return FINALS[s] ?? '';
  }
  if (s[0] === 'w') {
    const rest = s.slice(1);
    s = rest.startsWith('u') ? rest : 'u' + rest;            // wu→u, wa→ua, wei→uei…
    if (s === 'ui') s = 'uei';
    if (s === 'un') s = 'uen';
    return FINALS[s] ?? '';
  }

  // 拆聲母（zh/ch/sh 要先試兩個字母）
  let initial = '';
  if (INITIALS[s.slice(0, 2)]) initial = s.slice(0, 2);
  else if (INITIALS[s[0]]) initial = s[0];
  let final = s.slice(initial.length);

  // j/q/x 後面的 u 其實是 ü
  if ('jqx'.includes(initial) && final.startsWith('u')) final = 'v' + final.slice(1);
  // 省寫還原
  if (final === 'iu') final = 'iou';
  if (final === 'ui') final = 'uei';
  if (final === 'un') final = initial && 'jqx'.includes(initial) ? 'vn' : 'uen';

  const zi = initial ? INITIALS[initial] : '';
  const zf = FINALS[final] ?? '';
  if (!zf && !zi) return '';
  return zi + zf;
}

async function main() {
  console.log('取得 pinyin-data…');
  const res = await fetch(SRC, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();

  const map = {};
  let skipped = 0;
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^U\+([0-9A-F]+):\s*([^#]+)/);
    if (!m) continue;
    const code = parseInt(m[1], 16);
    // 只收基本漢字區，擴充區的罕用字對搜尋沒幫助，徒增體積
    if (code < 0x4e00 || code > 0x9fff) continue;
    const first = m[2].split(',')[0];
    const zhuyin = pinyinToZhuyin(first);
    if (!zhuyin) { skipped++; continue; }
    map[String.fromCodePoint(code)] = zhuyin;
  }

  // 以注音分組存放：{"ㄓㄨㄥ":"中忠鐘…"}。
  // 同樣的資訊，體積只有逐字存放的四分之一，客戶端載入時展開成 字→注音。
  const grouped = {};
  for (const [ch, zy] of Object.entries(map)) grouped[zy] = (grouped[zy] ?? '') + ch;

  const json = JSON.stringify(grouped);
  writeFileSync(OUT, json, 'utf8');
  console.log(`完成：${Object.keys(map).length} 字 / ${Object.keys(grouped).length} 種注音，${skipped} 字無法換算，${(json.length / 1024).toFixed(0)}KB`);
  console.log(`→ ${OUT}`);

  // 抽樣自我檢查
  const checks = { 中: 'ㄓㄨㄥ', 火: 'ㄏㄨㄛ', 噴: 'ㄆㄣ', 龍: 'ㄌㄨㄥ', 鬼: 'ㄍㄨㄟ', 熊: 'ㄒㄩㄥ', 月: 'ㄩㄝ', 耿: 'ㄍㄥ', 壽: 'ㄕㄡ', 司: 'ㄙ' };
  const bad = Object.entries(checks).filter(([c, want]) => map[c] !== want);
  if (bad.length) {
    console.warn('抽樣檢查不符：', bad.map(([c, w]) => `${c} 期望 ${w} 得到 ${map[c]}`).join('；'));
    process.exitCode = 1;
  } else {
    console.log('抽樣檢查通過');
  }
}

main().catch((e) => {
  console.error('失敗：', e.message);
  process.exit(1);
});
