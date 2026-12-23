// Everything printed on the machines: key legends, dials, badges, labels.
// Writes build/decals.png + build/decals.json (rects in pixels, sizes in millimetres) and build/phone_print.png.
import { writeFileSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const build = join(dirname(fileURLToPath(import.meta.url)), "build");
const srgb = (c) => { const f = (v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)); return `rgb(${c.map(f).join()})`; };
// these match the material colours in room.py, so a printed cap and a plain one are the same plastic
const BEIGE = srgb([0.55, 0.50, 0.39]), DARK = srgb([0.34, 0.31, 0.25]), BLACK = srgb([0.018, 0.018, 0.019]), PLATE = srgb([0.030, 0.029, 0.028]);

const items = [];
const add = (name, wmm, hmm, d, body) => items.push([name, wmm, hmm, d, body]);

// ---------------------------------------------------------------- computer keyboard. [label, width in key units]
export const KB = [
  [["Esc", 1, 1], [null, 1], ["F1", 1, 1], ["F2", 1, 1], ["F3", 1, 1], ["F4", 1, 1], [null, 0.5], ["F5", 1], ["F6", 1], ["F7", 1], ["F8", 1], [null, 0.5], ["F9", 1, 1], ["F10", 1, 1], ["F11", 1, 1], ["F12", 1, 1], [null, 0.25], ["Print|Scrn", 1, 1], ["Scroll|Lock", 1, 1], ["Pause", 1, 1]],
  [["~|`", 1], ["!|1", 1], ["@|2", 1], ["#|3", 1], ["$|4", 1], ["%|5", 1], ["^|6", 1], ["&amp;|7", 1], ["*|8", 1], ["(|9", 1], [")|0", 1], ["_|-", 1], ["+|=", 1], ["&#8592; Backspace", 2, 1], [null, 0.25], ["Insert", 1, 1], ["Home", 1, 1], ["Page|Up", 1, 1], [null, 0.25], ["Num|Lock", 1, 1], ["/", 1, 1], ["*", 1, 1], ["-", 1, 1]],
  [["Tab &#8596;", 1.5, 1], ["Q", 1], ["W", 1], ["E", 1], ["R", 1], ["T", 1], ["Y", 1], ["U", 1], ["I", 1], ["O", 1], ["P", 1], ["{|[", 1], ["}|]", 1], ["||\\", 1.5], [null, 0.25], ["Delete", 1, 1], ["End", 1, 1], ["Page|Down", 1, 1], [null, 0.25], ["7", 1], ["8", 1], ["9", 1], ["+", 1, 1]],
  [["Caps Lock", 1.75, 1], ["A", 1], ["S", 1], ["D", 1], ["F", 1], ["G", 1], ["H", 1], ["J", 1], ["K", 1], ["L", 1], [":|;", 1], ["\"|'", 1], ["&#8629; Enter", 2.25, 1], [null, 3.5], ["4", 1], ["5", 1], ["6", 1], [" ", 1, 1]],
  [["&#8679; Shift", 2.25, 1], ["Z", 1], ["X", 1], ["C", 1], ["V", 1], ["B", 1], ["N", 1], ["M", 1], ["&lt;|,", 1], ["&gt;|.", 1], ["?|/", 1], ["&#8679; Shift", 2.75, 1], [null, 1.25], ["&#8593;", 1, 1], [null, 1.25], ["1", 1], ["2", 1], ["3", 1], ["Ent", 1, 1]],
  [["Ctrl", 1.5, 1], [null, 1], ["Alt", 1.5, 1], [" ", 7], ["Alt", 1.5, 1], [null, 1], ["Ctrl", 1.5, 1], [null, 0.25], ["&#8592;", 1, 1], ["&#8595;", 1, 1], ["&#8594;", 1, 1], [null, 0.25], ["0", 2], [".", 1], [" ", 1, 1]],
];
KB.forEach((row, r) => row.forEach(([t, w, dark], i) => {
  if (t === null) return;
  const [a, b] = t === "||\\" ? ["|", "\\"] : t.length > 1 && t.includes("|") ? t.split("|") : [t];
  const len = (x) => (x ?? "").replace(/&#?\w+;/g, "x").length;
  const cls = Math.max(len(a), len(b)) > 1 ? "kl" : b ? "kd" : "k1";
  add(`kb_${r}_${i}`, 17 * w + 2 * (w - 1), 17, 4.2, `<div class="${cls}" style="--bg:${dark ? DARK : BEIGE}"><span>${a}</span>${b ? `<span>${b}</span>` : ""}</div>`);
}));

// ---------------------------------------------------------------- typewriter
export const TW = [["MAR|REL", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "=", "BACK|SPACE"], ["TAB", ..."QWERTYUIOP", "½"], ["LOCK", ..."ASDFGHJKL", ";", "'"], ["SHIFT", ..."ZXCVBNM", ",", ".", "/", "SHIFT"]];
const up = { 2: '"', 3: "/", 4: "£", 5: "%", 6: "&amp;", 7: "'", 8: "(", 9: ")", 0: "@", "-": "*", "=": "+", "½": "¼", ";": ":", "'": "!", ",": ";", "/": "?" };
TW.forEach((row, r) => row.forEach((t, i) => {
  const wide = t === "SHIFT", word = t.length > 1, red = t.startsWith("MAR") || t === "TAB";
  const inner = word ? t.split("|").map((x) => `<span>${x}</span>`).join("") : up[t] ? `<span class="u">${up[t]}</span><span class="u">${t}</span>` : `<span>${t}</span>`;
  add(`tw_${r}_${i}`, wide ? 25 : 17, 17, 5, `<div class="${word ? "tww" : up[t] ? "twd" : "tw"}${wide ? "" : " ring"}" style="--bg:${red ? "#5a1410" : BLACK}">${inner}</div>`);
}));
add("tw_badge", 74, 13, 7, `<div class="badge script" style="background:linear-gradient(#d8c48c,#b0935a)">Polyx <i>De Luxe</i></div>`);
const ticks = (n, every, w) => Array.from({ length: n + 1 }, (_, i) => `<i style="left:${1 + (98 * i) / n}%;height:${i % every ? (i % (every / 2) ? 24 : 36) : 52}%"></i>${i % every ? "" : `<b style="left:${1 + (98 * i) / n}%">${i}</b>`}`).join("");
add("tw_scale", 250, 7, 7, `<div class="scale">${ticks(100, 10)}</div>`);
add("tw_table", 150, 16, 5, `<div class="table">POLYXMEDIA <small>MADE AFTER MIDNIGHT</small></div>`);

// ---------------------------------------------------------------- computer
add("pc_badge", 62, 14, 8, `<div class="badge pcb"><b>VOIDMODE</b><i>286</i></div>`);
add("mon_badge", 58, 9, 8, `<div class="badge pcb mon"><b>VOIDMODE</b> <small>14&Prime; GREEN</small></div>`);
add("pc_leds", 60, 8, 8, `<div class="lab" style="--bg:${BEIGE}"><span>POWER</span><span>DISK</span><span>TURBO</span></div>`);
add("pc_reset", 30, 6, 8, `<div class="lab" style="--bg:${BEIGE}"><span>RESET</span></div>`);
add("kb_leds", 58, 9, 8, `<div class="lab" style="--bg:${BEIGE}"><span>Num</span><span>Caps</span><span>Scroll</span></div>`);
add("kb_badge", 34, 8, 8, `<div class="badge pcb kb"><b>VOIDMODE</b></div>`);
add("mon_ctl", 52, 7, 8, `<div class="lab" style="--bg:${BEIGE}"><span>&#9728;</span><span>&#9680;</span><span>POWER</span></div>`);
add("floppy", 100, 45, 5, `<div class="floppy"><b>TAKEN</b> build 13<br><u>do not run after dark</u></div>`);
add("pc_sticker", 24, 17, 9, `<div class="serial">INSPECTED BY<b>No. 8</b>BASEMENT</div>`);

// ---------------------------------------------------------------- television
const dial = (n, r0, f, from, step, label) => `<svg viewBox="-50 -50 100 100"><rect x="-50" y="-50" width="100" height="100" fill="#0b0b0c"/><circle r="48.2" fill="none" stroke="#b9b4a6" stroke-width=".9"/>${n.map((t, i) => { const a = ((from + i * step) * Math.PI) / 180, x = Math.sin(a), y = -Math.cos(a); return `<path d="M${x * 34} ${y * 34}L${x * 36.6} ${y * 36.6}" stroke="#d9d3c2" stroke-width="1"/><text x="${x * r0}" y="${y * r0 + f * 0.36}" font-size="${f}" fill="${t === 13 ? "#d8372b" : "#e9e4d4"}">${t}</text>`; }).join("")}${label ? `<text y="${label[1]}" font-size="5" fill="#9b968a">${label[0]}</text>` : ""}</svg>`;
add("tv_vhf", 86, 86, 5.5, `<div class="dial">${dial([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], 41.6, 9.6, 0, 30)}</div>`);
add("tv_uhf", 64, 64, 5.5, `<div class="dial">${dial([14, 20, 26, 32, 38, 44, 50, 56, 62, 68, 74, 83], 42, 7.4, 0, 30)}</div>`);
add("tv_labels", 104, 8, 7, `<div class="lab tvl"><span>OFF &middot; VOL</span><span>BRIGHT</span><span>COLOUR</span></div>`);
add("tv_badge", 92, 13, 7, `<div class="badge tvb">COLDWATER</div>`);
add("tv_solid", 70, 7, 7, `<div class="lab tvl"><span>SOLID STATE &nbsp; COLOUR</span></div>`);
add("tv_vu", 24, 8, 7, `<div class="lab tvl"><span>VHF</span></div>`);
add("tv_uu", 24, 8, 7, `<div class="lab tvl"><span>UHF</span></div>`);
add("vcr_clock", 60, 17, 7, `<div class="vfd">12:00</div>`);
add("vcr_badge", 66, 8, 7, `<div class="lab tvl" style="--bg:${BLACK}"><span>COLDWATER HQ</span></div>`);
add("vcr_btn", 126, 7, 7, `<div class="lab tvl" style="--bg:${BLACK}"><span>REW</span><span>PLAY</span><span>FF</span><span>STOP</span><span>REC</span></div>`);

// tapes under the television
["TAKEN, dailies", "SATURN flyby", "KUMITE, all bouts", "VELOCITY laps", "Dave, outtakes", "WEDDING. do not tape over", "CH 13 (blank?)", "HISTORY pt 1 of 90"].forEach((t, i) => add(`vhs_${i}`, 86, 20, 5, `<div class="vhs" style="--bg:${["#e8e2d0", "#e4dcc4", "#dfe3df", "#e8e2d0"][i % 4]}">${t}</div>`));

const SIZE = 2048, PAD = 4, rects = {};
let x = PAD, y = PAD, rowH = 0, html = "";
for (const [name, w0, h0, d, body] of [...items].sort((a, b) => b[2] * b[3] - a[2] * a[3])) {
  const w = Math.round(w0 * d), h = Math.round(h0 * d);
  if (x + w + PAD > SIZE) { x = PAD; y += rowH + PAD * 2; rowH = 0; }
  if (y + h + PAD > SIZE) throw new Error(`atlas full at ${name}`);
  rects[name] = { x, y, w, h, mm: [w0, h0] };
  html += `<div class="it" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${body}</div>`;
  x += w + PAD * 2; rowH = Math.max(rowH, h);
}
const css = `*{margin:0;box-sizing:border-box}html,body{background:#111;overflow:hidden}.it{position:absolute}:where(.it>div){width:100%;height:100%;overflow:visible;font-family:'Archivo Narrow',sans-serif;color:#23211c;background:var(--bg);box-shadow:0 0 0 3px var(--bg,#0000)}
.k1,.kd,.kl{display:flex;padding:7px 10px 6px}.k1 span{font:500 31px/1 'Archivo'}.kd{flex-direction:column;justify-content:space-between}.kd span{font:500 25px/1 'Archivo'}
.kl{flex-direction:column;justify-content:flex-start;gap:1px;padding:9px 7px}.kl span{font:500 15px/1.05 'Archivo';white-space:nowrap}
.tw,.twd,.tww{color:#ece5d1!important;display:flex;flex-direction:column;align-items:center;justify-content:center}.tw span{font:700 46px/1 'Courier Prime';transform:translateY(4px)}.twd span{font:700 31px/.92 'Courier Prime';transform:translateY(3px)}.tww span{font:600 17px/1.05 'Archivo Narrow';letter-spacing:.02em}
.ring{box-shadow:inset 0 0 0 2px #0000}
.badge{display:flex;align-items:center;justify-content:center;gap:10px}.script{font:400 66px/1 'Yesteryear'!important;color:#3a2508!important;gap:14px}.script i{font:400 40px/1 'Yesteryear';transform:translateY(8px)}
.scale{position:relative;background:linear-gradient(#cfccc2,#a9a69c)}.scale i{position:absolute;top:0;width:2px;background:#1a1a1a}.scale b{position:absolute;bottom:-1px;font:600 21px/1 'Archivo Narrow';transform:translateX(-50%)}.scale b:first-of-type{transform:none}
.table{--bg:${BLACK};color:#d9c07e!important;font:700 40px/1.1 'Archivo Narrow'!important;letter-spacing:.24em;display:flex;flex-direction:column;align-items:center;justify-content:center}.table small{font:500 17px/1.2 'Archivo Narrow';letter-spacing:.3em}
.pcb{background:linear-gradient(100deg,#2b2c2e,#3b3d40 50%,#232426);color:#e7e4da!important;border:3px solid #8f8d85}.pcb b{font:700 50px/1 'Archivo Narrow';letter-spacing:.06em}.pcb i{font:italic 700 52px/1 'Archivo Narrow';color:#d5402f}.mon b{font-size:38px}.mon small{font:500 25px/1 'Archivo Narrow'}.kb b{font-size:38px}
.lab{display:flex;justify-content:space-around;align-items:center;font:600 27px/1 'Archivo Narrow'!important}.tvl{--bg:${PLATE};color:#d8d2c0!important;font-size:31px!important;letter-spacing:.05em}
.floppy{background:#e9e4d4;border-top:26px solid #a12b22;padding:10px 18px;font:46px/1.15 'Reenie Beanie'!important;color:#1d2340!important}.floppy b{font-size:66px;font-weight:400}
.serial{background:#d9d4c4;border:2px solid #444;display:flex;flex-direction:column;align-items:center;justify-content:center;font:600 20px/1.1 'Archivo Narrow'!important}.serial b{font:400 46px/1 'Reenie Beanie';color:#9c1c14}
.dial svg{width:100%;height:100%;display:block}.dial text{font-family:'Archivo Narrow';font-weight:700;text-anchor:middle}.dial{--bg:#0b0b0c}
.tvb{background:linear-gradient(#e2dfd6,#a8a59b);color:#17181a!important;font:700 58px/1 'Archivo Narrow'!important;letter-spacing:.2em;padding-left:.2em}
.vhs{font:46px/100px 'Reenie Beanie'!important;color:#1d2340!important;padding-left:16px;white-space:nowrap;border-left:14px solid #a12b22}
.vfd{--bg:#020806;color:#58ffd8!important;font:700 96px/1.16 'Share Tech Mono'!important;text-align:center;text-shadow:0 0 18px #2effc088}`;
const FONTS = "https://fonts.googleapis.com/css2?family=Archivo:wght@500;600&family=Archivo+Narrow:ital,wght@0,500;0,600;0,700;1,700&family=Courier+Prime:wght@700&family=Reenie+Beanie&family=Yesteryear&family=Share+Tech+Mono&display=block";

function print(name, size, body, style) {
  const file = join(build, `${name}.html`), out = join(build, `${name}.png`);
  writeFileSync(file, `<!doctype html><meta charset=utf8><link rel=stylesheet href="${FONTS}"><style>${style}html,body{width:${size}px;height:${size}px}</style><body>${body}`);
  if (existsSync(out)) rmSync(out);
  execFileSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${join(build, ".chrome-decals")}`, `--window-size=${size},${size}`, "--virtual-time-budget=9000", `--screenshot=${out}`, `file://${file}`], { stdio: "ignore", timeout: 60000 });
}
writeFileSync(join(build, "decals.json"), JSON.stringify({ size: SIZE, rects, kb: KB.map((r) => r.map(([t, w, d]) => [t, w, d ?? 0])), tw: TW }));
print("decals", SIZE, html, css);

// The phone's own sheet keeps the layout its model was mapped for: four by four, number card bottom left.
const caps = [["", 1], ["ABC", 2], ["DEF", 3], ["GHI", 4], ["JKL", 5], ["MNO", 6], ["PRS", 7], ["TUV", 8], ["WXY", 9], ["", "*"], ["OPER", 0], ["", "#"]];
print("phone_print", 1024, `<div class="g">${caps.map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`).join("")}<div class="n"><p>BASEMENT<br><b>ext. 08</b></p></div></div>`,
  `*{margin:0;box-sizing:border-box}body{background:#d9d2bd;font-family:'Archivo Narrow'}.g{display:grid;grid-template-columns:repeat(4,256px);grid-auto-rows:256px;color:#1c1a16;text-align:center}.g>div{position:relative}.g small{position:absolute;top:24px;left:0;right:0;font:600 58px/1 'Archivo Narrow';letter-spacing:.04em}.g b{position:absolute;top:92px;left:0;right:0;font:600 124px/1 'Archivo'}.n{background:#efe9d6;overflow:hidden}.n p{transform:scaleX(.2);transform-origin:0 0;width:1280px;text-align:left;padding:34px 0 0 60px;font:600 74px/1 'Archivo Narrow';letter-spacing:.06em}.n p b{position:static;font:400 150px/.8 'Reenie Beanie';letter-spacing:0;color:#23294a}`);
console.log("decals", items.length, "items, used", Math.round(((y + rowH) / SIZE) * 100) + "% of the sheet");
