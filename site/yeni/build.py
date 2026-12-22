"""Beş site örneği: sohbet, ekranlar, agirlik, fis, yakin.

    python3 site/yeni/build.py            # hepsi
    python3 site/yeni/build.py fis        # biri
    python3 site/yeni/build.py fis --docs # seçilen siteyi docs/ klasörüne koyar (GitHub Pages; main'e gidince yayına girer)

Her örnek: <ad>/index.html (sayfa: stil + gövde + betik), <ad>/metin.json (o siteye özel metinler, 10 dil), <ad>/fonts/.
Ortak metinler (SSS, kurulum, sınırlar) site/build/text.json'dan, eklenti metinleri extension/_locales'tan gelir.
Çıktı: out/<ad>/ (yayına hazır: 10 dil sayfası + app.js + görseller + site haritası), onizleme/<ad>/ (tek sayfa, dil JS ile).
"""
import base64, datetime, hashlib, html, json, os, re, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.dirname(HERE); REPO = os.path.dirname(SITE)
BUILD = os.path.join(SITE, 'build'); DOCS = os.path.join(REPO, 'docs')
ALL = ['sohbet', 'ekranlar', 'agirlik', 'fis', 'yakin']
LANGS = ['tr', 'en', 'de', 'fr', 'es', 'it', 'pt', 'ru', 'ja', 'zh']
EXT_DIR = {'pt': 'pt_BR', 'zh': 'zh_CN'}; HTML_LANG = {'pt': 'pt-BR', 'zh': 'zh-CN'}
NAMES = {'tr': 'Türkçe', 'en': 'English', 'de': 'Deutsch', 'fr': 'Français', 'es': 'Español', 'it': 'Italiano', 'pt': 'Português', 'ru': 'Русский', 'ja': '日本語', 'zh': '中文'}
BASE = 'https://h-enes1.github.io/ai-assistant-claude/'
STORE = 'https://chromewebstore.google.com/detail/chbjpjhmkpgfocnfpdafkakjicdicige'
REPO_URL = 'https://github.com/H-ENES1/ai-assistant-claude'
UR = {'latin': 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212',
      'latin-ext': 'U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1E9F,U+20A0-20AB,U+20AD-20C0,U+2190-2193,U+2248',
      'cyrillic': 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'}
rd = lambda p: open(p, encoding='utf8').read()
def wr(p, x):
    os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'w', encoding='utf8', newline='\n').write(x)
js_json = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
esc = lambda x: html.escape(x, quote=True)

# ---- eklentinin görünüm kodu: content.js'teki viewModel/bannerVM olduğu gibi alınır (kopya elle tutulmaz) ----
cj = rd(os.path.join(REPO, 'extension/content/content.js'))
a, b = cj.index('  // Mesajın payı ve lejant') if '  // Mesajın payı ve lejant' in cj else cj.rindex('\n', 0, cj.index('  function dotLegend(')) + 1, cj.index('  // ---------- Tiko (minik maskot) ----------')
VIEW = '// build.py üretir; kaynak: extension/content/content.js. Elle düzenleme.\nexport function makeView(S, L) {\n' + cj[a:b] + '\n  return { viewModel, bannerVM };\n}\n'
wr(os.path.join(HERE, 'core/view.gen.js'), VIEW)
ESB = os.path.join(REPO, 'node_modules/esbuild/bin/esbuild')
with open(ESB, 'rb') as fh: ELF = fh.read(4) in (b'\x7fELF', b'\xcf\xfa\xed\xfe', b'\xca\xfe\xba\xbe')
def esbuild(args, inp=None): return subprocess.run(([ESB] if ELF else [shutil.which('node'), ESB]) + args, input=inp, check=True, capture_output=True, encoding='utf8').stdout.strip()
CORE = esbuild([os.path.join(HERE, 'core/entry.js'), '--bundle', '--format=iife', '--global-name=K', '--minify', '--target=chrome110,safari16,firefox115', '--log-level=warning'])

