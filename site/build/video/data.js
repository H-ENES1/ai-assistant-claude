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
   "plan": "Pro plan",
   "histMsgs": 40,
   "attach": "deney-verileri.pdf",
   "pages": 12,
   "pill": "≈ %13",
   "range": "%3,9–%41",
   "sub": "5 saatlik limitin",
   "mid": 12.78586964410776,
   "low": 3.9094692637988495,
   "high": 40.51029478701693,
   "used": 91,
   "remaining": 9,
   "warn": "Bu mesaj büyük ihtimalle 5 saatlik oturum limitine sığmaz (kalan %9). 1 sa 20 dk sonra yenilenir (18:50).",
   "warnKind": "no",
   "bd": [
    {
     "k": "history",
     "label": "Geçmiş",
     "v": 0.7021901976470091
    },
    {
     "k": "thinking",
     "label": "Düşünme",
     "v": 0.10390834096414558
    },
    {
     "k": "output",
     "label": "Cevap",
     "v": 0.06894953289698767
    },
    {
     "k": "input",
     "label": "Mesaj ve ekler",
     "v": 0.07283318629794312
    },
    {
     "k": "tool",
     "label": "Araçlar",
     "v": 0.05211874219391447
    }
   ],
   "cache": "soğuk (son mesaj 1 sa 35 dk önce) · geçmiş baştan okunur",
   "cacheL": "Önbellek",
   "histTokens": 90000,
   "handoff": "Bu sohbet uzun (90.000 token) ve her mesajda büyüyor. Yeni sohbete geçmek için Claude'dan kısa bir devir özeti isteyebilirsin.",
   "handoffBtn": "Devir özeti istemini kopyala",
   "fresh": "≈ %3,2",
   "freshMid": 3.1897504040065963,
   "peak": "Yoğun saatlerdesin (hafta içi 16:00–22:00, senin saatinle): claude.ai'de 5 saatlik limit şu an daha hızlı doluyor. Uzun işleri bu aralığın dışına bırakabilirsin.",
   "peakStartH": 16,
   "peakEndH": 22,
   "nowH": 17.5,
   "offH": 23.5,
   "nowL": "17:30",
   "offL": "23:30",
   "off": "≈ %8,5",
   "offMid": 8.473218766577805,
   "capTitle": "Kalan limitinle",
   "cap": [
    {
     "n": 11,
     "label": "kısa soru"
    },
    {
     "n": 8,
     "label": "açıklama"
    },
    {
     "n": 7,
     "label": "kod düzeltme"
    },
    {
     "n": 6,
     "label": "yazı"
    },
    {
     "n": 2,
     "label": "belge özeti"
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
   "plan": "Pro plan",
   "histMsgs": 40,
   "attach": "deney-verileri.pdf",
   "pages": 12,
   "pill": "≈ 13%",
   "range": "4%–42%",
   "sub": "of 5-hour limit",
   "mid": 13.02068408873404,
   "low": 3.9537611917285385,
   "high": 41.572896420680884,
   "used": 91,
   "remaining": 9,
   "warn": "This will likely not fit in your 5-hour session (9% left). Resets in 1 h 20 min (06:50 PM).",
   "warnKind": "no",
   "bd": [
    {
     "k": "history",
     "label": "History",
     "v": 0.6934527735360637
    },
    {
     "k": "thinking",
     "label": "Thinking",
     "v": 0.11534016793430688
    },
    {
     "k": "output",
     "label": "Answer",
     "v": 0.06919160535646117
    },
    {
     "k": "input",
     "label": "Message & files",
     "v": 0.07131898202729707
    },
    {
     "k": "tool",
     "label": "Tools",
     "v": 0.05069647114587118
    }
   ],
   "cache": "cold (last message 1 h 35 min ago) · history is re-read",
   "cacheL": "Cache",
   "histTokens": 90000,
   "handoff": "This chat is long (90,000 tokens) and grows with every message. To move to a new chat, you can ask Claude for a short handoff summary.",
   "handoffBtn": "Copy handoff prompt",
   "fresh": "≈ 3.3%",
   "freshMid": 3.313706315093121,
   "peak": "Peak hours (weekdays 04:00 PM–10:00 PM your time): on claude.ai the 5-hour limit fills faster right now. Consider moving long tasks outside this window.",
   "peakStartH": 16,
   "peakEndH": 22,
   "nowH": 17.5,
   "offH": 23.5,
   "nowL": "05:30 PM",
   "offL": "11:30 PM",
   "off": "≈ 8.7%",
   "offMid": 8.68881124313518,
   "capTitle": "With what you have left",
   "cap": [
    {
     "n": 11,
     "label": "short questions"
    },
    {
     "n": 8,
     "label": "explanations"
    },
    {
     "n": 7,
     "label": "code fixes"
    },
    {
     "n": 6,
     "label": "pieces of writing"
    },
    {
     "n": 2,
     "label": "document summaries"
    }
   ]
  },
  "name": "Token Forecast for Claude"
 }
};
