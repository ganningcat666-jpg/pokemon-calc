/**
 * Pokémon Champions 賽制 M-D 的可用寶可夢。
 *
 * 來源：Serebii「Regular Roster M-D」（2026-12-02 ～ 2027-03-03）
 *   https://www.serebii.net/pokemonchampions/recruit/regularrosterm-d.shtml
 * 賽制說明：https://www.serebii.net/pokemonchampions/rankedbattle/regulationm-d.shtml
 * 格式規則：https://victoryroad.pro/champions-regulations/
 * 抓取日期：2026-12-08
 *
 * 原頁面是 305 列（293 筆一般 + 13 筆固定性格的「特別寶可夢」，甲賀忍蛙重複）。
 * 對應到我們的 id 之後是 286 筆 —— 少掉的是**純外觀型態**：
 * 花潔夫人的花色、彩粉蝶的花紋、霜奶仙的奶油、多麗米亞的造型、一家鼠的家庭成員數、
 * 米立龍的三種姿勢……這些在資料管線就被折疊成同一筆（種族值、屬性、特性全都一樣，
 * 算傷害不會有任何差別）。有實際差異的型態（帕底亞肯泰羅三種、南瓜怪人四種大小、
 * 怒鸚哥三種羽色、超能妙喵公母）都分開留著。
 *
 * **超級進化不在這張表裡**：賽制頁只寫「前一賽制的全部超級進化都可用，再加 4 個新的」，
 * 沒有逐一列出的來源。所以 build-data 改成「roster species 的超級進化型態一律收」，
 * 由上游（PokéAPI 已經收錄 Champions 時代的超級進化，例如 Mega 超能妙喵、Mega 米立龍）決定有哪些。
 * 這是推論不是抄來的，要是日後官方公布逐一名單，直接改成寫死的清單會更準。
 */

export const championsRoster = {
  regulation: 'M-D',
  startsAt: '2026-12-02',
  endsAt: '2027-03-03',
  source: 'https://www.serebii.net/pokemonchampions/recruit/regularrosterm-d.shtml',
  /** roster species 的超級進化型態一律收（理由見上面）。 */
  includeMegaForms: true,
  ids: [
  "venusaur", "charizard", "blastoise", "beedrill",
  "pidgeot", "arbok", "pikachu", "raichu",
  "raichualola", "clefable", "ninetales", "ninetalesalola",
  "wigglytuff", "vileplume", "persian", "persianalola",
  "arcanine", "arcaninehisui", "alakazam", "machamp",
  "victreebel", "slowbro", "slowbrogalar", "farfetchd",
  "gengar", "kangaskhan", "starmie", "mrmime",
  "pinsir", "tauros", "taurospaldeaaquabreed", "taurospaldeablazebreed",
  "taurospaldeacombatbreed", "gyarados", "ditto", "vaporeon",
  "jolteon", "flareon", "aerodactyl", "snorlax",
  "dragonite", "meganium", "typhlosion", "typhlosionhisui",
  "feraligatr", "ariados", "ampharos", "azumarill",
  "politoed", "espeon", "umbreon", "slowking",
  "slowkinggalar", "forretress", "steelix", "qwilfish",
  "scizor", "heracross", "skarmory", "houndoom",
  "tyranitar", "sceptile", "blaziken", "swampert",
  "pelipper", "gardevoir", "sableye", "mawile",
  "aggron", "medicham", "manectric", "swalot",
  "sharpedo", "camerupt", "torkoal", "grumpig",
  "flygon", "altaria", "zangoose", "seviper",
  "milotic", "castform", "kecleon", "banette",
  "chimecho", "absol", "glalie", "salamence",
  "metagross", "regirock", "regice", "registeel",
  "latias", "latios", "torterra", "infernape",
  "empoleon", "staraptor", "luxray", "roserade",
  "rampardos", "bastiodon", "lopunny", "spiritomb",
  "garchomp", "lucario", "hippowdon", "toxicroak",
  "abomasnow", "weavile", "rhyperior", "leafeon",
  "glaceon", "gliscor", "mamoswine", "porygonz",
  "gallade", "froslass", "rotom", "rotomfan",
  "rotomfrost", "rotomheat", "rotommow", "rotomwash",
  "heatran", "regigigas", "serperior", "emboar",
  "samurott", "samurotthisui", "watchog", "liepard",
  "simisage", "simisear", "simipour", "musharna",
  "excadrill", "audino", "conkeldurr", "scolipede",
  "whimsicott", "krookodile", "scrafty", "cofagrigus",
  "garbodor", "zoroark", "zoroarkhisui", "reuniclus",
  "vanilluxe", "emolga", "eelektross", "chandelure",
  "beartic", "cryogonal", "stunfisk", "stunfiskgalar",
  "golurk", "hydreigon", "volcarona", "cobalion",
  "terrakion", "virizion", "chesnaught", "delphox",
  "greninja", "greninjabattlebond", "diggersby", "talonflame",
  "vivillon", "pyroar", "florges", "gogoat",
  "pangoro", "furfrou", "meowstic", "meowsticfemale",
  "aegislash", "aromatisse", "slurpuff", "malamar",
  "barbaracle", "dragalge", "clawitzer", "heliolisk",
  "tyrantrum", "aurorus", "sylveon", "hawlucha",
  "dedenne", "goodra", "goodrahisui", "klefki",
  "trevenant", "gourgeist", "gourgeistlarge", "gourgeistsmall",
  "gourgeistsuper", "avalugg", "avalugghisui", "noivern",
  "decidueye", "decidueyehisui", "incineroar", "primarina",
  "toucannon", "crabominable", "lycanroc", "lycanrocdusk",
  "lycanrocmidnight", "toxapex", "mudsdale", "araquanid",
  "salazzle", "tsareena", "oranguru", "passimian",
  "golisopod", "mimikyu", "drampa", "kommoo",
  "rillaboom", "cinderace", "inteleon", "corviknight",
  "thievul", "flapple", "appletun", "sandaconda",
  "toxtricity", "toxtricitylowkey", "grapploct", "polteageist",
  "hatterene", "grimmsnarl", "perrserker", "sirfetchd",
  "mrrime", "runerigus", "alcremie", "falinks",
  "pincurchin", "indeedee", "indeedeefemale", "morpeko",
  "dragapult", "regieleki", "regidrago", "wyrdeer",
  "kleavor", "basculegion", "basculegionfemale", "sneasler",
  "overqwil", "meowscarada", "skeledirge", "quaquaval",
  "pawmot", "maushold", "arboliva", "squawkabilly",
  "squawkabillywhiteplumage", "squawkabillyyellowplumage", "garganacl", "armarouge",
  "ceruledge", "bellibolt", "mabosstiff", "grafaiai",
  "scovillain", "espathra", "tinkaton", "palafin",
  "orthworm", "glimmora", "houndstone", "flamigo",
  "dondozo", "tatsugiri", "annihilape", "farigiraf",
  "kingambit", "baxcalibur", "gholdengo", "sinistcha",
  "archaludon", "hydrapple",
  ],
};