EXT = {l: {k: v['message'] for k, v in json.loads(rd(os.path.join(REPO, 'extension/_locales', EXT_DIR.get(l, l), 'messages.json'))).items()} for l in LANGS}
VER = json.loads(rd(os.path.join(REPO, 'extension/manifest.json')))['version']
TEXT = json.loads(rd(os.path.join(BUILD, 'text.json')).replace('__VER__', VER)); SEO = json.loads(rd(os.path.join(BUILD, 'seo.json')))
PRE = tuple(sorted(set(re.findall(r't\(`([a-z]+_)\$\{', VIEW)) | {'basis_', 'tbasis_', 'when_', 'why_', 'ev_', 'type_', 'dom_', 'sub_', 'dbasis_', 'eff_', 'ewhy_'}))
def msgs(l, src):
    lit = set(re.findall(r'["\'](\w+)["\']', VIEW + src + rd(os.path.join(HERE, 'core/entry.js')))) | {'durDH', 'durHM', 'durM', 'pct'}
    pre = PRE + tuple(set(re.findall(r't\("([a-z]+_)" \+', src)))
    return {k: v for k, v in EXT[l].items() if k in lit or k.startswith(pre) or k.endswith('W') and k[:-1] in lit}

FAQ = [1, 13, 2, 3, 4, 5, 11, 12, 6, 8, 9, 10, 7]
SNIP = {
    '<!--SSS-->': ''.join(f'<details><summary data-k="q{i}"></summary><p data-k="a{i}"></p></details>' for i in FAQ),
    '<!--ELLE-->': '<ol>' + ''.join(f'<li data-k="s{i}"></li>' for i in range(1, 6)) + '</ol>',
    '<!--SINIR-->': '<ul>' + ''.join(f'<li data-k="l{i}"></li>' for i in (1, 2, 4, 5, 6, 8)) + '</ul>',
    '<!--DILSEC-->': '<select data-lang aria-label="Language">' + ''.join(f'<option value="{l}">{NAMES[l]}</option>' for l in LANGS) + '</select>',
    '<!--ALT-->': f'<p data-k="ft1"></p><p data-k="ft2"></p><p><span data-k="ft3"></span> <span data-k="ft4"></span></p><p class="ln"><a href="{REPO_URL}" target="_blank" rel="noopener">GitHub</a> <a href="{BASE}privacy.html" data-k="gizlilik"></a> <a data-vid href="https://www.youtube.com/watch?v=ud46oLRb4Fw" target="_blank" rel="noopener" data-k="yt"></a></p>',
}
ORTAK = {'gizlilik': ['Gizlilik politikası', 'Privacy policy', 'Datenschutz', 'Confidentialité', 'Privacidad', 'Privacy', 'Privacidade', 'Конфиденциальность', 'プライバシー', '隐私政策'],
         'ornekH': ['Örnek mesajlar', 'Sample messages', 'Beispielnachrichten', 'Messages types', 'Mensajes de ejemplo', 'Messaggi di esempio', 'Mensagens de exemplo', 'Примеры сообщений', 'メッセージ例', '示例消息'],
         'yaz': ['Mesajını yaz…', 'Type your message…', 'Schreib deine Nachricht…', 'Écrivez votre message…', 'Escribe tu mensaje…', 'Scrivi il tuo messaggio…', 'Digite sua mensagem…', 'Напишите сообщение…', 'メッセージを入力…', '输入你的消息…'],
         'gonder': ['Gönder', 'Send', 'Senden', 'Envoyer', 'Enviar', 'Invia', 'Enviar', 'Отправить', '送信', '发送'],
         'motor': ['Sayılar eklentinin kendi tahmin motorundan. Yazdığın hiçbir yere gitmez.', "Numbers come from the extension's own forecast engine. What you type goes nowhere.", 'Die Zahlen kommen aus der Prognose der Erweiterung selbst. Was du tippst, bleibt hier.', "Les chiffres viennent du moteur de prévision de l'extension. Ce que vous écrivez reste ici.", 'Los números salen del propio motor de la extensión. Lo que escribes no sale de aquí.', "I numeri vengono dal motore di previsione dell'estensione. Ciò che scrivi resta qui.", 'Os números vêm do próprio motor da extensão. O que você digita não sai daqui.', 'Числа считает движок самого расширения. То, что вы пишете, никуда не уходит.', '数値は拡張機能自身の予測エンジンの計算です。入力内容はどこにも送られません。', '数字来自扩展自身的估算引擎。你输入的内容不会发送到任何地方。']}

