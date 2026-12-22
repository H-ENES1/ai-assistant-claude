#version 300 es
// Gökyüzü: serigrafi gibi düz renkli, kesik kenarlı katmanlar. Bütün değerler kaydırmaya ve deneme kutusuna göre dışarıdan gelir.
precision highp float;
uniform vec2 R; uniform float T, W;             // çözünürlük, zaman, bulut kayması
uniform vec3 cTop, cLow, cA, cB, cC, cSun, cH1, cH2, cFog; // gök üst/alt, bulut ışık/orta/gölge, güneş, tepeler, sis
uniform float cover, rain, fog, stars, mount, split, gustY; uniform vec3 cov3, sun; uniform float hillH, wide; uniform vec4 hole; // hole: yazının durduğu yerde bulut seyrelir (merkez x,y; yarıçap x,y; ekran oranı)
out vec4 o;
float h1(float n){ return fract(sin(n) * 43758.5453); }
vec2 h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float gn(vec2 p){ vec2 i = floor(p), f = p - i, u = f*f*f*(f*(f*6. - 15.) + 10.);
  #define G(a) dot(h2(i + a)*2. - 1., f - a)
  return mix(mix(G(vec2(0,0)), G(vec2(1,0)), u.x), mix(G(vec2(0,1)), G(vec2(1,1)), u.x), u.y); }
