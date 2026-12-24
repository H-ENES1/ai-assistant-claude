// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Hayrettin Enes Karalı
// Küçük WebDriver istemcisi: Playwright'ın Firefox'u eklenti yükleyemiyor, geckodriver yükleyebiliyor.
//   FIREFOX_BIN   Firefox'un yolu (yoksa bilinen yerlere bakılır)
//   GECKODRIVER   geckodriver'ın yolu (yoksa PATH)
import { spawn, spawnSync } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const GUESS = ["/usr/bin/firefox", "/usr/lib/firefox/firefox", "/usr/bin/firefox-esr", "/Applications/Firefox.app/Contents/MacOS/firefox", "C:\\Program Files\\Mozilla Firefox\\firefox.exe"];
export function findFirefox() {
  const bin = process.env.FIREFOX_BIN || GUESS.find((p) => fs.existsSync(p)), drv = process.env.GECKODRIVER || "geckodriver";
  return bin && spawnSync(drv, ["--version"]).status === 0 ? { bin, drv } : null;
}

export async function openFirefox({ bin, drv }, { w = 1280, h = 860, prefs = {} } = {}) {
  const port = 4600 + Math.floor(Math.random() * 900), home = fs.mkdtempSync(path.join(os.tmpdir(), "tf-ff-"));
  const env = { ...process.env, HOME: home, MOZ_HEADLESS_WIDTH: String(w), MOZ_HEADLESS_HEIGHT: String(h + 200) };
  for (const k of ["HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy", "ALL_PROXY", "all_proxy"]) delete env[k];
  const proc = spawn(drv, ["--port", String(port), "--allow-system-access"], { env, stdio: "ignore" });
  const call = (method, p, body) => new Promise((ok, no) => {
    const d = body === undefined ? null : JSON.stringify(body);
    const r = http.request({ host: "127.0.0.1", port, path: p, method, headers: { "content-type": "application/json; charset=utf-8", ...(d ? { "content-length": Buffer.byteLength(d) } : {}) } }, (m) => {
      let s = ""; m.setEncoding("utf8"); m.on("data", (c) => { s += c; });
      m.on("end", () => { let v; try { v = JSON.parse(s).value; } catch (e) { no(e); return; } if (v?.error) no(new Error(`${p}: ${v.error}: ${String(v.message).slice(0, 300)}`)); else ok(v); });
    });
    r.on("error", no); r.setTimeout(90000, () => r.destroy(new Error("zaman aşımı: " + p))); if (d) r.write(d); r.end();
  });
  for (let i = 0; i < 80; i++) { try { await call("GET", "/status"); break; } catch (_) { await sleep(150); } }
  let id;
  const quit = async () => { if (id) await call("DELETE", `/session/${id}`).catch(() => {}); proc.kill(); fs.rmSync(home, { recursive: true, force: true }); };
  try { id = (await call("POST", "/session", { capabilities: { alwaysMatch: { acceptInsecureCerts: true, "moz:firefoxOptions": { binary: bin, args: ["-headless"], prefs } } } })).sessionId; }
  catch (e) { await quit(); throw e; }
  const P = (p, b = {}) => call("POST", `/session/${id}${p}`, b), G = (p) => call("GET", `/session/${id}${p}`);
  const js = (f, ...args) => P("/execute/sync", { script: `return (${f}).apply(null, arguments)`, args });
  const el = async (css) => Object.values(await P("/element", { using: "css selector", value: css }))[0];
  const b = {
    js, quit,
    version: async () => G("").catch(() => null),
    go: (url) => P("/url", { url }), url: () => G("/url"),
    tabs: () => G("/window/handles"), tab: () => G("/window"), to: (handle) => P("/window", { handle }),
    newTab: async (url) => { const t = (await P("/window/new", { type: "tab" })).handle; await b.to(t); if (url) await b.go(url); return t; },
    click: async (css) => P(`/element/${await el(css)}/click`), type: async (css, text) => P(`/element/${await el(css)}/value`, { text }),
    shot: async (file) => fs.writeFileSync(file, Buffer.from(await G("/screenshot"), "base64")),
    addon: (dir) => P("/moz/addon/install", { path: dir, temporary: true }),
    // Tarayıcının kendi bağlamında çalıştırır (eklentinin adresi, izinleri, konsol)
    chrome: async (f, ...a) => { await P("/moz/context", { context: "chrome" }); try { return await js(f, ...a); } finally { await P("/moz/context", { context: "content" }); } }
  };
  for (let i = 0; i < 4; i++) { const c = await js(() => [innerWidth, innerHeight]); if (c[0] === w && c[1] === h) break; const r = await G("/window/rect"); await P("/window/rect", { width: r.width + w - c[0], height: r.height + h - c[1] }); await sleep(200); }
  return b;
}