def strings(name, src):
    own = json.loads(rd(os.path.join(HERE, name, 'metin.json')))
    for k, v in own.items(): assert len(v) == 10, (name, k, len(v))
    used = set(re.findall(r'\b([A-Za-z]\w*)\b', src))
    out = {}
    for i, l in enumerate(LANGS):
        d = {k: v for k, v in TEXT[l].items() if k in used}
        d.update({k: v[i] for k, v in ORTAK.items() if k in used}); d.update({k: v[i] for k, v in own.items()})
        out[l] = d
    return out

def pre(l, tx, src):
    two = re.search(r'export const two = .*?\? \[(.*?)\] : \[(.*?)\]\);', rd(os.path.join(HERE, 'core/entry.js')))
    xs = (tx['u']['pt'] if 'u' in tx else []) + json.loads('[' + two[1 if l == 'tr' else 2] + ']') + re.findall(r'\["\d\d:\d\d", "\w+", "(.*?)"', src) + [v for k, v in tx.items() if re.fullmatch(r'k[1-8]|dv', k) and k in src]
    return json.loads(subprocess.run([shutil.which('node'), os.path.join(HERE, 'core/onhesap.mjs')], input=json.dumps(xs), check=True, capture_output=True, encoding='utf8').stdout)

def fill(h, tx, shots):
    def put(m):
        v = tx.get(m[3]); assert isinstance(v, str), m[3]
        return m[1] + v + m[4]
    h = re.sub(r'(<(\w+)\b[^>]*?\bdata-k="(\w+)"[^>]*>)\s*(</\2>)', put, h)
    h = re.sub(r'(data-kp="(\d)">)(</)', lambda m: m[1] + esc(tx['u']['pt'][int(m[2])]) + m[3], h)
    h = re.sub(r'data-kph="(\w+)"', lambda m: f'{m[0]} placeholder="{esc(tx[m[1]])}"', h)
    h = re.sub(r'data-kal="(\w+)"', lambda m: f'{m[0]} aria-label="{esc(tx[m[1]])}"', h)
    def shot(m):
        al = re.search(r'data-alt="(\w+)"', m[0]); return m[0].replace('<img', f'<img src="{shots}{m[1]}.webp" alt="{esc(tx[al[1] if al else "alt3"])}"', 1)
    return re.sub(r'<img\b[^>]*data-shot="([\w-]+)"[^>]*>', shot, h)

def fonts(name, fam, axes, url):
    return ''.join(f'@font-face{{font-family:"{fam}";{axes}font-display:swap;src:url({url(f"ana-{x}.woff2")}) format("woff2");unicode-range:{UR[x]}}}' for x in UR)