// Kabarık bulut: |gürültü| ters çevrilince yuvarlak lobolar çıkar
float puff(vec2 p, int k){ float s = 0., a = .56; for (int i = 0; i < k; i++) { s += a * (1. - 2.1*abs(gn(p))); p = mat2(1.62, 1.18, -1.18, 1.62)*p + 7.3; a *= .47; } return s; }
float st(float e, float x){ float w = max(fwidth(x), 1e-4)*.75; return smoothstep(e - w, e + w, x); }
float hill(float x, float k){ return .5*sin(x*1.7 + k*2.1) + .3*sin(x*3.1 + k*5.) + .2*sin(x*.8 + k); }
void main(){
  vec2 p = gl_FragCoord.xy / R.y; float asp = R.x / R.y, y = p.y, x = p.x;
  // Gökyüzü: 10 düz bant
  float g = clamp(1. - y + .05*gn(vec2(x*1.4 - W*.2, y*2.)), 0., 1.) * 10.; float b = floor(g) + smoothstep(1. - fwidth(g)*1.5, 1., fract(g));
  vec3 c = mix(cTop, cLow, pow(clamp(b/10., 0., 1.), 1.25));
  // Yıldızlar
  if (stars > 0.) { vec2 q = p*26., i = floor(q), r = h2(i); float d = length(q - i - .15 - .7*r), sz = .02 + .055*pow(r.x*r.y, 2.); float tw = .75 + .25*sin(T*1.3 + r.x*40.);
    float aw = 26./R.y; c = mix(c, vec3(1., .97, .86), (1. - smoothstep(sz*1.6 - aw, sz*1.6 + aw, d)) * step(.55, h2(i + 9.).x) * stars * tw * smoothstep(.12, .5, y) * (hole.z > 0. ? smoothstep(.7, 1.15, length((vec2(x/asp, y) - hole.xy)/hole.zw)) : 1.)); }
  // Güneş / ay: disk ve iki düz hâle
  float ds = length(p - vec2(sun.x*asp, sun.y)); 
  vec3 hl = mix(cSun, vec3(1., .98, .9), .72); c = mix(c, mix(c, hl, .15), 1. - st(sun.z*2.5, ds)); c = mix(c, mix(c, hl, .22), 1. - st(sun.z*1.65, ds)); c = mix(c, cSun, 1. - st(sun.z, ds));
  // Üç bulut katmanı, uzaktan yakına
  float cv = cover; if (split > .001) { float s3 = x/asp*3.; float k = s3 < 1. ? cov3.x : s3 < 2. ? cov3.y : cov3.z; cv = mix(cv, k, split); }
  for (int i = 0; i < 3; i++) { float f = float(i), sc = mix(2.7, 1.25, f/2.) * wide; vec2 q = vec2(x*sc*.8 + W*(.35 + .4*f) + f*17.3, y*sc*1.3 + f*9.1);
    vec2 wp = .16*vec2(gn(q*1.1 + T*.02), gn(q*1.1 + 5.));
    float n = puff(q + wp, 4) + .42*gn(q*.42 + 3.);                  // alçak frekans: aralarında gök görünen kümeler
    float up = y - mix(.40, .66, f/2.) - .02*gn(vec2(x*3., f)), k1 = mix(1.5, .10, cv), k2 = mix(9., .05, sqrt(cv)); // taban düz, tepe kabarık
    vec2 hq = (vec2(x/asp, y) - hole.xy)/max(hole.zw, .001); float hk = (1. - smoothstep(.55, 1.15, length(hq)))*step(.002, hole.z)*(1. - smoothstep(.55, .85, cv));
    float th = mix(1.12, .02, pow(cv, .8)) + hk*1.1, d = n - th - max(up, 0.)*k1 - max(-up, 0.)*k2;
    float m = st(0., d) * step(.004, cv); if (m <= 0.) continue;
    float dl = n - puff(q + vec2(-.07, .12) + wp, 3) - .42*gn(q*.42 + 3.), tone = dl*1.6 + clamp(up, -.1, .35)*mix(1.9, .5, cv) - .10 - .10*cv;
    vec3 col = mix(cC, cB, st(-.10, tone)); col = mix(col, cA, st(.10, tone));
    col = mix(col, mix(cTop, cLow, .65), .40 - .2*f);                // uzak katman havaya karışır
    c = mix(c, col, m); }
  // Dağlar (sis sahnesi): dört sıra, uzaktakiler havaya karışır
  if (mount > .001) for (int i = 0; i < 4; i++) { float f = float(i), hx = x*(1.1 + f*.35) + f*11.7; float r = .5 + .5*(1. - 2.*abs(gn(vec2(hx, f*3.)))) *.7 + .16*(1. - 2.*abs(gn(vec2(hx*2.7, f*5. + 2.)))) + .05*gn(vec2(hx*9., f));
    float top = (.50 - f*.105)*mount*(.35 + .75*r); vec3 mc = mix(mix(cLow, cC, .55), cH1, .25 + f*.25); float m = st(0., top - y); 
    float lit = st(.0, gn(vec2(hx*2.7 + .06, f*5. + 2.)) - gn(vec2(hx*2.7 - .06, f*5. + 2.)) + (y - top)*1.2 + .03); mc = mix(mc, mix(mc, cA, .28), lit*step(top - y, .16)); c = mix(c, mc, m); 
    if (fog > .001) { float ln = gn(vec2(x*.9 + W*(.5 + .3*f) + f*4., y*7. - f*2.)) + .5*gn(vec2(x*2.3 - W*.6, y*13. + f)); float lv = fog*1.5 - .32*f*(1. - fog) + ln*.55 - max(0., y - .34 + f*.04)*1.5*(1.3 - fog); c = mix(c, cFog, .42*st(.55, lv) + .36*st(.85, lv)); } }
  else if (fog > .001) { float ln = gn(vec2(x*.9 + W*.6, y*7.)); c = mix(c, cFog, fog*(.4*st(.3, fog + ln*.5))); }
  // Yağmur: iki katman ince çizgi
  if (rain > .001) { for (int i = 0; i < 2; i++) { float f = float(i), sl = .16 + .05*f; vec2 q = vec2(p.x + p.y*sl, p.y); float n = mix(46., 26., f); float cx = floor(q.x*n), r = h1(cx + f*71.), len = mix(.10, .19, r); 
      float ty = fract(q.y*.9 + T*(1.15 + .5*r + .4*f) + r*9.); float wv = abs(fract(q.x*n) - .5)/n*R.y; float on = step(r, rain*.92);
      c = mix(c, cA, (1. - smoothstep(.55 + .3*f, 1.1 + .3*f, wv)) * step(ty, len) * on * (.42 + .22*f)); } }
  // Tepeler (Tiko'nun yürüdüğü yer)
  float y1 = hillH + .046 + .034*hill(x*1.3, 1.), y0 = hillH + .021*hill(x*1.1, 0.);
  c = mix(c, cH2, st(0., y1 - y)); c = mix(c, cH1, st(0., y0 - y));
  o = vec4(c, 1.);
}
