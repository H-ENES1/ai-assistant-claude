// node site/build/video/data.mjs üretir; elle düzenleme.
window.VDATA = {
 "tr": {
  "light": {
   "text": "Bu paragrafı İngilizceye çevir: Yarın sabahki toplantıya katılamayacağım, notları akşam paylaşırım.",
   "model": "Opus 5.5",
   "effort": "Yüksek",
   "tokens": 37,
   "pill": "≈ %0,2",
   "range": "%0,04–%2",
   "weekly": "≈ %0,02",
   "sub": "5 saatlik limitin",
   "mid": 0.24990565043282356,
   "low": 0.03620827302565141,
   "high": 1.9927467189263657,
   "kind": "save",
   "title": "Bu iş için Haiku 5.5 yeterli · effort: Düşük",
   "suggested": "Haiku 5.5",
   "sugEffort": "Düşük",
   "from": "%0,2",
   "to": "%0,03",
   "saving": 88,
   "type": "Çeviri",
   "conf": "high",
   "after": {
    "model": "Haiku 5.5",
    "effort": "Düşük",
    "pill": "≈ %0,02",
    "range": "%0,01–%0,1",
    "title": "Haiku 5.5 bu iş için uygun",
    "kind": "ok",
    "mid": 0.016804313868063647,
    "fit": 5951
   },
   "fit": 400
  },
  "heavy": {
   "text": "Hidrojen atomu için radyal dalga fonksiyonlarını adım adım türet ve Laguerre polinomlarıyla ilişkisini kanıtla.",
   "model": "Sonnet 5.5",
   "effort": "Orta",
   "tokens": 43,
   "pill": "≈ %0,4",
   "range": "%0,08–%1,7",
   "weekly": "≈ %0,04",
   "sub": "5 saatlik limitin",
   "mid": 0.38159104724133536,
   "low": 0.08173046361015758,
   "high": 1.697816036208902,
   "kind": "upgrade",
   "title": "Bu iş Sonnet 5.5 için zor olabilir: Opus 5.5 önerilir · effort: Yüksek",
   "suggested": "Opus 5.5",
   "sugEffort": "Yüksek",
   "from": "%0,4",
   "to": "%0,8",
   "saving": null,
   "type": "Problem çözme",
   "conf": "high"
  },
  "trap": {
   "text": "Çeviri sistemi olan bir web sitesi yaptıracağım, bu zor bir iş",
   "model": "Haiku 5.5",
   "effort": "Orta",
   "tokens": 28,
   "pill": "≈ %0,09",
   "range": "%0,03–%0,3",
   "weekly": "≈ %0,01",
   "sub": "5 saatlik limitin",
   "mid": 0.09231774893552949,
   "low": 0.025353676083002815,
   "high": 0.31045537601083484,
   "kind": "upgrade",
   "title": "Bu iş Haiku 5.5 için zor olabilir: Sonnet 5.5 önerilir · effort: Yüksek",
   "suggested": "Sonnet 5.5",
   "sugEffort": "Yüksek",
   "from": "%0,09",
   "to": "%0,4",
   "saving": null,
   "type": "Kod yazma",
   "conf": "high"
  },
  "eco": {
   "n": 50,
   "title": "Bu hafta kurtardığın su ve enerji",
   "waterL": "Su",
   "energyL": "Enerji",
   "water": "≈ 190 mL",
   "waterRange": "tahmin aralığı 77 mL – 570 mL",
   "waterMid": 194.20628862264988,
   "glass": "≈ 0,78 × su bardağı (250 mL)",
   "fill": 0.7768251544905995,
   "energy": "≈ 46 Wh",
   "energyRange": "tahmin aralığı 21 Wh – 110 Wh",
   "energyMid": 46.23959252920235,
   "phone": "≈ 2,4 × telefon şarjı (19 Wh)",
   "phones": 2.4336627646948603
  },
  "story": {
   "text": "Bu PDF'teki deney verilerini tabloya dök, ölçüm hatalarını hesapla ve sonuçları yorumla.",
   "model": "Sonnet 5.5",
   "plan": "Ücretsiz plan",
   "attach": "deney-verileri.pdf",
   "pages": 8,
   "pill": "≈ %62",
   "range": "%22–%228",
   "sub": "5 saatlik limitin",
   "mid": 62.43622742012781,
   "low": 21.680430981186845,
   "high": 228.30865285777756,
   "used": 72,
   "remaining": 28,
   "warn": "Bu mesaj büyük ihtimalle 5 saatlik oturum limitine sığmaz (kalan %28). 1 sa 20 dk sonra yenilenir (18:50).",
   "warnKind": "no",
   "bd": [
    {
     "k": "history",
     "label": "Geçmiş",
     "v": 0.5510712505716119
    },
    {
     "k": "thinking",
     "label": "Düşünme",
     "v": 0.17953361281099206
    },
    {
     "k": "output",
     "label": "Cevap",
     "v": 0.10945413678832011
    },
    {
     "k": "input",
     "label": "Mesaj ve ekler",
     "v": 0.07631143810139776
    },
    {
     "k": "tool",
     "label": "Araçlar",
     "v": 0.0836295617276783
    }
   ],
   "cache": "soğuk (son mesaj 1 sa 35 dk önce) · geçmiş baştan okunur",
   "cacheL": "Önbellek",
   "histTokens": 45000,
   "handoff": "Bu sohbet uzun (45.000 token) ve her mesajda büyüyor. Yeni sohbete geçmek için Claude'dan kısa bir devir özeti isteyebilirsin.",
   "handoffBtn": "Devir özeti istemini kopyala",
   "fresh": "≈ %21",
   "freshMid": 21.259881814521552,
   "peak": "Yoğun saatlerdesin (hafta içi 16:00–22:00, senin saatinle): claude.ai'de 5 saatlik limit şu an daha hızlı doluyor. Uzun işleri bu aralığın dışına bırakabilirsin.",
   "peakStartH": 16,
   "peakEndH": 22,
   "nowH": 17.5,
   "offH": 23.5,
   "nowL": "17:30",
   "offL": "23:30",
   "off": "≈ %42",
   "offMid": 41.85529134541188,
   "capTitle": "Kalan limitinle",
   "cap": [
    {
     "n": 4,
     "label": "kısa soru"
    },
    {
     "n": 3,
     "label": "açıklama"
    },
    {
     "n": 3,
     "label": "kod düzeltme"
    },
    {
     "n": 2,
     "label": "yazı"
    }
   ]
  },
  "name": "Claude için Token Tahmini"
 },
 "en": {
  "light": {
   "text": "Translate this paragraph into Turkish: I can't make tomorrow morning's meeting, I'll share my notes in the evening.",
   "model": "Opus 5.5",
   "effort": "High",
   "tokens": 33,
   "pill": "≈ 0.2%",
   "range": "0.03%–1.7%",
   "weekly": "≈ 0.02%",
   "sub": "of 5-hour limit",
   "mid": 0.23495999706657728,
   "low": 0.032719293999772685,
   "high": 1.7281168148371955,
   "kind": "save",
   "title": "Haiku 5.5 is enough for this task · effort: Low",
   "suggested": "Haiku 5.5",
   "sugEffort": "Low",
   "from": "0.2%",
   "to": "0.03%",
   "saving": 88,
   "type": "Translation",
   "conf": "high",
   "after": {
    "model": "Haiku 5.5",
    "effort": "Low",
    "pill": "≈ 0.01%",
    "range": "0.01%–0.1%",
    "title": "Haiku 5.5 fits this task",
    "kind": "ok",
    "mid": 0.01497511254362101,
    "fit": 6678
   },
   "fit": 426
  },
  "heavy": {
   "text": "Derive the radial wave functions of the hydrogen atom step by step and prove their relation to Laguerre polynomials.",
   "model": "Sonnet 5.5",
   "effort": "Medium",
   "tokens": 30,
   "pill": "≈ 0.4%",
   "range": "0.08%–1.8%",
   "weekly": "≈ 0.04%",
   "sub": "of 5-hour limit",
   "mid": 0.38123652014532106,
   "low": 0.0758265067136985,
   "high": 1.752332026281775,
   "kind": "upgrade",
   "title": "This may be hard for Sonnet 5.5: Opus 5.5 is recommended · effort: High",
   "suggested": "Opus 5.5",
   "sugEffort": "High",
   "from": "0.4%",
   "to": "0.8%",
   "saving": null,
   "type": "Problem solving",
   "conf": "high"
  },
  "trap": {
   "text": "I need a website built with a translation system, it is a hard job",
   "model": "Haiku 5.5",
   "effort": "Medium",
   "tokens": 21,
   "pill": "≈ 0.07%",
   "range": "0.02%–0.2%",
   "weekly": "≈ 0.01%",
   "sub": "of 5-hour limit",
   "mid": 0.06833247309602841,
   "low": 0.01878230739126196,
   "high": 0.23644575330329384,
   "kind": "upgrade",
   "title": "This may be hard for Haiku 5.5: Sonnet 5.5 is recommended · effort: Medium",
   "suggested": "Sonnet 5.5",
   "sugEffort": "Medium",
   "from": "0.07%",
   "to": "0.3%",
   "saving": null,
   "type": "Writing code",
   "conf": "low"
  },
  "eco": {
   "n": 50,
   "title": "Water and energy you saved this week",
   "waterL": "Water",
   "energyL": "Energy",
   "water": "≈ 170 mL",
   "waterRange": "estimated range 69 mL – 510 mL",
   "waterMid": 174.31986745318602,
   "glass": "≈ 0.7 × glass of water (250 mL)",
   "fill": 0.6972794698127441,
   "energy": "≈ 42 Wh",
   "energyRange": "estimated range 19 Wh – 96 Wh",
   "energyMid": 41.50473034599667,
   "phone": "≈ 2.2 × phone charge (19 Wh)",
   "phones": 2.1844594918945615
  },
  "story": {
   "text": "Put the experiment data in this PDF into a table, calculate the measurement errors and interpret the results.",
   "model": "Sonnet 5.5",
   "plan": "Free plan",
   "attach": "deney-verileri.pdf",
   "pages": 8,
   "pill": "≈ 56%",
   "range": "17%–197%",
   "sub": "of 5-hour limit",
   "mid": 55.59855337756207,
   "low": 16.983513016017554,
   "high": 197.3409242605399,
   "used": 72,
   "remaining": 28,
   "warn": "This will likely not fit in your 5-hour session (28% left). Resets in 1 h 20 min (06:50 PM).",
   "warnKind": "no",
   "bd": [
    {
     "k": "history",
     "label": "History",
     "v": 0.5700066615756646
    },
    {
     "k": "thinking",
     "label": "Thinking",
     "v": 0.16113799330529782
    },
    {
     "k": "output",
     "label": "Answer",
     "v": 0.108527395103668
    },
    {
     "k": "input",
     "label": "Message & files",
     "v": 0.07778305563097425
    },
    {
     "k": "tool",
     "label": "Tools",
     "v": 0.08254489438439533
    }
   ],
   "cache": "cold (last message 1 h 35 min ago) · history is re-read",
   "cacheL": "Cache",
   "histTokens": 45000,
   "handoff": "This chat is long (45,000 tokens) and grows with every message. To move to a new chat, you can ask Claude for a short handoff summary.",
   "handoffBtn": "Copy handoff prompt",
   "fresh": "≈ 21%",
   "freshMid": 21.205908195578477,
   "peak": "Peak hours (weekdays 04:00 PM–10:00 PM your time): on claude.ai the 5-hour limit fills faster right now. Consider moving long tasks outside this window.",
   "peakStartH": 16,
   "peakEndH": 22,
   "nowH": 17.5,
   "offH": 23.5,
   "nowL": "05:30 PM",
   "offL": "11:30 PM",
   "off": "≈ 38%",
   "offMid": 37.506123658123634,
   "capTitle": "With what you have left",
   "cap": [
    {
     "n": 4,
     "label": "short questions"
    },
    {
     "n": 3,
     "label": "explanations"
    },
    {
     "n": 3,
     "label": "code fixes"
    },
    {
     "n": 2,
     "label": "pieces of writing"
    }
   ]
  },
  "name": "Token Forecast for Claude"
 }
};