def head(l, name, meta):
    S = SEO[l]; up = '' if l == 'tr' else '../'; U = {x: BASE + ('' if x == 'tr' else x + '/') for x in LANGS}; og = f'{BASE}img/og-{"tr" if l == "tr" else "en"}.png'
    strip = lambda x: re.sub(r'<[^>]+>', '', x)
    ld = [{'@context': 'https://schema.org', '@type': 'SoftwareApplication', 'name': TEXT[l]['brand'], 'alternateName': 'Token Forecast for Claude', 'description': S['desc'], 'inLanguage': HTML_LANG.get(l, l), 'url': U[l], 'image': og,
           'applicationCategory': 'BrowserApplication', 'operatingSystem': 'Chrome, Edge, Opera, Brave', 'softwareVersion': VER, 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}, 'author': {'@type': 'Person', 'name': 'Hayrettin Enes Karalı', 'url': 'https://github.com/H-ENES1'}, 'license': 'https://www.gnu.org/licenses/agpl-3.0.html', 'installUrl': STORE, 'isAccessibleForFree': True},
          {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': strip(TEXT[l][f'q{i}']), 'acceptedAnswer': {'@type': 'Answer', 'text': strip(TEXT[l][f'a{i}'])}} for i in FAQ]}]
    return (f'<!doctype html>\n<html lang="{HTML_LANG.get(l, l)}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<title>{esc(S["title"])}</title>\n<meta name="description" content="{esc(S["desc"])}">\n<link rel="canonical" href="{U[l]}">\n'
            + ''.join(f'<link rel="alternate" hreflang="{x}" href="{U[x]}">\n' for x in LANGS) + f'<link rel="alternate" hreflang="x-default" href="{U["en"]}">\n'
            f'<meta property="og:type" content="website">\n<meta property="og:site_name" content="Token Forecast">\n<meta property="og:title" content="{esc(S["ogTitle"])}">\n<meta property="og:description" content="{esc(S["desc"])}">\n<meta property="og:url" content="{U[l]}">\n<meta property="og:image" content="{og}">\n<meta property="og:locale" content="{S["locale"]}">\n<meta name="twitter:card" content="summary_large_image">\n<meta name="theme-color" content="{meta["renk"]}">\n'
            f'<link rel="icon" href="{up}favicon.ico" sizes="any">\n<link rel="icon" type="image/png" sizes="48x48" href="{up}favicon-48.png">\n<link rel="apple-touch-icon" href="{up}apple-touch-icon.png">\n<link rel="preload" href="{up}fonts/ana-latin.woff2" as="font" type="font/woff2" crossorigin>\n<script type="application/ld+json">{js_json(ld)}</script>\n')

def build(name):
    src = rd(os.path.join(HERE, name, 'index.html'))
    meta = json.loads(re.match(r'<!--SITE (\{.*?\})-->', src)[1]); src = src[src.index('-->') + 3:]
    for k, v in SNIP.items(): src = src.replace(k, v)
    src = src.replace('%MAGAZA%', STORE).replace('%DEPO%', REPO_URL)
    style = re.search(r'<style>(.*?)</style>', src, re.S)[1]; script = re.search(r'<script>(.*)</script>', src, re.S)[1]
    body = re.sub(r'<style>.*?</style>|<script>.*</script>', '', src, flags=re.S).strip()
    tx = strings(name, src + rd(os.path.join(HERE, 'core/entry.js'))); mg = {l: msgs(l, script) for l in LANGS}; pr = {l: pre(l, tx[l], src) for l in LANGS}
    style = esbuild(['--loader=css', '--minify', '--log-level=warning'], style); script = esbuild(['--loader=js', '--minify', '--log-level=warning'], '(()=>{const {' + ','.join(meta['k']) + '}=K;\n' + script + '\n})();')
    fam, axes = meta['font'], meta.get('eksen', 'font-weight:100 900;')
    fdir = os.path.join(HERE, name, 'fonts'); ek = os.path.join(SITE, 'ekran')
    shots = sorted(set(re.findall(r'data-shot="([\w-]+)"', body)) | set(re.findall(r'ekran:([\w-]+)', src)))
    # 1) yayına hazır klasör
    out = os.path.join(HERE, 'out', name)
    shutil.rmtree(out, ignore_errors=True); os.makedirs(out + '/img')
    app = f'/*! Token Tahmini / Token Forecast. SPDX-License-Identifier: AGPL-3.0-or-later. Kaynak: {REPO_URL} (site/yeni) */\n' + CORE + '\n' + script + '\n'; ver = hashlib.sha256(app.encode()).hexdigest()[:10]; wr(out + '/app.js', app)
    shutil.copytree(fdir, out + '/fonts')
    for cl in ('tr', 'en'):
        os.makedirs(f'{out}/ekran/{cl}'); [shutil.copy(f'{ek}/{cl}/{n}.webp', f'{out}/ekran/{cl}/') for n in shots]
        f = f'og-{cl}.png'; own = f'{HERE}/{name}/{f}'; shutil.copy(own if os.path.exists(own) else f'{DOCS}/img/{f}', f'{out}/img/{f}')  # paylaşım görseli: core/og.cjs
    for f in os.listdir(BUILD + '/static'): shutil.copy(f'{BUILD}/static/{f}', out)
    for l in LANGS:
        up = '' if l == 'tr' else '../'
        links = '<nav class="diller">' + ' '.join(f'<a href="{(up + ("" if x == "tr" else x + "/")) or "./"}" hreflang="{x}" lang="{x}"{" aria-current=page" if x == l else ""}>{NAMES[x]}</a>' for x in LANGS) + '</nav>'
        pg = head(l, name, meta) + '<style>' + fonts(name, fam, axes, lambda f: up + 'fonts/' + f) + style + '</style>\n</head>\n<body>\n' + fill(body, tx[l], f'{up}ekran/{"tr" if l == "tr" else "en"}/').replace('<!--DILLER-->', links).replace(f'<option value="{l}">', f'<option value="{l}" selected>')
        pg = pg.replace('href="https://www.youtube.com/watch?v=ud46oLRb4Fw"', 'href="https://www.youtube.com/watch?v=0c4zPDzFAXE"') if l == 'tr' else pg
        pg += f'\n<script>window.TFD={js_json({"lang": l, "up": up, "pre": pr[l], "tx": {l: {"m": mg[l], "s": tx[l]}}})}</script>\n<script src="{up}app.js?v={ver}"></script>\n</body>\n</html>\n'
        wr(f'{out}/{"" if l == "tr" else l + "/"}index.html', pg)
    today = datetime.date.today().isoformat(); U = lambda x: BASE + ('' if x == 'tr' else x + '/')
    alt = ''.join(f'<xhtml:link rel="alternate" hreflang="{x}" href="{U(x)}"/>' for x in LANGS)
    wr(out + '/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + ''.join(f'<url><loc>{U(l)}</loc><lastmod>{today}</lastmod>{alt}</url>\n' for l in LANGS) + f'<url><loc>{BASE}privacy.html</loc><lastmod>{today}</lastmod></url>\n</urlset>\n')
    # 2) tek sayfalık önizleme (claude.ai artifact'ı): yazı tipi gömülü, dil JS ile
    pv = os.path.join(HERE, 'onizleme', name); shutil.rmtree(pv, ignore_errors=True)
    b64 = lambda f: 'data:font/woff2;base64,' + base64.b64encode(open(f'{fdir}/{f}', 'rb').read()).decode()
    wr(pv + '/index.html', f'<!doctype html>\n<html lang="tr">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<title>{esc(meta["ad"])}</title>\n<style>' + fonts(name, fam, axes, b64) + style + '</style>\n</head>\n<body>\n' + fill(body, tx['tr'], 'ekran/tr/').replace('<!--DILLER-->', '')
       + f'\n<script>window.TFD={js_json({"lang": "tr", "multi": True, "pre": {k: v for l in LANGS for k, v in pr[l].items()}, "tx": {l: {"m": mg[l], "s": tx[l]} for l in LANGS}})}</script>\n<script>{CORE}</script>\n<script>{script}</script>\n</body>\n</html>\n')
    for cl in ('tr', 'en'): os.makedirs(f'{pv}/ekran/{cl}'); [shutil.copy(f'{ek}/{cl}/{n}.webp', f'{pv}/ekran/{cl}/') for n in shots]
    kb = lambda p: round(os.path.getsize(p) / 1024)
    print(f'{name}: sayfa {kb(out + "/index.html")} KB, app.js {kb(out + "/app.js")} KB, önizleme {kb(pv + "/index.html")} KB, ekran {shots}')
    if '--docs' in sys.argv:
        for x in LANGS[1:] + ['img', 'fonts', 'ekran', 'video']: shutil.rmtree(f'{DOCS}/{x}', ignore_errors=True)
        shutil.copytree(out, DOCS, dirs_exist_ok=True); print('docs/ güncellendi →', name)

for n in [x for x in sys.argv[1:] if not x.startswith('-')] or [x for x in ALL if os.path.exists(os.path.join(HERE, x, 'index.html'))]: build(n)
