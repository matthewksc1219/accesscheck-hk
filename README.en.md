# AccessCheck HK （易用自檢通）

A website accessibility self-check tool for organisations, schools, NGOs,
churches and developers: paste a page's HTML and see in three steps what
blocks people most. **Everything runs on your device — checked content is
never uploaded.** No ads, no trackers, no account, free for everyone, MIT.

> ⚠️ An automated self-check is **not a formal WCAG certification**.
> Automated tools find only some issues; a formal accessibility statement
> needs manual audit plus testing with disabled users.

[繁體中文](README.md) · [简体中文](README.zh-CN.md)

## How to use

1. **Add a page** — paste HTML, upload an `.html` file, or fetch a public URL
   (CORS, sign-in, bot protection or JavaScript rendering can make fetching
   fail; no fake results are shown — paste or upload instead).
2. **Run the check** — 34 automated rule types, each with severity, WCAG 2.2
   criterion, evidence and a concrete fix.
3. **Fix the top 3 first** — Simple mode with large text and buttons;
   Advanced mode adds full filtering, a manual checklist, a contrast
   calculator, and Markdown / JSON / CSV / print-PDF export.

## Features and limits

- Checks language declaration, title, viewport/zoom, heading order, landmarks,
  skip link, image alt, form labels, button/link names, duplicate ids,
  tabindex, ARIA references, iframe titles, table headers, video captions,
  autoplay, inline contrast estimate, font size, touch targets, focus
  outline, motion, semantics, autocomplete and form-error mechanisms.
- Transparent score formula (critical 8 / major 4 / minor 2 / info 0.5,
  capped at 16 per rule) — **not a compliance percentage**.
- Manual checklist, contrast calculator, Simple/Advanced modes,
  Traditional Chinese (HK) / Simplified Chinese / English, three text sizes,
  high contrast, reduced motion, low stimulation, Cantonese read-aloud (zh-HK).
- History stores score summaries locally only, **never the checked HTML**.
  PWA: first open needs a network connection, then basic features reopen offline.
- Only HTML source is analysed; JavaScript is not run, so dynamic content and
  computed external-CSS styles may be missed.
- No external AI and no API key — a deliberate privacy choice. Checked HTML
  is parsed with DOMParser and never executed.

Name candidates: AccessScan HK, InclusiveCheck HK.
**Trademark / domain / social handles not yet checked** — search before public promotion.

```bash
node tests/run.js
python3 -m http.server 8000
```

MIT License. Free for anyone to use.
