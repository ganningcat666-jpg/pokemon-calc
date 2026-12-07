# 寶可夢傷害計算器

React (Vite) + Capacitor 的 Android App。同時支援**本傳（朱／紫）**與 **Pokémon Champions** 兩套完全不同的數值系統。

推上 GitHub 後會自動編譯出 debug APK，從 Actions 的 Artifacts 下載。

---

## 核心設計：平衡更新不用改程式

Champions 的可用道具與招式會持續更新。這個專案把「會變的東西」全部趕出程式碼，分成三層：

| 層級 | 內容 | 更新方式 |
|---|---|---|
| **純資料** | roster、learnset、道具清單、招式威力／命中／PP、regulation 名單 | 改 JSON，**不發版** |
| **可參數化機制** | 麻痺發動率、擴散倍率、急所倍率、守住 PP、天氣回合數 | 改 `mechanics.json`，**不發版** |
| **全新效果** | 需要新的效果原語 | 要發版（少數情況） |

### 程式不認得任何道具或招式的名字

最容易逼人發版的寫法是把名字硬編碼進邏輯：

```js
if (item === "Choice Scarf") speed *= 1.5;   // ❌ 新道具就得改程式
```

這裡反過來，**效果是資料的欄位**，引擎只認得有限的「效果原語」：

```json
{ "id": "choicescarf", "name": { "zhHant": "講究圍巾" },
  "effects": [{ "type": "statMultiplier", "stat": "spe", "value": 1.5 },
              { "type": "lockMove", "cosmetic": true }] }
```

已實作的原語列在 [`src/engine/effects.ts`](src/engine/effects.ts)。新道具只要能用現有原語組出來，就是純資料更新。

### 優雅降級

遇到引擎不認得的 `type`，**不會壞掉也不會算錯**：照常算基礎傷害，UI 掛黃色警示說明哪個效果沒支援。
招式數值尚未確認的（例如 Champions 新招）標 `unverified: true`，顯示「資料待確認」而不是算出假數字。

### 更新怎麼送到使用者手上

```
scripts/build-data.mjs  →  public/data/*.json  →  CDN  →  App 開機背景比對
```

- `manifest.json` 帶 `schemaVersion` 與 `dataVersion`
- App 採 **stale-while-revalidate**：先用本機快取立刻可用，背景抓新版，抓到才提示套用
- **`schemaVersion` 是安全閥**：只有資料「結構」改變才會動它。舊版 App 遇到不支援的 schema 會停在最後一個相容版本，而不是被新資料炸掉
- 離線 / CDN 掛掉 → 自動退回 App 內建的那份
- **本地覆寫**：補丁當天資料還沒更新時，使用者可以自己改一筆威力，資料版本更新後自動失效

### diff 守門

`scripts/build-data.mjs` 會比對新舊資料。任一類別變動超過 25% 就 **exit 1 拒絕發布**，
上游爬蟲壞掉時 CI 會紅燈，而不是把壞資料推給所有人。

---

## 兩個平台的差別

這不是「本傳關掉個體值」，是兩套公式：

|  | 本傳（朱／紫） | Champions |
|---|---|---|
| 投資 | 努力值 252/項，總計 508，4 點一階 | **SP 32/項，總計 66，1 SP = 1 實數值** |
| 個體值 | 0–31 可調 | **固定 31，無選項** |
| 等級 | 可調 | **固定 50** |
| 性格 | 25 種 | **能力傾向 21 種**（刪掉 4 種無效果的） |
| 太晶 | 有 | **尚未實裝**（UI 自動隱藏） |
| 麻痺硬直 | 25% | **12.5%** |
| 守住 PP | 16 | **8** |
| 部分道具 | 生命寶珠／講究頭帶／突擊背心… | **不存在** |

公式（`src/engine/stats.ts`）：

```
本傳   HP   = floor((2*種族 + 個體 + floor(努力/4)) * 等級 / 100) + 等級 + 10
       其他 = floor((floor((2*種族 + 個體 + floor(努力/4)) * 等級 / 100) + 5) * 性格)

Champions  HP   = 種族 + SP + 75
           其他 = floor((種族 + SP + 20) * 能力傾向)
```

---

## 功能

