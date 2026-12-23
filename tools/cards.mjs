// Draws the two Eagle Eye exhibits and the preview image each file shows when its link is shared.
// Everything is laid out on one tall page, photographed once by headless Chrome and cut up.
// Writes public/room/media/eagleeye*.webp and public/og/<file>.jpg. Needs cwebp and magick.
// Run: node tools/cards.mjs
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile), root = fileURLToPath(new URL("../", import.meta.url)), tmp = mkdtempSync(join(tmpdir(), "cards-"));
const ts = createRequire(import.meta.url)("typescript");
writeFileSync(join(tmp, "content.mjs"), ts.transpileModule(readFileSync(`${root}src/office/content.ts`, "utf8"), { compilerOptions: { target: "es2022", module: "esnext" } }).outputText);
const { cases, intro } = await import(pathToFileURL(join(tmp, "content.mjs")));

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), j = (a) => (rnd() - 0.5) * 2 * a;
/** A line the way a hand draws one: nearly straight, never quite. */
const line = (x0, y0, x1, y1, w = 1) => { const d = Math.hypot(x1 - x0, y1 - y0) * 0.018 * w + 0.8; return `M${x0 + j(d)} ${y0 + j(d)} Q${(x0 + x1) / 2 + j(d * 2)} ${(y0 + y1) / 2 + j(d * 2)} ${x1 + j(d)} ${y1 + j(d)}`; };
const box = (x, y, w, h) => [line(x - 3, y, x + w + 2, y), line(x + w, y - 3, x + w, y + h + 2), line(x + w + 2, y + h, x - 3, y + h), line(x, y + h + 3, x, y - 2)].join("");
const path = (d, o = "") => `<path d="${d}" ${o}/>`, word = (x, y, t, s, o = "") => `<text x="${x}" y="${y}" font-size="${s}" ${o}>${t}</text>`;

function tally() {
  let d = "";
  const cols = 12, n = 222;
  for (let g = 0; g < Math.ceil(n / 5); g++) {
    const x = 118 + (g % cols) * 81 + j(3), y = 232 + Math.floor(g / cols) * 142 + j(4), in_ = Math.min(5, n - g * 5);
    for (let k = 0; k < Math.min(4, in_); k++) d += line(x + k * 13 + j(1.5), y + j(4), x + k * 13 + j(3), y + 92 + j(5));
    if (in_ === 5) d += line(x - 13, y + 78 + j(5), x + 54, y + 14 + j(5));
  }
  return `<svg viewBox="0 0 1200 900"><g class="biro">${path(d)}${word(108, 156, "one second.", 104)}${word(610, 868, "222. now do it again.", 72, 'class="red"')}${path(line(612, 884, 1080, 880), 'class="red"')}</g></svg>`;
}
function plan() {
  const till = (x, y) => box(x, y, 128, 84) + box(x + 18, y - 48, 92, 46) + line(x + 30, y + 30, x + 98, y + 30) + line(x + 30, y + 52, x + 82, y + 52);
  const d = [190, 420, 650].map((y) => till(96, y)).join("");
  const wires = [230, 460, 690].map((y) => `M232 ${y} C340 ${y + j(8)} 360 ${460 + j(8)} 462 ${460 + j(5)}`).join("");
  return `<svg viewBox="0 0 1200 900"><g class="biro">
    ${path(d)}${path(wires)}
    ${path(box(470, 392, 132, 136) + line(486, 508, 566, 418) + `M560 414 m-11 0 a11 11 0 1 0 22 0 a11 11 0 1 0 -22 0`)}
    ${path(box(806, 176, 268, 150))}${path(box(806, 582, 268, 162))}
    ${path(`M604 430 C690 420 700 262 800 252`, 'stroke-dasharray="16 15"')}${path(`M604 492 C690 510 700 662 796 664 M772 646 L798 664 L770 682`)}
    ${word(842, 268, "old wallet", 66)}${word(826, 682, "new wallet", 62)}
    ${path(line(782, 344, 1100, 158, 2) + line(784, 160, 1096, 346, 2), 'class="red" stroke-width="7"')}
    ${word(74, 838, "tills. these stay on!!", 66, 'class="red"')}${path(line(76, 852, 470, 848), 'class="red"')}
    ${word(452, 366, "the switch", 58)}
  </g></svg>`;
}

