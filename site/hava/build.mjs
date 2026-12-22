// Üçüncü site örneği ("hava tahmini"): node site/hava/build.mjs  →  site/hava/out/ (index.html + img/)
// Motor site/build/entry.js ile aynı (extension/lib). Yazı tipleri fonts/ (SIL OFL 1.1), sayfaya gömülür.
import { build } from "esbuild"; import { readFileSync as rd, writeFileSync, mkdirSync, cpSync, rmSync } from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const D = path.dirname(fileURLToPath(import.meta.url)), B = path.join(D, "../build"), O = path.join(D, "out"), f = (p) => rd(path.join(D, p), "utf8");
const eng = (await build({ entryPoints: [path.join(B, "entry.js")], bundle: true, minify: true, format: "iife", globalName: "TF", write: false, target: "chrome116", charset: "utf8" })).outputFiles[0].text;
const UR = { latin: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212", "latin-ext": "U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1E9F,U+20A0-20AB,U+20AD-20C0" };
const fonts = [["Sofia Sans Extra Condensed", "sofia-sans-extra-condensed"], ["Sofia Sans", "sofia-sans"]].flatMap(([n, s]) => Object.entries(UR).map(([k, r]) => `@font-face { font-family: "${n}"; font-weight: 1 1000; font-display: swap; src: url(data:font/woff2;base64,${rd(path.join(D, "fonts", `${s}-${k}.woff2`)).toString("base64")}) format("woff2"); unicode-range: ${r}; }`)).join("\n");
const js = (o) => JSON.stringify(o).replace(/</g, "\\u003c"), glsl = f("sky.glsl").replace(/\s*\/\/.*$/gm, "");
const sub = { "/*FONTS*/": fonts, "/*ENGINE*/": eng.replace(/<\/script/g, "<\\/script"), "/*SKY*/": js(glsl), "/*MSGS*/": "{}", "/*TEXT*/": js(JSON.parse(f("text.json"))), "/*SIM*/": js(JSON.parse(rd(path.join(B, "sim.json"), "utf8"))), "/*MAIN*/": f("main.js") };
let h = f("index.src.html"); for (const [k, v] of Object.entries(sub)) { if (h.split(k).length !== 2) throw new Error("yer tutucu: " + k); h = h.replace(k, () => v); }
rmSync(O, { recursive: true, force: true }); mkdirSync(O, { recursive: true }); cpSync(path.join(D, "img"), path.join(O, "img"), { recursive: true });
writeFileSync(path.join(O, "index.html"), `<!DOCTYPE html>\n<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"></head><body>\n${h}\n</body></html>\n`);
console.log("site/hava/out/index.html", (h.length / 1024).toFixed(0) + " KB");