- **模糊搜尋**：繁中、簡中、注音（符號或注音鍵盤鍵位）、英文、日文、韓文、**各地區舊譯名**、民間譯名、**使用者自訂別名**都能命中
- **全圖鑑**：本傳賽制有 1265 筆寶可夢（含靈獸形態、連擊流、超級進化等有獨立數值的型態）、830 招、315 特性，種族值與招式數值來自 PokéAPI
- **招式學習表**：78,543 組合。選完寶可夢，招式選單預設只列牠學得會的，一鍵可切回全部
- **全圖鑑別名表**：1025 種的官方名與台灣／香港／中國大陸舊譯名（比卡超、車厘龜、奇異種子、超夢夢、乘龍、3D龍…），搜尋結果會標示命中的是哪個名字、來自哪個地區
- **自訂別名**：在寶可夢卡片上按「＋ 自訂別名」取專屬外號，存在本機，之後打那個詞（或它的注音）就搜得到；「資料」分頁可集中管理與刪除
- **傷害計算**：16 段隨機數、屬性相剋、本系／太晶本系、天氣、場地、牆、能力階級、擴散 ×0.75、燒傷、急所
- **擊倒機率**：逐回合卷積，把剩飯回血、太陽之力自傷、氣勢披帶、文柚果一起算進去
- **配點建議**：
  - 「最少投資穩定吃下這一發」（HP 與防禦／特防聯合求解，不是各自最佳化）
  - 「最少投資穩定一刀帶走」
  - Champions 因為搜尋空間只有 33 刻度，給的是**唯一最省配點**
- **速度線**：環境每隻的最速／準速／無投資三條線，疊上圍巾、順風、麻痺、能力階級、戲法空間；反推「要贏過某隻需要幾點」
- **儲存配置**：存起來一鍵套用到攻方或守方

---

## 別名與搜尋

搜尋要能用「比卡超」找到皮卡丘、用「奉神犬」找到風速狗、用注音「ㄅㄠㄌㄨㄍㄨ」找到敗露球菇，
靠的是一張全圖鑑別名表加一張兩萬字的注音表 —— 兩張都是**資料**，不是程式。

### 資料從哪來

