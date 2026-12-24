<div align="center">

# Token Forecast

**Know what a message will cost *before* you send it.**

A free browser extension for [claude.ai](https://claude.ai) that predicts how much of your 5-hour and weekly Claude limit a message will use, **warns you before a message won't fit** so long work doesn't get cut off halfway, and accounts for chat history, attachments, cache and peak hours. It can also suggest a lighter model or effort when one is enough, and it learns your plan over time. Works on Free, Pro, Team, Max and Ultra, with Opus 5.6 and Sonnet 5.6. Everything runs in your browser.

[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0--or--later-blue.svg)](LICENSE)
![Version](https://img.shields.io/badge/version-0.17.0-1d4dff)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-555)
![Chromium 116+](https://img.shields.io/badge/Chromium-116%2B-555)
![UI languages](https://img.shields.io/badge/UI%20languages-10-2a7b57)
![No servers](https://img.shields.io/badge/servers-none-2a7b57)

**[⬇ Add to Chrome — free, from the Chrome Web Store](https://chromewebstore.google.com/detail/chbjpjhmkpgfocnfpdafkakjicdicige)**

[Chrome Web Store](https://chromewebstore.google.com/detail/chbjpjhmkpgfocnfpdafkakjicdicige) · [Website](https://h-enes1.github.io/ai-assistant-claude/) · [Releases](https://github.com/H-ENES1/ai-assistant-claude/releases) · [Türkçe README](README.tr.md)

<a href="https://h-enes1.github.io/ai-assistant-claude/"><img src="site/video/kapak-en.jpg" alt="Token Forecast intro video cover. Click to open the website with the 70-second video and a live demo." width="720"></a>

<img src="site/video/kisa-limit-en.gif" width="236" alt="100 balls stand for your 5-hour limit; 91 pop, and the next message needs 12."> <img src="site/video/kisa-gecmis-en.gif" width="236" alt="Your message is a few balls; the old chat that is read again is an avalanche of 94."> <img src="site/video/kisa-tiko-en.gif" width="236" alt="Tiko, a cluster of balls, turns yellow when a message is heavy and red when it won't fit.">

▶ [Detailed walkthrough on YouTube (4 min, older look)](https://www.youtube.com/watch?v=ud46oLRb4Fw) · [Türkçe](https://www.youtube.com/watch?v=0c4zPDzFAXE)

<sub>A 70-second intro video and a live demo of the real prediction engine are on the website. The interface in the video is illustrative; the numbers come from the extension's own engine.</sub>

</div>

---

## What's new in 0.17.0

- **Learns your limit faster.** claude.ai shows whole percentages, so small messages look like "0%". The extension now tracks the hidden fraction and looks for the limit size that fits all the readings. With simulated users the error in the limit is about 10% after 10 messages and 5% after 20 (0.16: 15% and 8%).
- **Thinking and token counts taken from real answers.** New models count about 22% more tokens for the same text; at Medium effort they hardly think at all, and at Max they think several times more than we assumed. On 4,154 real Claude answers the range now contains the true cost 80% of the time, up from 66%.
- **A second message sent while Claude is still writing** no longer spoils the measurement: both are measured together. Before, the first one was dropped and its cost landed on the second.
- **"With what's left"** now starts with your own average: "≈ 14 more messages like your recent ones". The list that said "500+" for everything is gone.
- **The weekly report total** comes from the usage that was actually read, so inflated forecasts from older versions no longer blow it up.
- **A Tiko that feels alive.** Eleven balls in the same colour language: blue is fine, yellow means careful, red means it won't fit. Every key you press makes one of them hop, and the yellow one rolls along the lines while the answer is being written. It keeps moving smoothly even when claude.ai is busy.
- **Attachments are read properly.** PDFs made with LaTeX counted as zero pages, and an iPhone photo (HEIC) could count as hundreds of thousands of tokens. Both are fixed, and very long pasted text no longer freezes typing.
- **A steadier number.** One extra word could move the forecast by up to 9%. Now it moves by about 0.2%.
- **A cleared draft is not a sent message.** The extension now records a message only when your text appears in the chat or a reply starts.
- **After an update**, an open claude.ai tab shows a small "reload the page" note instead of an old pill with stale numbers.
- **Safer reset.** One click in the window could erase what the extension had learned without a visible question. It now asks first.
- **Smoother everywhere.** The pill, card, suggestion, window and report move from one value to the next instead of jumping, and an open list or a half-typed setting is no longer lost when numbers refresh. If you have turned animations off in your system, nothing moves.
- **The Firefox preview** was tested in real Firefox for the first time. Two bugs are fixed: Word, Excel and compressed PDF files could not be read, and after an update the old pill stayed frozen next to the new one.
- What it has learned is kept: old measurements are converted to the new unit and the originals are stored too.

## What's new in 0.16.0

- **Free plan support.** For free accounts claude.ai sends the usage percentage only inside the reply, in a new stream format. The extension now reads it there, so the remaining limit, the "won't fit" warning and learning work after your first reply. Tested on a mock page, not yet on a real free account: if yours shows no percentage, please open an issue.
- **Narrower ranges for short questions.** The answer-length model now looks at what you ask for (an explanation, an essay, a label, code …) in English and Turkish, and the width of the range depends on the message. On real chats the length range went from 5.1× to 3.8× wide while still holding the truth 80% of the time.
- **One fact, one sum, one poem.** For requests like "Who wrote …?" or "Solve this equation" the old model expected answers 2–2.6 times too long. On 76 real answers the range now contains the true length about 90% of the time, up from about half.
- **"What fits in what's left"** now counts messages by their total, not by the worst case of each one, and uses a realistic example for each kind of task.
- **"It will be full by 18:40."** When your pace would fill the 5-hour limit within the hour, you get one notification with the time.
- What the weekly limit teaches now also helps the 5-hour forecast.

<details><summary>Older versions</summary>

### What's new in 0.15.0

This version is about one thing: a narrower range that is right more often.

- **Limit sizes start from published measurements** instead of rough guesses. The old Pro value was 4–5 times too small, so the first forecasts were 4–5 times too high.
- **New answer-length model**, fitted on real Claude answers. It reads requested lengths ("500 words"), short translations and the length of earlier answers in the chat.
- **No imaginary web search.** Every message that looked like research used to get 25,000 extra tokens, in the forecast and in learning.
- **Long, tool-using answers are now measured.** Older versions gave up after 10 minutes, or rejected the result as an outlier, so your most expensive messages taught it nothing. If recent answers in a chat used tools, the forecast now expects tools again.
- **The right plan.** Accounts with several organizations (personal and Team, for example) could be read as Free. The extension now uses the organization the page is using, and the window shows your plan.
- **Summarised chats.** When claude.ai has replaced old messages with a summary, those messages no longer count.
- Your earlier measurements are kept. The imaginary search cost is removed from them.

### What's new in 0.14.0

- **Opus 5.6 and Sonnet 5.6** (released 21 Dec 2026). Both are recognised, with their own default effort and their own thinking estimate per effort level.
- **Holiday promotion handled.** On paid plans, usage counts half toward your limits from 21 Dec 2026, 19:00 UTC to 4 Jan 2027, 00:00 UTC ([Anthropic](https://support.claude.com/en/articles/19096155-holiday-2026-usage-promotion)). The forecast includes this, says so on the card, and still learns your normal limit. Measurements that older versions took during the promotion are corrected once; none are deleted.
- **Ultra plan.** Verified Ultra accounts have no 5-hour limit, so the pill, card, badge and window show the weekly limit instead. Not yet tested on a real Ultra account.
- **New look.** Every dot is a part of your limit: 100 dots on the card, 10 on the pill. Blue is this message, yellow means careful, red means it won't fit.
- **Fixes.** A late usage read can no longer overwrite a newer value. Short Italian, Spanish, Portuguese, French and German messages are no longer taken for English.

</details>

## Why this exists

Claude Code shows your usage. The claude.ai chat screen does not. On claude.ai you open *Settings → Usage*, and there you only see what you have **already** spent. Limits often run out in the middle of a job, on a message you did not expect to be expensive.

Token Forecast brings that into the chat and goes one step further: it tells you **before you press send**.

| Feature | Settings → Usage | Usage meters* | **Token Forecast** |
|---|:-:|:-:|:-:|
| 5-hour and weekly percentage, reset time | ✅ | ✅ | ✅ |
| Inside the chat, next to the message box | ❌ | ✅ | ✅ |
| What this message will cost, before sending | ❌ | ❌ | ✅ |
| Which model is enough, and why | ❌ | ❌ | ✅ |
| Hidden cost of switching model mid-chat | ❌ | ❌ | ✅ |
| Roughly how many tasks the remaining limit allows | ❌ | partly | ✅ |
| Learns from your plan and habits | ❌ | ❌ | ✅ |
| "Why was that message so expensive?" explanation | ❌ | ❌ | ✅ |
| Weekly report, hourly heatmap, personal tips | ❌ | partly | ✅ |
| Cache and peak-hour countdowns | ❌ | partly | ✅ |

<sub>* We looked at the pages of eight usage extensions in October 2026. None offered a per-message estimate before sending or a reasoned model suggestion; all show usage after sending. One has a cache countdown, one a peak-hour countdown, one a heatmap.</sub>

## Screenshots

### The card: what this message will use

<img src="site/img/en/kart.png" alt="Forecast card with a field of 100 dots for the 5-hour limit, this message's share, cost breakdown and details" width="360">

Each dot is 1% of your 5-hour limit. Dark dots are already used, blue is this message, pale dots are left.

### A forecast and a reasoned suggestion above the message box

<img src="site/img/en/oneri.png" alt="Suggestion notice for a translation request: Haiku 5.5 is enough, effort Low, with sections for detected task, topic, effort suggestion, signals and basis" width="560">

A small pill shows the percentage of your limit the message will use, with an 80% range. Open **Why?** to see the detected task, the topic, what the extension looked at, and the basis for the suggestion (Anthropic's model-choice guide). If it is not sure, it never suggests a light model.

### Effort suggestions

<img src="site/img/en/effort.png" alt="Effort suggestion notice: Medium is enough instead of Max, with the amount of limit saved" width="560">

From Low to Max: which effort level is enough for this task, and how much limit you would save if your current setting is higher. It knows each model's default and the Extra high level.

### It looks at the task, not the word

<img src="site/img/en/tuzak.png" alt="Sonnet 5.6 suggested for a request to build a website that includes a translation system; Haiku is not suggested" width="560">

"I need a website with a translation system" is a build job, not a translation. The extension tells the difference and does not suggest Haiku. The automated tests contain 15 trap sentences like this plus real translation requests.

### Toolbar window

<img src="site/img/en/popup.png" alt="Extension popup: 5-hour session, weekly limit, what the remaining limit allows, weekly report row and personal calibration status" width="300">

Your 5-hour and weekly limits, what the remaining limit still allows (short questions, explanations, code fixes…), the weekly report, and the state of your personal calibration.

### Weekly report

<img src="site/img/en/rapor.png" alt="Weekly report page: spending cards, tips, model, task, topic and effort mix, hourly heatmap, learning-proof chart, most expensive messages" width="760">

Messages, limit spent, peak-hour share, model and task mix, topic and effort mix, a 7×24 hourly heatmap, the most expensive messages, forecast accuracy, a learning-proof chart and personal tips. It also shows the **water and energy you saved this week** by taking lighter-model or lower-effort suggestions, as everyday equivalents (drops, glasses of water, phone charges), always labelled as an estimate with a range, with the formula and sources one click away. Computed only in your browser from text-free records. Monday-morning notification, CSV export.

---

## What it does

### Before you send
- **Forecast before sending.** Prompt, attachments (images, PDF, Word, Excel, text), chat history, model, effort and cache state → percentage of your limit, with an 80% range.
- **Reasoned model suggestion.** Which model is enough, what it looked at, the basis, and how much you would save. 👍/👎 and a "wrong task type?" correction tune it to you.
- **Topic recognition.** Classifies a message into 16 topic areas and sub-topics (Science · Physics, Engineering · Electrical…) using about 2,600 keywords. For health, law and money questions it never suggests a light model.
- **Effort suggestion.** Low to Max, with the savings if your setting is higher. Creative writing is capped at Medium; proofs get at least High; hard coding on Opus can reach Extra high.
- **Cost breakdown.** How much of the cost comes from the answer, the reasoning, the history and the attachments.
- **Cache and peak-hour countdowns.** How many more minutes the chat history is read for free, and when peak hours end.
- **A pill you can move.** Drag it anywhere (or use Alt + arrow keys). It steps aside by itself when claude.ai's own model or effort menu opens.

### While you spend
- **At this pace, when does it run out?** Looks at your last hour and tells you whether the 5-hour limit fills before it resets.
- **Hand-off summary.** When a chat gets too long, one click copies a ready prompt asking Claude for a short summary to carry into a new chat.
- **Warnings and notifications.** "May not fit", context window, cache and peak hours; 50% / 75% / 90% thresholds and a "limit reset" notification; a toolbar badge.

### After you send
- **"Why was that so expensive?"** When the measured usage is far above the forecast, it lists likely reasons: history re-read after a long pause, peak hours, a long answer, or use on another device.
- **Weekly report** (see above).

### It learns
- **Personal calibration.** After every message it measures how your limit actually changed and learns your plan size (`k`), the peak-hour effect and the length of the answers Claude gives you.
- **An on-device task model.** Rules plus a small logistic-regression model (128 KB). Your corrections are learned on your device; what is stored is weight differences, never text.
- **Community priors (optional).** If you choose, you can copy a text-free summary of what was learned and paste it into a form, so new users start from real measurements instead of guesses. Nothing is sent automatically. `tools/aggregate.mjs` merges contributions.
- **Learning proof.** The report shows, from your own measurements, whether the forecast error is shrinking. If it is not, it says so.

### 10 interface languages
Turkish, English, German, French, Spanish, Italian, Portuguese, Russian, Japanese and Chinese, for both the extension and the website.

> **Honest limit:** message *analysis* (task type, topic, model and effort suggestions) currently works only for Turkish and English messages. In other languages you still get the token and limit forecast (token counting is tuned per language, but measured on fewer samples), without suggestions; the extension tells you so.
>
> The translations are machine translations that no native speaker has reviewed yet. Corrections are welcome.

### View switches
*Settings → View*: **Full** (forecast plus every suggestion) or **Compact** (forecast and limit/context warnings only), with individual switches for the model suggestion, effort suggestion, tips and the "why so expensive" explanation. Forecast, limit-full and context warnings are always shown.

---

## Install

**[Add it from the Chrome Web Store](https://chromewebstore.google.com/detail/chbjpjhmkpgfocnfpdafkakjicdicige)** in one click. Edge and Brave can install from the same page; Opera works with the “Install Chrome Extensions” add-on.

### Manual install (developer mode)

If you prefer, download the zip from [Releases](https://github.com/H-ENES1/ai-assistant-claude/releases) and load it unpacked. The same steps work in Chrome, Opera, Edge and Brave.

1. Unzip it into a folder (`manifest.json` must be directly inside).
2. Go to `chrome://extensions` (Opera: `opera://extensions`) and turn on **Developer mode**.
3. **Load unpacked** → pick the folder. Reload your claude.ai tab.

### Firefox (preview)

A Firefox build (Firefox 128+) is in the repository but not yet on addons.mozilla.org. It passes 19 checks in real Firefox 162 on a fake claude.ai page (`npm run e2e:firefox`: install, consent, forecast, attachments, measurement, update, network); it hasn't been tried with a real account yet. To try it: `npm run build:firefox`, then `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → `dist/firefox/unpacked/manifest.json`.

**Updating without losing what it learned:** before removing the old version, open the extension window → Settings → **Export my data**; after installing the new one, use **Import my data**.

**Something not working?** The **Health check** in the window shows the state of every step. Use **Copy log** when reporting a bug; the log contains no message text.

## How it works

```
cost  = w_model × [ new input + uncached history + tool input + 5 × (answer + thinking) ]
limit% = k_plan × cost        (k is learned separately for peak hours)
```

- **Token counting:** separate coefficients for Turkish, English and code, plus per-language factors for other Latin scripts (1.22 tokens/char), Cyrillic (1.54) and CJK (0.73).
- **Answer length:** log-normal, with per-task-type parameters fitted on real Claude answers from [WildBench](https://github.com/allenai/WildBench) and [AlpacaEval](https://github.com/tatsu-lab/alpaca_eval) (method: `tests/length/OKU.md`). It uses the task type, the length and wording of your message, and the length of earlier answers.
- **Plan limits:** the starting values come from published measurements (sources in `lib/forecast.js`); your own measurements replace them.
- **Task type:** rules (12 types, Turkish + English) produce scores; a small learned model uses those scores and word/character features together (`lib/learn.js`, weights in `lib/learn-weights.js`, training in `tests/ml/train.mjs`).
- **Uncertainty:** Monte Carlo (1,200 samples, reproducible).
- **Calibration:** a grid filter for `k` (`lib/limit-filter.js`): every candidate limit size keeps its own estimate of the hidden fraction behind the whole percentages, and each reading re-weights the candidates; hierarchical normal for answer length, an outlier filter and a 45-day half-life.
- **Measurement:** claude.ai sends messages from a Web Worker, so the main path is the page structure (the last user message changed = sent; the answer stopped growing = done). Usage is read at send time and 4 s and 30 s after the answer.
- **Cache:** a chat used within the last hour is read from the cache and does not count toward your limit. Switching model in a long chat makes the new model re-read the whole history, and the extension warns you.

### Does it actually learn? We measured.

200 simulated users with hidden true values (120 messages each) run the **real** forecast and calibration code of the extension. Each message is first predicted, then the truth is revealed and learned from.

| | Result |
|---|---|
| Error on a block's total: first 3 messages → last 40 | **1.97× → 1.49×** (a copy that does not learn stays at ~1.9×; perfect knowledge: ~1.58×) |
| 80% prediction interval covers the truth | **≈ 75%** of the time after 40 messages (target 80%) |
| Single-message error after 80+ messages: learning / perfect predictor floor | 1.53× / 1.51× |
| Limit size, our first guess 2.5× wrong (90 virtual plans, `tests/limit-filter.test.mjs`) | median error **11%** after 10 messages → **8%** after 20 → **6%** after 60 |
| 0.16 and 0.17 on the same 150 simulated Pro users (`tests/length/yaris.mjs`) | expensive messages (attachments, long chats, Max effort), messages 4–10: range **4.4× → 3.5×** wide; typical error after message 25: 1.39× → 1.25×; short questions: 7.1× → 5.9× wide, truth inside 79% → 76%. If your limit is half of what we assume, short questions hold the truth only 64% of the time in the first ten messages (0.16: 73%), then it recovers |
| 4,154 real Claude answers with API token counts ([bullshit-benchmark](https://github.com/petergpt/bullshit-benchmark), `tests/length/gercek.mjs`) | true cost inside the range 66% → **80%**, typical error 1.82× → 1.56×. Some thinking values were chosen by looking at the same answers, so this is not an independent test; single English questions only |
| 0.14 and 0.16 on the same 150 simulated Pro users, with real prompts and answer lengths (`tests/length/yaris.mjs`) | expensive messages after 25: range **3.9× → 2.4×** wide, truth inside it 71% → 83%; short questions: 12.4× → 6.0×, 70% → 79%; first three messages: 22× → 7.8×, 71% → 82%. If your limit is half of what we assume, the first ten messages hold the truth only 62–73% of the time, then it recovers |

Reproduce with `npm run proof` and `npm run proof:classifier`.

**What this does not prove:** the users are simulated, so real accounts may differ (the report's *Learning proof* section checks you against your own measurements). The spend of a single message cannot be known in advance, because answer length and hidden reasoning are random; the learning forecast falls to that randomness floor (about 1.5×) and cannot go lower. The goal is to hit the total and the interval.

### Task recognition accuracy (honest numbers)

| | Rules only | Rules + learned model |
|---|---|---|
| Task type, test 2 (120 everyday messages, written without looking) | 64% | **88%** |
| Task type, test 1 (120 messages; seen while the training data was being extended) | 62% | 82% |
| Task type, **blind set 4** (350 messages, 250 Turkish + 100 English, written by sub-agents that never saw the code or the other tests; 12 Nov 2026) | 41% | **46%** |
| Dangerous mistakes (taking a hard task for an easy one), two tests | 16 | 4 |
| Correct Haiku suggestions / wrong Haiku suggestions (two tests) | 32/80 · 0 | 66/80 · 1 |
| Suggestion test set (60 prompts): suitable · lighter than needed | 100% · 0 | 100% · 0 |

Topic recognition is keyword-based: on a nearly blind set of 90 messages written after the rules were finished, it found 71% with 1 wrong area; when it finds nothing it says "General" and the suggestion does not change. On blind set 4 (350 messages) it found an acceptable area for 66%, picked a wrong area for 64 messages and fell back to "General" for 55.

Blind set 4 is much harder than the earlier tests because its messages look like real use: 45% are longer than 20 words and many paste an e-mail, a table or code, while the training data has no example longer than 20 words. Earlier tests were written by the project in the same short style as the training data, so they overstated accuracy. Details: `node tests/blind4.mjs`.

The training and test messages were also written by the project, and accuracy on **real users' messages has not been measured**. Whether the suggested model or effort actually keeps the answer quality **has not been measured either**: the basis is Anthropic's documentation and support articles.

## Audit and quality checks

- **Prediction interval adapts to you** (`npm run stress`, 120 simulated users × 120 messages, 80% target): for a normal user the interval covers the truth 76% of the time at 6.0× wide (62% without the adjustment); for a regular user 87% at 2.9×; for an erratic user 65% at 10.9×; when the plan limit halves, 74%. The width is mostly short questions, whose answer length varies and which cost very little. Users are simulated, not measured on real accounts.
- **First real account** (22 Dec 2026, one Pro user, 16 measured messages): actual use 3%, the old forecasts added up to 10.7%, the new engine replayed on the same data gives 1.7%, with ranges 6.9× wide instead of 29×. Sixteen messages are too few to prove accuracy.
- **Does the model suggestion hold up?** First measurement, 11 Nov 2026 (80 prompts × Haiku/Sonnet/Opus, blind model judge, `tests/quality/RAPOR.md`): among 58 prompts that can be answered on their own, Haiku was suggested 13 times and its answer scored 4 or higher in all 13. A suggestion lighter than needed happened 5 times (9%, range 4–19%). Whether effort suggestions hold up, and human judgement, are not measured.
- **Blind set 5** (300 messages, 60% longer than 20 words, pasted e-mails, tables, code): new classifier weights lifted accuracy from 39% to 67% but doubled wrong Haiku suggestions (3 → 12), so by a rule written beforehand they were rolled back. Long messages remain the weak spot.
- **Security audit** (12 Nov 2026): no path was found for message text, attachments or chat content to leave the device. Nothing is read before consent, the page hook sleeps until consent, anything coming from the page is validated, and if the model, plan or usage cannot be read the extension says "Unread" instead of showing a guessed number. Extension pages may only connect to `claude.ai`.

## Privacy

On first install a consent page shows exactly what the extension reads and keeps; **nothing is read until you agree**. Everything is computed in your browser. Your message text, attachments and chats never leave your device. The extension has no server, no analytics and no tracking. It only runs on claude.ai, with your own session, and reads:

- the data of claude.ai's usage page (your 5-hour and weekly percentages);
- the length of the open chat's history, for cache and context calculations;
- the text and attachments in the message box, only to count tokens, locally.

Permissions: storage, alarms, notifications, and only the `claude.ai` site. Full [privacy policy](https://h-enes1.github.io/ai-assistant-claude/privacy.html). It never sends messages, changes settings or automates anything. The weekly report and the learned values contain no message text. A community contribution is shared only if you view it and copy it yourself. The end-to-end test checks the network: only requests to claude.ai, and the single POST is the page's own `/completion`.

## Known limitations

- It relies on claude.ai's **undocumented internals**. If Anthropic changes the page, an update is needed; the health check shows it immediately. Fragile modules: `lib/usage.js`, `lib/page.js`, `lib/conversation.js`, `inject/hook.js`.
- Reasoning tokens are never visible on claude.ai; they are learned only indirectly from usage changes.
- Using the same account on another device or in Claude Code at the same time can disturb measurements (the outlier filter removes most of it, and there is an "used elsewhere" explanation).
- Plan limit sizes and the peak-hour multiplier start as rough guesses. Anthropic does not publish them, so the extension learns them by measuring.
- Peak hours (weekdays 05:00–11:00 Pacific) fill the 5-hour limit faster; the multiplier is unpublished and learned.
- The basics (message box, model and effort selectors, usage reading and page-based measurement) were verified on the real claude.ai in October 2026 (v0.9.5, 3 measurements). The newer features were tested on a mock claude.ai page only.
- Not an official Anthropic tool.

## Development

```bash
npm install            # esbuild + playwright
npm test               # unit, learning, report, contribution, advisor, effort, domain, traps, language tests
npm run e2e            # Playwright against a mock claude.ai (254 checks)
npm run proof          # learning proof with simulated users
npm run build          # minified store package in dist/ (also adds the license headers)
node tests/ml/train.mjs  # retrain the task classifier
```

```
extension/                 the folder you load into the browser (manifest.json is here)
  background.js            service worker: usage reading, notifications, badge, the ONLY writer of calibration
  inject/hook.js           MAIN world; wraps fetch and reads usage from the response stream
  content/content.js       page logic: prompt/attachment reading, forecast, panel (pill), onSend/onDone
  popup/                   toolbar window and the full-page weekly report
  lib/                     usage, tokens, classify, domain, effort, advisor, forecast, calibrate,
                           learn, report, contrib, i18n, … (each a small module)
  _locales/<lang>/         every user-facing string, 477 keys × 10 languages
tests/                     unit tests, e2e.cjs, learning-proof.mjs, ML train/test data
tools/                     build-release.mjs, aggregate.mjs, i18n/ (translation sources)
site/                      the website: build/ has the source, index.html is the built page
docs/                      the website as served by GitHub Pages
```

Contributions are welcome: bug reports, selector fixes when claude.ai changes, **translation corrections**, and anonymized community summaries. See `CLAUDE.md` for the project rules (both languages together, privacy is non-negotiable, never suggest a light model when unsure).

## License and credits

Copyright © 2026 Hayrettin Enes Karalı. Licensed under the [GNU Affero General Public License v3.0 or later](LICENSE). You may read, run, modify and share it; if you distribute a modified version, you must release it under the same license with its source code and keep the copyright notices. **The names "Token Tahmini" and "Token Forecast" and the logo are not covered by the license** (AGPL section 7(e)); modified versions must use a different name. See [NOTICE](NOTICE).

Sources and attributions:
- **WildBench** (Allen Institute for AI) and **AlpacaEval** (tatsu-lab): Claude answers used to fit the answer-length model. No dataset text is included, only the fitted coefficients. Up to 0.14 the model used **CASTILLO** (Perez-Ramirez, Kostic, Boman, <https://arxiv.org/abs/2505.16881>).
- **lugia19/Claude-Usage-Extension** (GPL-3.0): only public observations about claude.ai internals were used as a source of ideas; no code was copied.
- **Anthropic model-choice guide:** <https://platform.claude.com/docs/en/about-claude/models/choosing-a-model>
- **Anthropic effort documentation:** <https://platform.claude.com/docs/en/build-with-claude/effort>
- **Anthropic support, model, effort and thinking settings:** <https://support.claude.com/en/articles/8664678-change-the-model-effort-and-thinking-settings>
- **Peak hours:** TechRadar (27 March 2026).

Token Forecast is an independent project and is not affiliated with Anthropic. "Claude" is a trademark of Anthropic PBC.

Developed by Hayrettin Enes Karalı, with help from Claude Code during development.