const uri = (p) => pathToFileURL(`${root}public${p}`).href;
const art = { eagleeye: tally(), eagleeye2: plan() };
const og = (c) => {
  const p = c.photos[0], pic = !p ? "" : `<figure>${art[c.id] ? `<div class="im paper">${art[c.id]}</div>` : `<div class="im" style="background-image:url('${uri(p.src)}')"></div>`}<figcaption>${p.note ?? ""}</figcaption></figure>`;
  const s = Math.min(c.title.length > 15 ? 60 : 72, Math.floor(400 / (0.61 * Math.max(...c.title.split(" ").map((w) => w.length)))));
  return `<section class="og ${p ? "" : "bare"}"><div class="folder"><div class="page">${pic}<div class="t"><p class="no">File ${c.no}</p><h1 style="font-size:${s}px">${c.title}</h1><p>${c.kind}, ${c.year}.</p>${p ? "" : `<p class="say">${c.body[0].match(/^.+?[.?!](?=\s|$)/)[0]}</p>`}${c.pen && (p || c.title.length < 20) ? `<p class="pen">${c.pen}</p>` : ""}</div>${c.stamp ? `<b class="stamp">${c.stamp}</b>` : ""}</div></div><footer><b>${intro.name}</b><span>andrefigueira.com</span></footer></section>`;
};

const H = 630, html = `<!doctype html><meta charset="utf8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Courier+Prime:wght@400;700&family=Reenie+Beanie&display=block"><style>
*{box-sizing:border-box;margin:0}body{width:1200px;font-family:'Courier Prime';color:#1c1914}
.sheet,.paper{background:#f1ecdc repeating-linear-gradient(#a9bcc955 0 2px,transparent 2px 37px);background-image:repeating-linear-gradient(#8fb0c04d 0 2px,transparent 2px 37px),repeating-linear-gradient(90deg,#8fb0c04d 0 2px,transparent 2px 37px)}
.sheet{width:1200px;height:900px}svg{display:block;width:100%;height:100%}.biro path{fill:none;stroke:#232a5c;stroke-width:4.4;stroke-linecap:round;stroke-linejoin:round}.biro text{font-family:'Reenie Beanie';fill:#232a5c}.biro .red{stroke:#a3271d;}.biro text.red{fill:#a3271d;stroke:none}
.og{width:1200px;height:${H}px;position:relative;overflow:hidden;background:radial-gradient(90% 120% at 28% 10%,#2c3a30,#0d110e 72%)}
.folder{position:absolute;left:54px;top:62px;width:1092px;height:620px;background:#c9a877;padding:16px 16px 0 30px;transform:rotate(-1.3deg);box-shadow:0 30px 70px #000b}.folder::before{content:"";position:absolute;top:-30px;left:44px;width:250px;height:32px;background:#c9a877;clip-path:polygon(7% 0,93% 0,100% 100%,0 100%)}
.page{position:relative;height:100%;background:#ebe4d2;padding:42px 46px;display:grid;grid-template-columns:500px 1fr;gap:46px}.bare .page{grid-template-columns:1fr}
figure{background:#f8f4ea;padding:14px 14px 0;box-shadow:0 5px 18px #3b2c1066;transform:rotate(-1.6deg);align-self:start}.im{aspect-ratio:4/3;background-size:cover;background-position:center}figcaption{font:42px/1 'Reenie Beanie';color:#23294a;text-align:center;padding:12px 0 13px}
.t{padding-top:10px;font-size:29px;line-height:1.35}.t .no{color:#5d5443;font-size:24px}.t h1{line-height:1.06;margin:8px 0 16px}.t .pen{font:47px/1 'Reenie Beanie';color:#23294a;padding-top:12px}.bare .t{padding:16px 10px}.bare .t h1{font-size:72px!important}.bare .stamp{bottom:auto;top:44px}
.say{padding-top:22px;max-width:27em;color:#4f4737}.stamp{position:absolute;right:38px;bottom:138px;border:6px solid;color:#9c1c14;font-size:38px;padding:8px 18px 4px;transform:rotate(-9deg);opacity:.75}
footer{position:absolute;inset:auto 0 0;height:74px;background:#0b0c0b;color:#ebe4d2;display:flex;justify-content:space-between;align-items:center;padding:0 56px;font-size:28px}footer span{color:#b8b19f}
</style><div class="sheet">${art.eagleeye}</div><div class="sheet">${art.eagleeye2}</div>${cases.map(og).join("")}`;
writeFileSync(join(tmp, "cards.html"), html);
const shot = join(tmp, "cards.png"), tall = 1800 + H * cases.length;
await run(process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", `--user-data-dir=${join(tmp, "chrome")}`, `--window-size=1200,${tall}`, "--virtual-time-budget=9000", `--screenshot=${shot}`, pathToFileURL(join(tmp, "cards.html")).href], { timeout: 60000 });
mkdirSync(`${root}public/og`, { recursive: true });
await Promise.all([
  ...["eagleeye", "eagleeye2"].map((n, i) => run("cwebp", ["-quiet", "-q", "80", "-crop", "0", `${i * 900}`, "1200", "900", "-resize", "960", "0", shot, "-o", `${root}public/room/media/${n}.webp`])),
  ...cases.map((c, i) => run("magick", [shot, "-crop", `1200x${H}+0+${1800 + i * H}`, "+repage", "-strip", "-interlace", "Plane", "-quality", "82", `${root}public/og/${c.id}.jpg`])),
]);
rmSync(tmp, { recursive: true, force: true });
console.log("2 exhibits,", cases.length, "previews");