| 來源 | 提供 | 怎麼拿 |
|---|---|---|
| [PokéAPI](https://github.com/PokeAPI/pokeapi) 開源 CSV | 1025 種的官方繁中／簡中／日文／韓文／英文名 | `pokemon_species_names.csv` |
| 同上 | 種族值、屬性、特性名單、招式數值、學習表 | `scripts/fetch-pokedex.mjs` |
| [神奇寶貝百科 52Poké Wiki](https://wiki.52poke.com/) | 台灣／香港／中國大陸譯名，**含舊譯** | MediaWiki API 讀每頁的 `{{名字/entry}}` 結構化區塊 |
| `scripts/seed/aliases-manual.mjs` | 民間譯名、對戰圈黑話（看門狗、電摩托、香菇） | 專案內的人工知識庫 |
| [pinyin-data](https://github.com/mozillazg/pinyin-data) | 20,921 個漢字的讀音 | 拼音用標準規則換算成注音 |

`scripts/fetch-aliases.mjs` 分 26 批抓維基（每批間隔 250ms），上游掛掉只會少掉舊譯名，
不會讓整個管線失敗；人工知識庫在 `build-data.mjs` 階段才合併，所以改民間譯名不必重新連網。

### 搜尋結果會說明「為什麼命中」

輸入「奉神犬」，結果會顯示 `風速狗 [奉神犬 香港譯名]`。
輸入自訂的「火雞」，顯示 `噴火龍 [火雞 自訂]`。

### 注音為什麼要全字表

使用者自訂的別名可以是任何中文字，手寫的對照表不可能涵蓋。
注音表以注音分組存放（`{"ㄓㄨㄥ":"中忠鐘…"}`），體積只有逐字存放的四分之一（67KB），
載入時才展開。`scripts/seed/zhuyin.mjs` 的手寫表會蓋過自動產生的結果，用來修破音字。

---

## 開發

```powershell
npm install
npm run dev
```

其他指令：

| 指令 | 用途 |
|---|---|
| `npm run build` | 型別檢查 + Vite 編譯到 `dist/` |
| `npm test` | 傷害引擎的對拍測試（vitest，54 項） |
| `npm run data:build` | 重新產生 `public/data/` 的資料快照 |
| `npm run data:check` | 只檢查不寫入（CI 用，含 diff 守門） |
| `npm run data:aliases` | 重抓全圖鑑譯名表（PokéAPI + 52Poké Wiki，約 2 分鐘） |
| `npm run data:zhuyin` | 重抓並產生兩萬字注音表 |
| `npm run data:pokedex` | 重抓全圖鑑種族值／招式／特性／學習表（PokéAPI，約 20 秒） |
| `npm run data:refresh` | 以上四個一次做完 |
| `npm run cap:sync` | 編譯網頁並同步到 Android 專案 |

### 本機編譯 APK

需要 **JDK 17** 與 **Android SDK（API 34）**：

```powershell
npm run cap:sync
```

```powershell
cd android; ./gradlew assembleDebug
```

產物在 `android/app/build/outputs/apk/debug/app-debug.apk`。

---

## CI

| Workflow | 觸發 | 做什麼 |
|---|---|---|
| `.github/workflows/build.yml` | push / PR / 手動 | 資料檢查 → 型別檢查 → Vite 編譯 → `npx cap sync android` → Java 17 → `./gradlew assembleDebug` → 上傳 APK 到 Artifacts |
| `.github/workflows/data-update.yml` | 每天 / 手動 | 跑資料管線，有變動就自動 commit 進 `public/data/` |

---

## 資料來源與正確性

這個專案把資料分成兩類，分法很硬：

> **事實可以自動抓，判斷必須人寫。**

| | 誰產生 | 內容 | 可信度 |
|---|---|---|---|
| **事實** | `scripts/fetch-*.mjs` 從 PokéAPI 抓 | 種族值、屬性、特性名單、招式威力／命中／PP／優先度／打擊範圍、學習表、官方譯名 | 上游真實資料 |
| **判斷** | `scripts/seed/*.mjs` 人工維護 | 效果原語（`effects`）、道具、Champions 的 SP 制與 roster | 人工整理，需要對拍 |

### 本傳（朱／紫）

寶可夢、招式、特性、學習表都是 PokéAPI 的真實資料，不是示範資料。
`npm run data:pokedex` 會重抓，diff 守門照常把關。

**效果（`effects`）目前有 82 招、36 個特性是人工寫過的。** 其餘的招式照常算傷害
——威力與命中是官方數值，屬性相剋、本系、天氣、能力階級全都正確——
只是條件加成（拍落對有道具的目標 ×1.5、硬撐在異常狀態下加倍、雜技沒道具時加倍…）**沒有計入**，
UI 會在結果下方標明這件事。要補就是在 `scripts/seed/moves.mjs` 加 `effects`，
用得到的原語已經有的話不必改程式。

威力本來就不固定、而且還沒建模的招不會算出假數字，直接顯示「威力不固定」。

### 已建模的招式機制

| 類別 | 招式 | 怎麼算 |
|---|---|---|
| **條件加成** | 拍落、硬撐、雜技、禍不單行、報復、雪崩 | 條件成立時乘上倍率（`powerMultiplierIf`） |
| **換一個能力值算** | 撲擊（自身防禦）、欺詐（守方攻擊）、精神衝擊／神秘之劍（打物防） | 替換攻守雙方取用的實數值 |
| **必定要害** | 暗冥強擊、水流連打 | 強制套用要害倍率 |
| **固定傷害** | 地球上投、黑夜魔影（＝等級）、憤怒門牙、自然之怒、大災難（＝現有 HP 一半） | 不走傷害公式、不吃隨機數與相剋，但仍吃屬性免疫 |
| **依體重** | 打草結、踢倒（守方體重）、重磅衝撞、高溫重壓（體重比） | 分段表決定威力 |
| **依剩餘 HP** | 噴水、噴火、巨龍威能 | 威力 = 150 × 剩餘比例 |
| **連續攻擊** | 2～5 下 13 招、固定 2／3 下 8 招 | 預設 3 下可自選；機靈骰子下限 4、連續攻擊特性固定 5 |
| **威力遞增** | 三旋擊（20/40/60）、三連踢（10/20/30） | 逐下用不同威力重算再相加 |

硬撐另外帶 `ignoreBurnDrop` —— 第六世代起燒傷的物理減半對它無效，
少了這條會變成「威力 ×2 再砍一半」等於沒加成。測試裡有一項專門盯這個。

連續攻擊的區間是「單下範圍 × 段數」。每下的隨機數實際上各自獨立，
所以真實分布會比顯示的區間更集中在中間，UI 會註明這點。

**道具刻意不自動產生**：道具的價值幾乎全在 `effects` 上，
自動抓一堆沒有效果的道具只會讓使用者選了卻沒作用，比沒有更糟。
所以道具永遠只有人工表的那 25 個。

沒進 SV 的 429 筆（過去世代、超級進化）仍然留著可以算，資料裡標 `svLegal: false`。

### Champions

**完全是示範資料。** SP 制、能力傾向數量、麻痺機率、守住 PP、roster、可用道具，
來源是第三方攻略站與社群整理，不是官方文件，而且最新的來源也已經是 2026 年年中。
PokéAPI 沒有這些東西，所以補不了——寫進正式計算前請用遊戲內實際數值對拍驗證。

### 接上真正的上游

Champions 那半要接的是社群資料集，例如：

- [vbbjandrade/pokemon-champions-data](https://github.com/vbbjandrade/pokemon-champions-data) — 按 regulation 分的 roster / learnsets / moves / items
- [asayayaya/champions-calc](https://github.com/asayayaya/champions-calc) — 從 Showdown team validator 產出的合法性 `dex.json`，每日更新
- [hamtaro626/pokefilter](https://github.com/hamtaro626/pokefilter) — 把每個 regulation 釘在當時的 Showdown commit

接上之後，整個流程就會變成：上游更新 → 每日 workflow 重新產生快照 → 推上 CDN → 使用者開 App 自動拿到，
**完全不需要重新編譯 APK**。
