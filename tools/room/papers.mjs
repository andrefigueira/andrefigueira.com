// Everything printed, typed or handwritten in the room, laid out as HTML and
// photographed by headless Chrome into one atlas. Writes build/papers.png and
// build/papers.json (rects in pixels, sizes in centimetres).
// Run: node papers.mjs
import { execFileSync } from "node:child_process";
import { writeFileSync, existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const build = join(here, "build");
const CODE = process.env.CODE_DIR ?? join(process.env.HOME, "Code");
const img = (p) => `file://${CODE}/${p}`;
const VM = "voidmodestudios.com/src/assets/projects";
const TK = "taken-unreal/threejs/public/textures";

const photo = (src, note = "", pos = "center", filter = "", size = "cover") =>
  `<div class="photo"><div class="im" style="background-image:url('${src}');background-position:${pos};background-size:${size};filter:${filter}"></div><p>${note}</p></div>`;
const bw = "grayscale(1) contrast(1.15) sepia(.18)";

// [name, width cm, height cm, px per cm, html]
const items = [
  ["portrait", 17, 21, 16, photo(img("andrefigueira.com/public/profile.jpg"), "me, apparently", "center 20%", "contrast(1.05) sepia(.12)")],
  ["clip7b", 26, 31, 16, `<div class="news"><small>THE LOYALTY TIMES &nbsp; Guildford, Surrey</small><h1>SEVEN BILLION EVENTS A YEAR</h1><h2>Nobody at the till noticed, which was the point</h2><div class="cols"><p>Every time a shopper at Tesco, ASDA or Loblaws scanned a loyalty card, something had to write it down. From 2016 to 2026 that something was built at Eagle Eye Solutions.</p><p>The event system grew to more than seven billion events a year. The Go framework underneath it moved services out of an old PHP application one at a time.</p><p>The wallet engine was swapped while the shops stayed open. The brief asked for zero downtime and got it.</p></div></div>`],
  ["taken", 22, 15.5, 16, photo(img(`${VM}/taken/taken.jpg`), "Montana. not a weather balloon", "40% center", "grayscale(.55) contrast(1.2) brightness(1.5)")],
  ["saturn", 20, 14.5, 16, photo(img(`${VM}/solar/solar-poster.jpg`), "still my favourite", "70% center", "brightness(1.25)")],
  ["kumite", 18, 13, 16, photo(img(`${VM}/kumite/kumite.jpg`), "Dave is not okay", "30% center")],
  ["card2003", 15, 9.5, 16, `<div class="card"><b>2003</b><p>First software somebody paid for. Self-taught, so nobody had told me it was hard.</p></div>`],
  ["card2006", 15, 9.5, 16, `<div class="card"><b>2006</b><p>Went out on my own as Polyxmedia. It's called Voidmode Studios now.</p></div>`],
  ["card2014", 15, 9.5, 16, `<div class="card"><b>2014</b><p>Watchshop, Reading. Rebuilt the whole shop while it was still selling watches.</p></div>`],
  ["card2022", 15, 9.5, 16, `<div class="card"><b>2022</b><p>Trap Music Museum, Atlanta. Tills, tickets and waivers in one place.</p></div>`],
  ["postcard", 18, 12.5, 16, `<div class="post"><div class="sea"></div><i>Greetings from</i><b>HELSINKI</b><p>2026. Head of Engineering, FootBalance</p></div>`],
  ["map", 30, 30, 16, `<div class="pic" style="background-image:url('${img(`${TK}/farm_map.jpg`)}')"><svg viewBox="0 0 100 100"><circle cx="54" cy="35" r="9" fill="none" stroke="#b3140f" stroke-width="1.1"/><path d="M63 40 L73 50 L70 51 M73 50 L74 47" fill="none" stroke="#b3140f" stroke-width="1"/><text x="67" y="57" class="pen" font-size="6.4" fill="#b3140f">here, twice</text></svg></div>`],
  ["stickyq", 7.6, 7.6, 22, `<div class="sticky y"><p>what is a system made of, all the way down?</p></div>`],
  ["stickycall", 7.6, 7.6, 22, `<div class="sticky b"><p>call after dark<br><b>020 7946 0113</b></p></div>`],
  ["stickypc", 7.6, 7.6, 22, `<div class="sticky y"><p>password is NOT on this note<br><br>type help</p></div>`],
  ["stickytv", 7.6, 7.6, 22, `<div class="sticky g"><p>why does ch 13 get a picture? there is no ch 13</p></div>`],
  ["clipfarm", 21, 14.5, 14, `<div class="news sm"><h1>LIGHTS OVER FARM, AGAIN</h1><div class="cols"><p>Residents near Coldwater report a silent light above the corn for the third night running. The sheriff asks callers to stop describing it as "the usual one".</p><p>A second light was seen standing still over the lake. It left when a dog barked at it.</p></div></div>`],
  ["clipsolar", 21, 14.5, 14, `<div class="news sm"><h1>SOLAR SYSTEM BUILT IN BROWSER</h1><div class="cols"><p>Eight planets, working gravity, no installation. Visitors may now land on the Moon during office hours.</p><p>Pluto was contacted for comment. A reply is expected in about four and a half hours.</p></div></div>`],
  ["clipdave", 21, 14.5, 14, `<div class="news sm"><h1>FIGHT COMMENTATOR "FINE", SAYS COMMENTATOR</h1><div class="cols"><p>Dave, voice of the Kumite, has denied falling apart on air. He then fell apart on air.</p><p>The Iron Hat remains undefeated on the top floor.</p></div></div>`],
  ["sums", 15, 9.5, 16, `<div class="card"><b>the sums</b><p>7,000,000,000 a year is 222 every second. Including Christmas Day.</p></div>`],
  ["memo", 21, 29.7, 15, `<div class="memo"><h3>MEMORANDUM</h3><p>TO: Whoever is reading this<br>FROM: The basement<br>RE: The state of the office</p><p>The cabinets are in order. Please keep them that way.</p><p>The projector works if you are patient with it. The carousel holds nine slides. I only loaded eight.</p><p>Facilities have asked again who keeps throwing pencils at the ceiling. I have told them it is under investigation.</p><p>The bottom drawer on the right is locked. I do not remember locking it.</p><p style="margin-top:26px" class="pen big">A.</p></div>`],
  ["page2", 21, 29.7, 11, `<div class="memo"><p>${"The lights went out at 22:13 and came back at 22:22. The clock on the wall lost nothing. My watch lost nine minutes. ".repeat(5)}</p><p>${"Checked the breaker. Checked the window. Checked the drawer. ".repeat(5)}</p></div>`],
  ["legal", 21, 29.7, 13, `<div class="legal pen"><p>loose ends</p><p>1. poster keeps moving</p><p>2. who is ringing at night</p><p>3. torch isn't a normal torch</p><p>4. count the slides again</p><p>5. FIGURINE. was on the shelf???</p><p>6. what year did all this start</p></div>`],
  ["nameplate", 24, 5.4, 26, `<div class="plate">ANDRÉ FIGUEIRA</div>`],
  ["ufo1", 20, 15, 13, photo(img(`${TK}/hf_poster_notalone.webp`), "1950", "50% 27%", bw, "150%")],
  ["ufo2", 20, 15, 13, photo(img(`${VM}/taken/abduction.webp`), "farm, 2 am", "60% 30%", bw)],
  ["ufo3", 20, 15, 13, photo(img(`${VM}/worldhistory/scene-pyramid.jpg`), "no they didn't", "40% 40%", bw)],
  ["ufo4", 20, 15, 13, photo(img(`${VM}/solar/moon.webp`), "nobody home", "center", bw)],
  ["calendar", 26, 30, 13, `<div class="cal"><h4>DECEMBER</h4><div>${Array.from({ length: 35 }, (_, i) => `<span>${i > 0 && i < 32 ? i : ""}${i === 13 ? "<em>X</em>" : ""}</span>`).join("")}</div></div>`],
  ["boxA", 24, 11, 14, `<div class="lab"><b>EVIDENCE</b>the early years<br>PHP, mostly</div>`],
  ["boxB", 24, 11, 14, `<div class="lab"><b>EVIDENCE</b>side projects<br>A to F</div>`],
  ["boxC", 24, 11, 14, `<div class="lab"><b>EVIDENCE</b>side projects<br>G to Z, overflow</div>`],
  ["boxD", 24, 11, 14, `<div class="lab"><b>DO NOT OPEN</b>node_modules</div>`],
  ...["UNEXPLAINED", "GAMES", "TOOLS", "THINGS THAT TALK", "DAY JOBS", "CLIENTS", "RESEARCH", "&#9608;&#9608;&#9608;&#9608;&#9608;&#9608;"].map((t, i) => [`drawer${i}`, 8.4, 4.4, 34, `<div class="tab" style="font-size:${t.length > 12 ? 27 : 36}px">${t}</div>`]),
  ...[
    ["CACHE INVALIDATION", "VOL. 2", "#27382f", "#d8c79a"], ["OFF BY ONE", "", "#7b1f1a", "#efe2c4"], ["HOW TO NAME THINGS", "", "#22304a", "#d9cfae"],
    ["MONTANA ROAD ATLAS", "1985", "#a5752c", "#1d1509"], ["THE SHAPE OF INFORMATION", "", "#1c1c1f", "#c9b77f"], ["GO, MOSTLY", "", "#33565c", "#ece3c9"],
    ["ORBITS", "tables", "#8d8a7d", "#1d1d1b"], ["CONSCIOUSNESS", "a mess", "#4a2440", "#e5d6b5"], ["POSTGRES", "", "#2c4257", "#ebe4cf"], ["WHAT THE STICK MAN SAW", "", "#c9bea0", "#8d1712"],
  ].map(([t, s, bg, fg], i) => [`book${i}`, 21.5, 3.4, 22, `<div class="spine" style="background:${bg};color:${fg}"><b>${t}</b><small>${s}</small></div>`]),
];

const SIZE = 2048;
const PAD = 5;
const rects = {};
let x = PAD, y = PAD, rowH = 0;
let html = "";
for (const it of [...items].sort((a, b) => b[2] * b[3] - a[2] * a[3])) {
  const [name, wcm, hcm, d, body] = it;
  const w = Math.round(wcm * d), h = Math.round(hcm * d);
  if (x + w + PAD > SIZE) { x = PAD; y += rowH + PAD * 2; rowH = 0; }
  if (y + h + PAD > SIZE) throw new Error(`atlas full at ${name}`);
  rects[name] = { x, y, w, h, cm: [wcm, hcm] };
  html += `<div class="it" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${body}</div>`;
  x += w + PAD * 2; rowH = Math.max(rowH, h);
}

const css = `
*{margin:0;box-sizing:border-box}html,body{width:${SIZE}px;height:${SIZE}px;background:#b9b1a0;overflow:hidden}
.it{position:absolute;overflow:hidden;font-family:'Courier Prime',monospace;color:#1b1814}
.it>div{width:100%;height:100%}
.pen{font-family:'Reenie Beanie',cursive}.big{font-size:64px!important}
.photo{background:#e9e4d6;padding:6%;display:flex;flex-direction:column;box-shadow:inset 0 0 30px #8a7a5530}
.photo .im{flex:1;background-size:cover;box-shadow:inset 0 0 0 1px #0004}
.photo p{font:28px/1 'Reenie Beanie';text-align:center;padding-top:8px;color:#2a2a3a;height:34px;white-space:nowrap}
.news{background:linear-gradient(100deg,#d9cfb2,#e2d9be 40%,#cfc3a1);padding:18px 20px;font-family:'Old Standard TT',serif;color:#201c15}
.news small{display:block;border-bottom:2px solid;border-top:1px solid;padding:3px 0;font-size:12px}
.news h1{font:700 43px/.94 'Old Standard TT';padding:10px 0 6px}.news h2{font:italic 400 20px/1.1 'Old Standard TT';padding-bottom:10px}
.sm h1{font-size:25px!important;padding:0 0 7px!important}.sm{padding:13px 15px!important}.sm .cols{font-size:12.5px}
.cols{columns:2;column-gap:16px;font-size:14px;line-height:1.2}.cols p{margin-bottom:7px}
.card{background:repeating-linear-gradient(#efe9d8 0 23px,#a9b8c4 23px 24px);padding:9px 14px;border-top:0}
.card b{font:700 32px/1 'Courier Prime';color:#9c1c14;display:block;height:36px}.card p{font:27px/24px 'Reenie Beanie';color:#1d2340}
.post{background:#0f3f5c;color:#f4ead0;padding:16px 18px;position:relative;border:7px solid #ece5d2}
.post .sea{position:absolute;inset:0;background:linear-gradient(#e2a25c 0,#d9774a 34%,#214e63 35%,#0d2c3f)}
.post i,.post b,.post p{position:relative;display:block}.post i{font:26px 'Reenie Beanie'}.post b{font:700 50px/1 'Archivo Narrow';}
.post p{position:absolute;bottom:10px;left:16px;font:27px/1 'Reenie Beanie'}
.pic{background-size:cover;position:relative}.pic svg{position:absolute;inset:0}
.sticky{padding:12px 14px;font:27px/.98 'Reenie Beanie';color:#20242e}.sticky b{font-weight:400;font-size:30px;white-space:nowrap}
.y{background:linear-gradient(170deg,#e9d766,#dcc64c)}.b{background:linear-gradient(170deg,#92c1cf,#7fb0c0)}.g{background:linear-gradient(170deg,#b9d083,#a7c06d)}
.memo{background:#e8e2d1;padding:30px 28px;font-size:14px;line-height:1.36}.memo h3{font-size:22px;padding-bottom:14px}.memo p{margin-bottom:12px}
.legal{background:repeating-linear-gradient(#e6d779 0 27px,#9db4b8 27px 28px);padding:28px 8px 0 42px;font-size:26px;line-height:28px;color:#1f2850;box-shadow:inset 34px 0 0 -32px #b4453a}.legal p{margin-bottom:22px}
.plate{background:linear-gradient(#3b2a18,#2a1c10);color:#d9b970;font:700 58px/140px 'Archivo Narrow';text-align:center;border:5px solid #b8944b}
.cal{background:#e9e5d9;padding:14px}.cal h4{font:700 44px 'Archivo Narrow';color:#9c1c14}.cal div{display:grid;grid-template-columns:repeat(7,1fr);height:78%;border:1px solid #555}
.cal span{border:1px solid #888;font:15px 'Archivo Narrow';padding:3px;position:relative}.cal em{position:absolute;inset:0;font:62px/56px 'Reenie Beanie';color:#b3140f;text-align:center}
.lab{background:#ece6d6;padding:12px 18px;font-size:27px;line-height:1.12;border:3px solid #7d2018}.lab b{display:block;font-size:34px;color:#7d2018}
.tab{background:#e6dcc0;display:grid;place-items:center;font-weight:700;white-space:nowrap}
.spine{display:flex;align-items:center;justify-content:space-between;padding:0 26px;font-family:'Archivo Narrow';box-shadow:inset 0 14px 18px -12px #fff3,inset 0 -16px 18px -10px #0008}
.spine b{font-size:36px;white-space:nowrap}.spine small{font-size:22px}
`;
const page = `<!doctype html><meta charset=utf8><link rel=stylesheet href="https://fonts.googleapis.com/css2?family=Archivo+Narrow:wght@400;700&family=Courier+Prime:wght@400;700&family=Old+Standard+TT:ital,wght@0,400;0,700;1,400&family=Reenie+Beanie&display=block"><style>${css}</style><body>${html}`;
const file = join(build, "papers.html"), out = join(build, "papers.png");
writeFileSync(file, page);
writeFileSync(join(build, "papers.json"), JSON.stringify({ size: SIZE, rects }, null, 1));
if (existsSync(out)) rmSync(out);
execFileSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
  `--user-data-dir=${join(build, ".chrome")}`, `--window-size=${SIZE},${SIZE}`, "--virtual-time-budget=9000", `--screenshot=${out}`, `file://${file}`,
], { stdio: "ignore", timeout: 60000 });
console.log("papers", Object.keys(rects).length, "items, used", Math.round((y + rowH) / SIZE * 100) + "% of the atlas height");
