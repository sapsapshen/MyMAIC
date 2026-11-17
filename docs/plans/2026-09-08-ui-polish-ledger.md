# MyMAIC whole-app UI sweep — ledger

Date opened: 2026-09-08 · Skill: fantastic-ui (recursive-polish mode)
Status source of truth across sessions. TodoWrite mirrors the current batch only.

## The one-sentence brief (recovered from prior art — Phase B, NOT a new brief)

> Light-ground academic teaching workbench: a tinted paper ground with hairline-separated
> panels, one action hue per theme (campus green `#176b4d` / charter navy `#14507a`) plus
> brass as restrained emphasis, system-stack typography with tabular numerals, and warmth
> carried by language and pacing rather than decorative effect — per PRODUCT.md and
> fantastic-ui Preset J (Charter Navy).

Prior art: `src/styles/design-system/{tokens,materials,theme-campus-light,theme-charter-navy}.css`.
The `--c-*` semantic namespace is canonical; legacy contracts (`--color-`, `--plat-`, `--mc-`,
bare names) are filled by the themes and stay as aliases. `--ss-*`, `--uds-*`, `--drexel-*`
were frozen at Apple values by 115 and must be re-themed or migrated to `--c-*`.

## Baseline measurements (2026-09-08, before any change)

- Color literals outside the 4 design-system files: **5,022** (legacy stack 4,757 + modules 235 + tokens-unified 28 + globals 2; +22 in auth.css = 5,044)
- `!important`: legacy stack **6,414** vs design-system 485. `115-apple-design-system.css` alone: 3,577 (56%)
- `115`: 7,384 lines = 21% of legacy lines, 2,081 color literals = 44%, 477 `__retired__` hacks, 23 nuclear selectors
- `box-shadow`: 712 · `border-radius`: 1,010 decls / 34 literals / 4.7% tokenized · `backdrop-filter`: 156
- Text dimmed by static opacity (ship blockers): ~16 instances (95-platform-ui ×7, 98 ×1, 111 ×1, 112 ×1, 10 ×1, 50 ×4, auth.css ×1 stacked, 40 ×1 animated)
- Token probe: `--ss-*`, `--uds-*`, `--drexel-*` resolve to Apple values in BOTH themes (605 var() uses); home page pixel-identical across themes
- Copy findings: 45 total (25 live / 20 dead) — see audit table in conversation; categories A design-meta 11, B hype 6, C fake stats 10, D placeholder 5, E audience 7, F locale 6
- Dead code: 21 zero-importer .tsx + 1 dead module.css + 2 dead exports + vendored hyperframes/ (excluded)
- `middleware.ts` inert under Next 16 dev (empty dev manifest) → /courses 301 and /classroom auth gate not running

## Decisions (user-confirmed 2026-09-08)

1. Existing dual-theme DS governs. Gut 115's ROOT RESET + NUCLEAR sections; strip white-lock !important from 100/112; re-theme --ss/--uds/--drexel; then drop theme !important walls.
   - **Refined during 0c:** the theme `!important` walls and their "Surface lockdown" sections are **not** dropped in 0c. ~1,900 `!important` literals remain in the legacy stack (104:337, 101:248, 102:229, 98:210, 95:144, …); stripping the walls now would flip chrome/nav back to hardcoded legacy values. Walls come down per-surface in batches 1–9 as each surface stops relying on them, and are re-checked at the Batch 10 gate.
2. middleware.ts → proxy.ts (Next 16). Delete /courses + /courses/[id] routes and their fabricated marketplace copy.
3. Delete all 21 dead components; the 4 with uncommitted user edits are backed up first.

## Surface inventory (Phase A traversal, 2026-09-08)

| Surface | Type | Routes | Status | Batch |
|---|---|---|---|---|
| **Foundation (mechanical, unblocks all)** | | | | |
| 115-apple-design-system.css §1+NUCLEAR | token-blocker | all | done (0c) | 0c |
| 100-white / 112-site-system white-lock | token-blocker | all | done (0c) | 0c |
| --ss/--uds/--drexel/--uni/--w re-theming | tokens | all | done (0c) | 0c |
| theme files !important walls | tokens | all | deferred → per-surface | 1–9, 10 |
| 21 dead .tsx + dead css + dead exports | dead | — | done (0a) | 0a |
| middleware.ts→proxy.ts; courses routes | routing | /courses,/classroom | done (0b) | 0b |
| **Shared primitives (migrate BEFORE routes)** | | | | |
| PlatformNav + 4 overlays | shared(×15) | all UI | done (1) | 1 |
| SiteLogo / logo-full.webp brand fix | shared(×15) | all UI | done (1) | 1 |
| ConditionalChrome | shared(×16) | all | done (1) | 1 |
| SubscribeFooter (+AmbientImageCarousel) | shared(×13) | 13 routes | done (1) | 1 |
| chrome.css single chrome source + paint strip | shared(×15) | all UI | done (1) | 1 |
| ui/icons | shared(×7) | classroom family | not-audited | 4 |
| SlideVisualPanel | shared(×2) | classroom, pptx | not-audited | 4 |
| AgentTraceTimeline | shared(×2) | classroom, agents | not-audited | 4 |
| CategoryIcon | shared(×2) | courses (deleted 0b) | done (deleted) | 0b |
| **App shell** | | | | |
| RootLayout (skip link, lang) | layout | all | not-audited | 9 |
| error / loading / not-found | layout | all | not-audited | 9 |
| classroom/[id]/error | layout | classroom | not-audited | 9 |
| **Routes (traffic order)** | | | | |
| / home | route | — | not-audited | 2 |
| /practice | route | — | not-audited | 2 |
| /classroom/[id] shell | route+panel | — | not-audited | 3 |
| ClassroomShellCenter/Controls/Nav | subpanel | classroom | not-audited | 3 |
| AgentActivityModal | overlay | classroom | not-audited | 4 |
| AgentTracePanel | overlay | classroom | not-audited | 4 |
| ClassroomShellVideoModal | overlay | classroom | not-audited | 4 |
| PptPreviewLightboxDialog | overlay | classroom | not-audited | 4 |
| QuizScene / PBLSessionPanel | panel | classroom | not-audited | 4 |
| /classroom/[id]/agents | route | — | not-audited | 4 |
| /generation-preview + AgentReveal | route+overlay | — | not-audited | 5 |
| /pptx-preview | route | — | not-audited | 5 |
| /explore | route | — | not-audited | 6 |
| /guide | route | — | not-audited | 6 |
| /dashboard | route | — | not-audited | 6 |
| /auth (AuthForm + BrandCopy) | route+panel | — | done (7) | 7 |
| /pricing | route | — | done (7) | 7 |
| /settings | route | — | done (7) | 7 |
| /mentor TutorPageClient + 6 workspaces | route+panels | — | done (8) | 8 |
| TutorSessionView / support panels | panel | mentor | done (8) | 8 |
| /courses, /courses/[id] | route | — | deleted | 0b |
| /tutor | route | redirect only | ok | — |
| **Excluded** | | | | |
| hyperframes/ (vendored, unreachable) | vendored | — | excluded | — |
| remotion-composition/ (server-only video) | server | — | excluded | — |

Statuses: not-audited → tokens-mapped → primitives-applied → a11y-passed → done.
Deferred rows are recorded here so the next session inherits scope, not amnesia.

## Batch results

### 0a — dead code (done)
21 zero-importer `.tsx` + 1 dead `.module.css` + 2 dead exports deleted; the 4 carrying
uncommitted user edits backed up first. `CategoryIcon` went with the 0b route deletion.
Vendored `hyperframes/` and server-only `remotion-composition/` stay excluded.

### 0b — routing (done)
`middleware.ts` → `proxy.ts` (Next 16 registers proxy in prod builds; webpack dev does not
execute it and turbopack dev 500s app-wide, both pre-existing). `/courses` and
`/courses/[id]` routes deleted along with their fabricated marketplace copy. Stale
`.next/types` validators cleared after the route deletion.

### 0c — cascade war (done, verified)
One new file, `src/styles/design-system/legacy-aliases.css`, is now the single definition site
for every frozen legacy family: `--ss-*` (was 112), `--uni-*` (was 97), `--drexel-*` (was 98),
`--uds-*` (was 101), the `--plat-*` gaps + `--w-*` (was 95/100). Each name is re-pointed at the
themed `--c-*` namespace; alpha tints and semantic `-bg`/`-border` pairs use
`color-mix(in srgb, var(--c-*) N%, transparent|var(--c-surface-solid))`. Selector is
`:root, html[data-theme]`, so themes still win by specificity (`html[data-theme="x"]` 0,1,1).
Layout constants (max widths, nav height, spacing steps) kept their original values — rhythm,
not identity.

Token blocks deleted from their authoring files: 112 (17 decls), 97 (20), 98 (16), 101 (73,
the whole "1. DESIGN TOKENS" section), 100 (rewritten by script to 52 themed lines). Chrome and
component rules in those files are untouched — only the definitions moved.

Zero-webfont gate closed: the Google Fonts `@import` (Inter + Playfair Display) and all four
unlayered `--font-ui/--font-primary/--font-heading/--font-display` overrides were removed from
104, plus the `--font-ui` literal in 00-foundation and the dark `:root` palette + dark
`html, body` gradient block in 50. `--font-ui`/`--font-display` now resolve to the design
system's system stacks in both themes.

Import order in `layout.tsx`: numeric legacy stack → `legacy-aliases.css` →
`theme-campus-light.css` → `theme-charter-navy.css`. Also fixed a dangling unterminated
comment at EOF of 115 (left by the earlier NUCLEAR cut) that was 500-ing the dev server.

**Verification** (`OUT=after-0c node tmp/ui-before/capture.mjs`, 14 routes × 2 themes, zero
route errors, 28 screenshots + computed-style token probe):
- Every probed legacy family now resolves per-theme, e.g. `--ss-paper` #f4f7f2 vs #f4f7fa,
  `--uds-cta` #176b4d vs #14507a, `--w-gold` #c58a2b vs #c6a66a; `--bg`, `--brand-press`,
  `--shadow-lg` themed.
- Baseline was 13/26 probes identical across themes + 5 families fully frozen. After: 11/65
  identical, and all 11 are legitimately theme-independent (white surfaces, danger, success).
- Home screenshots are pixel-different between themes (md5 changed) and visibly so: campus
  renders a green accent / green CTA / mint band, navy a navy accent / coral hero highlight,
  both on the same light academic ground with no layout breakage.
- `--ref-bg` was probed as "still frozen" — **false positive, dropped from the probe list.**
  The whole `--ref-*` family is published *and* consumed only inside
  104-reference-theme-alignment.css, and every `--color-*` name it feeds is overridden by both
  theme files with `!important`. No alias added; aliasing a dead token would just be noise.

### 1 — shared chrome (done, verified)
Components: `platform-nav` lost the dead glass search pill; `THEME_OPTIONS` relabelled to the
two live themes; `PROGRESS_STEPS` recast to the five real workflow steps (目标/预览/课堂/辅导/
探索 → /practice /pptx-preview /dashboard /mentor /explore). `site-logo` rewritten as a text
wordmark (no Image/webp); `src/lib/brand.ts` + the three aristAI logo assets deleted.
`conditional-chrome` SELF_CHROME_PATHS = `/`, `/practice`, `/dashboard`. `subscribe-footer`
rebuilt as a quiet band with a real CTA.

`src/styles/design-system/chrome.css` (new, imported last) is the single presentation source
for bar / rail / drawer / brand / footer — tokens only, no backdrop blur anywhere. Legacy
chrome paint was stripped from the numbered stack by `tmp/ui-before/strip-chrome-paint.mjs`
(−1091 decls / −243 rules over three idempotent runs); the chrome sections and chrome lockdown
blocks were deleted from both theme files.

Strip collateral, found and fixed:
- Mixed chrome+non-chrome selectors lost the non-chrome paint. Live hits repaired: the
  app-wide primary-CTA fill + pill radius re-added to 102 scoped to non-chrome selectors only;
  the `--osc-*` family (Apple white / charcoal / #0071e3 blue) moved into legacy-aliases
  re-pointed at `--c-*`, which also removes the blue leak at its source.
- Rules that mention chrome only inside `:not(...)` were stripped by mistake (104 reference
  resets, 108 vivid, dead high-contrast). The live ones painted competing reference looks
  (white-bg/black-text buttons, black borders, yellow active tint); they stay gone — the themes
  own those states now, and screenshots confirm no surface lost paint it needed.
- `.plat-mobile-drawer__overlay` lost its `opacity:0` hidden state, so a broad 115
  `[class*="overlay"]` rule painted a grey scrim over the first viewport. chrome.css now owns
  the overlay's hidden/visible states.
- The footer CTA was out-ranked by a broad `[class*="footer"]` rule plus a scoped
  `a { underline !important }`; chrome.css scopes the CTA under
  `html[data-theme] body.mymaic-redesign-body` with `text-decoration: none !important`.
- 112 lane bug: rail padding applied on home/guide because `:has(.plat-progress:not([hidden]))`
  matches a `display:none` rail; fixed with `:not(:has(.home-command-center))` and
  `:not(:has(.redesign-guide-page))`.

Verification (`OUT=after-b1c`, 28/28 clean): light bar with visible links, filled accent CTA and
the "M MyMAIC" wordmark on both themes; rail and footer band themed per theme (green vs navy);
grey veil gone; footer CTA a filled pill.

### New defects found in the after-0c screenshots
- **Nav links nearly invisible on the dark ink bar**, both themes → fixed in Batch 1.
- **aristAI wordmark** is the wrong brand asset → fixed in Batch 1 (`site-logo.tsx` rewritten,
  `public/logo-full.webp` and siblings deleted).
- **Navy hero's first headline line is dark-on-dark** (low contrast) → Batch 2.
- **charter `--mc-coral` (#f46b5d) / `--mc-mint`** are theme-owned decorative hues that break
  single-accent → Batch 2.
- Dimmed-text counts persist per theme (classroom 8, practice 3, mentor 2) → Batch 10 a11y
  phase, alongside the ~16 static-opacity ship blockers from the baseline.

### New defects found in the after-b1c screenshots
- **Home hero + command-final band: white headline on a light ground.** The theme surface
  lockdown overrides 110's dark `--mc-ink` ground while 110 still forces `#f7fbff` text →
  Batch 2 (recolor the command-center page onto the themed light ground).
- **Practice role cards / capability pills keep a blue selection accent** from a source other
  than `--osc-cta`; hero photo carries white text at low contrast → Batch 2.
- **Pricing plan CTAs render outline / bare text** (their classes sit outside the restored
  primary-fill list) and the page ends in a tall empty page-alt band → Batch 7.
- charter-navy's broad `#main-content :is(p,li,span,label,a)` text wall can force ink labels
  onto filled primary buttons → re-check when the walls come down in Batch 10.

### 2 — home + practice (done, verified after-b2d)
- **Home recolor onto the themed ground** (`110-home-command-center.css` rewritten): `:root`
  reduced to `--mc-max`; hero/sections/final/footer all paint from `--c-*` via the new
  `--mc-*` alias block in `legacy-aliases.css`. Ink headline + primary accent, filled primary
  CTA, light media frame and capability cards, hairline-separated final + footer bands.
- **Home full-bleed restored.** Three leftovers inset the page: 115's duplicate home section
  (1,130 lines, deleted — 110 is the single home source), the theme shell-width lockdown
  (`:not(.home-command-center)` added in both theme files), and 115's attribute-gated 176px
  progress lane (home hides the rail, so the lane rules were deleted).
- **Navy home CTA was navy-on-navy**: the navy body-text wall (`#main-content
  :is(p,li,span,label,a) !important`) outranks page-level button paint. Wall narrowed with
  `:not([class*="primary" i])/:not([class*="cta" i])` (+descendants) and `:not(figcaption)`
  exclusions; `chrome.css` footer CTA paint marked `!important`. Navy's hardcoded
  `.command-hero` ground deleted (it resolved to light ink after the `--mc-*` aliasing).
- **Practice selection accent re-pointed**: the winning blue was 102's hardcoded
  `#0071e3 !important` active-state wall; the whole practice wall block in 102 now paints
  from `--c-*` (surface/line/ink/muted + primary tint for active chips and pills), and 108's
  pure-black composer-text hack was deleted.
- **Practice hero photo caption** got a bottom scrim + light text (was ink-on-photo).
- **F1 locale leak fixed**: eight hardcoded Chinese home labels (media frame brand/live/
  caption, loop + capabilities section labels, output tag, trace footer, final label) moved
  into the `COPY` dictionary for zh-CN / en-US / es-ES; en-US render verified by probe.
- Verified: `tmp/ui-before/after-b2d/` (home + practice, both themes) — ink-on-light hero,
  filled CTA with legible label on both themes, green/navy selection states, legible caption.
- Still open for later batches: pricing plan CTAs + empty band (B7), navy text wall full
  removal (B10), dimmed-text counts (B10).

### 3 — classroom shell core (done, verified after-b3c)

- **Rail overlapped column one on the immersive runtime**: the runtime is full-bleed and
  carries its own top progress, so the fixed left rail is redundant there. 96 now hides
  `.plat-progress` when `.classroom-page--runtime` is present (same precedent as home).
- **Cream `#f9f6f0` ground + gold progress re-pointed**: 96's html/body/runtime-shell
  backgrounds now use `var(--c-page)`; `.cr-top-progress` uses `--c-line` and its fill
  `--c-primary`.
- **Ink-on-dark controls + dark-on-dark student bubble**: 96 rewrites the bubble and
  control paint onto tokens — base bubble surface/line/ink, teacher `--c-warm` tint,
  student `--c-success` tint, `.cr-btn:not(.cr-btn--ask)` surface/line-strong/ink-2,
  `.cr-btn--ask` filled `--c-primary`/`--c-on-primary` with `--c-primary-strong` hover.
- **Legacy neotech dark layer re-pointed** (50:241-258): the `.feature-pill /
  .roundtable-button / .agent-tab / .back-button / .cr-chip / .cr-btn` group and its
  `--active` variants no longer hardcode navy/cyan; they paint from `--c-line-strong /
  --c-surface-solid / --c-ink-2` with a primary tint for active. This also pre-fixes the
  agents-page tabs.
- **Gray Apple-switch pill on the scene dropdown**: 115 section 29 used over-broad
  `[class*="toggle"]` / `[class*="switch"]` substring selectors that matched NO real switch
  (the only toggle UI uses a data-testid) but did match `.cr-nav__toggle*`. Both substring
  selectors deleted, `[role="switch"]` kept, off-track gray literal re-pointed to
  `--c-line-strong`. 96 gives the toggle explicit control paint (surface/line/`--r-tile`).
- **Off-system indigo/orange mode chips**: `.cr-nav__mode-btn--quiz` now an `--c-info`
  tint, `--pbl` a `--c-warm` tint, both ink-2 text with neutralized hover shadows (96).
  Chevron brown `#8b7355` re-pointed to `--c-muted`.
- Verified: `tmp/ui-before/after-b3c/` (classroom + agents, both themes) — rail gone,
  legible warm/green bubbles, filled primary ask button, on-system toggle + mode chips.
- Note: `classroom/demo-1/agents` renders its not-found empty state on direct navigation
  (its data lives in the runtime store); the real review page is Batch 4's concern.
- Capture flakiness: the classroom runtime needs a warm dev server; a cold recompile makes
  the capture window catch the loading screen (after-b3 vs after-b3b). Re-run once warm.

### 4 — classroom overlays + agents review (done, verified after-b4a)

- **Agents review page was unreachable in captures**: its payload lives in
  `mymaic:classroom:<id>` localStorage, written only after a real interaction, so direct
  nav always hit the not-found empty state. Added a shape-correct fixture
  `tmp/ui-before/fixtures/classroom-demo-1.json` (2 scenes / 3 agents / 2 runs with trace
  events) and a `FIXTURES` seeding step in `capture.mjs`.
- **Capture settle raised 600ms -> 1600ms**: the agents page constrains heights only after
  hydration; the short wait froze a transient overflowing layout (1707x1819 fullPage).
- **i18n leak in the trace timeline**: `agent-trace-timeline.tsx` hardcoded English
  "Thinking / Tool Call / Tool Result" while receiving a localized `eventLabels` map; the
  three block components now take and render the resolved label (zh-CN shows 思考 /
  工具调用 / 工具结果).
- **Status/error trace rows stacked vertically**: `.cr-trace-event--status` and `--error`
  set `display:flex; align-items:center` but inherited `flex-direction: column` from the
  base `.cr-trace-event`, producing a tall centered block; both now force `row`.
- The bare `#` seen on event rows was the fixture missing `seq`, not a product defect;
  fixture events now carry seq and render `#1..#5`.
- **Overlays verified on-system**: quiz (primary progress fill, legible option rows,
  disabled prev/submit dimmed), PBL (角色选择/里程碑 tabs, role cards), roundtable
  discussion (runs offline with canned turns; warm/green bubbles, navy/green ask button).
- Verified: `tmp/ui-before/after-b4a/` — agents top+bottom and ov-quiz/ov-pbl/ov-discussion
  on campus-light, agents + ov-pbl/ov-discussion on charter-navy.

### 5 — generation-preview + pptx-preview (done, verified after-b5c)

- Reachable surfaces are the session-missing empty states (populated states need a live
  generation session / PPTX task), so the sweep covered those on both themes.
- **Copy recast (meta -> user voice)**: `messages.ts` `sessionMissingHint` zh/en/es was
  system-routing speak ("生成页只承接已经确认过的课堂需求与预览结果。"); now tells the user
  what appears here once a goal is confirmed. `pptx-preview/page.tsx` `missingHint`
  zh/en/es was spec voice ("PPTX 预览用于先确认…再决定是否…"); now direct guidance
  ("先在这里确认幻灯片结构与讲解旁白，再进入课堂生成。").
- **Washed-out photo on the pptx empty card**: 100's `.preview-card::before` paints a busy
  campus photo at 0.18 opacity with a 28s ken-burns loop; the empty card carries BOTH
  `.preview-card` and `.preview-card--empty`, so dropping the `--empty` selector did
  nothing — the rule needed `:not(.preview-card--empty)`. Empty states are now plain
  surface cards, consistent with the agents / generation empty states.
- Verified: `tmp/ui-before/after-b5c/` — clean white empty cards, ink headings, legible
  guidance lines and buttons on campus-light and charter-navy.

### 6 — explore + guide + dashboard (done, verified after-b6c/b6d/b6e)

- **Explore hero invisible copy (root cause = legacy 98 navy layer)**: 98-drexel-chrome.css
  painted `.explore-hero` as a Drexel navy photo card with `#fff !important` copy and a
  gold/translucent-white button set. 100 flattens the hero to a light surface card, so the
  white `!important` text vanished on it (h1/subtitle/secondary button/metric numbers all
  white-on-white) while 98's `--drexel-gold` (!important, later than 102) made the primary
  CTA an amber pill. Deleted 98's whole explore paint block (bg + white copy + buttons +
  metric glass), keeping only its color-agnostic centering layout. Tokens then govern:
  ink h1/subtitle, `.ss-card` metric cards, 102's `--osc-cta` green primary.
- **Global primary-CTA override retokenized**: 104's `:is(.primary-action, .explore-btn--primary,
  .auth-form__submit, .uds-btn--primary, .home-hero__cta--primary, .sample-btn--primary)`
  painted every primary CTA white-bg/black-text `!important`, beating 102's green at equal
  specificity (later file). Re-pointed to `--c-primary` / `--c-on-primary` (+strong on hover)
  so all primary CTAs are the DS action hue site-wide.
- **Dashboard bar chart had no paint at all**: markup uses `.plat-dash-bar` / `--peak` but no
  CSS rule painted them (95 only had a transition on the differently-named
  `.plat-dash-activity-bar`), so bars rendered transparent. Added token fill: soft
  `color-mix(--c-primary 32%, surface)` for normal days, solid `--c-primary` for peaks.
- **Copy recast (fake stats / audience -> honest overview)**: dashboard hero greeted a
  logged-out visitor with "欢迎回来 / 你已连续学习 14 天" over hardcoded STATS_DATA /
  WEEKLY_ACTIVITY. Recast zh/en/es to a neutral overview ("你的学习进展") whose lead labels
  the figures as sample data showing how the dashboard summarizes classroom progress —
  deliberately NOT claiming auto-update, since the data is not wired to storage.
- **Guide + explore copy audited clean**: guide `DASH`-style centralized copy (kicker/intro/
  quote/principles/close) and all explore strings are product voice; no design-meta lines.
- **Known capture artifact (not a defect)**: guide/dashboard/explore use an inner scroller
  (documentElement scrollHeight=900 while body is ~3000), so fullPage shots clip below the
  fold; scrolled-viewport shots (after-b6e/dash-chart--*) confirm the chart, day labels and
  total/goal footer render legibly.
- **Deferred to Batch 10**: 2 explore scenario-chip titles render dimmed (opacity-on-text) on
  charter-navy; dashboard/guide/explore each report 1 dimmed text element.
- Verified: `tmp/ui-before/after-b6c/` (explore both themes), `after-b6d/` (guide+dashboard),
  `after-b6e/` (dashboard + scrolled chart shots).

### 7 — auth + pricing + settings (done, verified after-b7-final)

- **Root cause found — inherited `-webkit-text-fill-color` beats `color`.** Both theme files
  lockdown `body { -webkit-text-fill-color: var(--color-text) !important }` (campus:327,
  navy:339) to win the cascade over legacy white-text walls. `-webkit-text-fill-color` is
  *inherited* and, when painting glyphs, **outranks `color`**. So every control that declares
  only `color` (button-styled anchors, DS buttons) inherited dark ink text-fill and rendered
  dark-on-fill regardless of its own `color`. This one mechanism caused the settings
  "生成课堂" dark label, the desktop nav "注册" dark-on-green, and pricing CTA defects.
- **Fix (single, at the source of components):** appended an *unlayered* interactive-control
  reset to `materials.css` — `button, [role=button], a[class*=btn|cta|button|action|submit|
  accountLink] { -webkit-text-fill-color: currentColor }`. A specified value on the element
  beats the inherited body value regardless of layer/`!important`, so each control's text-fill
  now follows its own `color`. Same technique chrome.css already used for `.plat-progress__step`.
  Also gave `.ds-btn`/`--primary`/`--danger` explicit `-webkit-text-fill-color` matching their
  `color`, and unlayered `a.ds-btn*{color:…}` overrides (0,1,1) so the layered component color
  beats the universal `a{color:inherit}` fallback (0,0,1) — keeps labels *and* currentColor
  icons correct.
- **A dead end, recorded:** excluding button anchors from the two bare `a{color:inherit}`
  resets (00-foundation, 90-redesign-global) also fixed ds-btn, but dropped button-classed
  anchors that have *no* component color rule (`.explore-btn` without `.ss-btn`) to UA link
  blue. Reverted both to the plain universal fallback; the text-fill reset + unlayered ds-btn
  overrides are the real fix and carry no UA-blue risk.
- **Pricing cards/CTAs repaired** (earlier this batch): real 1px `--c-line-strong` card borders
  (precise `[class*=planCard|methodCard|summaryCard|Panel|accountSigned]` selectors so inner
  blocks don't inherit surface+border), selected card `--c-primary` border + 3px color-mix ring,
  unselected CTA filled `--c-primary`/`--c-on-primary`, selected CTA surface/ink outline,
  accountLink a filled primary pill (no underline). 102's `planCard` retokenized; the 100
  LINKS rule and 70's underline rule restructured to `:not(:where(…))` after a specificity-
  inflation regression (5-`:not` chains turned (0,1,1) into (0,6,1) and greened nav/rail links).
- **Auth repaired** (earlier this batch): active tab `--c-primary` fill + `--c-on-primary`
  label (removed 104's black-text override and 101 retokenized), brand-photo copy gold title +
  white 0.92 subtitle over the scrim (styled-jsx selectors raised to `html[data-theme]
  .uds-auth-shell__brand-copy …`; navy wall gained brand-copy/hero exclusions).
- **Copy audit clean:** pricing (订阅 MyMAIC / plan names+features / steps / 请先登录 /
  前往登录 注册), settings (主题设置 + descriptions + 实时预览), auth (进入 MyMAIC 教学工作台 /
  carousel title+subtitle) are all product voice — no design-meta or process text.
- **New link-audit harness** `tmp/ui-before/audit-links.mjs`: walks all 14 routes × 2 themes,
  computes effective bg (ancestor walk) + painted text-fill, flags UA-blue and contrast < 3.
  Drove the root-cause find. Known heuristic gaps (refine in B10): flags the raw `color` even
  when text-fill paints correctly, and reads gradient fills as transparent (white-on-white
  false positive on `.ss-btn--primary`).
- **Deferred to Batch 10:** skip-link ink-on-dark-slate at rest (a11y/focus state); the
  mobile-drawer CTA `.plat-mobile-drawer__cta` ink-on-green (mobile-only, pre-existing);
  `.explore-btn` (no `.ss-btn`) `color: rgb(169,199,245)` navy link accent — masked by correct
  text-fill and no currentColor icons, but fragile; the body `-webkit-text-fill-color:…!important`
  walls themselves (drop with the rest of the theme walls); 102's `--pricing-*:#ffffff!important`
  + `__retired__` hacks.
- **Pre-existing non-CSS console errors (not regressions, noted):** classroom 401 (auth-gated
  demo-1), not-found 404s (missing resources on the 404 route), and an `AgentReviewPage`
  hydration mismatch (`cr-review-page__empty` on server vs full header on client — auth-state
  SSR divergence, Batch 4 surface; functional, not visual).
- Verified: `tmp/ui-before/after-b7-final/` (28/28, dimmed counts unchanged: classroom 8
  baseline, others 1). Probes: `settings-dsbtn-navy-b7j.txt`, `probe-navcta.mjs` (nav CTA
  selfColor/selfTF white both themes), `probe-explore.mjs`. Audits: `audit-links-b7k…b7n.txt`
  (90 → 60 flagged; the 60 are the deferred/pre-existing items above).

### 8 — mentor / tutor workbench (done, verified after-b8)

- **Design-meta copy rewritten to product voice** in `src/app/tutor/tutor-config.ts`, all
  three locales (zh-CN / en-US / es-ES): `landing.body`, `landing.workflowSteps[2]`,
  `session.contextSummary`, `support.continuityBody` (was "重新收敛后的页面 / After the
  refactor / Después del rediseño"), `support.visualIntro` (was "不再承担主要视觉叙事"),
  `capabilities['post-class-qna'].heroDetail` (was "像参考图那样 / from the reference /
  de la referencia"), `capabilities['deep-research'].heroDetail` (was "保留参考图的静态留白 /
  Keep the same quiet framing / Mantén el mismo marco sereno"), and the en/es `railItems`
  notes (sessions / quiz / visuals; es also workspace). Left alone as legitimate product
  voice: `platformSurfaces` benefit framing, line 259 "举例重构" (= example rewrites, a
  learning activity), es "referencias de clase" (= class references).
- **No inline design-meta copy in the .tsx surfaces**: grep of `TutorPageClient.tsx`,
  `TutorSessionView.tsx`, `tutor-support-panels.tsx` for the design-meta keyword set returns
  zero; all user-facing strings route through `tutor-config.ts`.
- **tutor.module.css re-themed onto `--c-*`** (115 color literals → 21 legitimate): the frozen
  Apple neutrals and the off-system `#0071e3` selection-blue leak mapped by declaration —
  `#f5f5f7`→`--c-surface-mute`, `#ffffff`→`--c-surface-solid` (`color:`→`--c-on-primary`),
  `#1d1d1f`→`--c-ink`, `#86868b`/`#6e6e73`→`--c-muted`, `#d2d2d7`/`#c7c7cc`→`--c-line-strong`,
  `#e8e8ed`→`--c-line`, `#ebebed`→`--c-page-alt`, `#0071e3`→`--c-primary` (+`rgba(0,113,227,…)`
  → `color-mix(in srgb, var(--c-primary) N%, transparent)`), `#0077ed`→`--c-primary-strong`.
  Remaining 21 are theme-independent by design: neutral elevation `box-shadow` rgba-black,
  mask alpha `#000`, already-tokenized `var(--tutor-*, fallback)` / `var(--color-danger,
  fallback)`, and warm decorative paper tints inside `color-mix`.
- Verified: `tmp/ui-before/after-b8/` (mentor both themes) — campus renders green accent /
  filled green nav CTA + 检测 with white labels, navy renders navy equivalents; the two themes
  are now visually distinct (12 vs 13 distinct painted colors, previously frozen-identical).
  `audit-links.mjs ROUTES=mentor` flags only the two known deferred items × 2 themes
  (skip-link ink-on-dark-slate; mobile-drawer CTA ink-on-fill) — no new regressions.
  Dimmed-text count 2/theme matches the recorded mentor baseline (Batch 10 a11y).

### 9 — shell states + global copy sweep (done, verified after-b9)

- **D2 debug dump removed** from `src/app/classroom/[id]/error.tsx`: the boundary rendered a
  raw `<pre>` with `message / digest / stack` to end users and told them "请把下面的错误信息
  截图发给我，我能据此进一步定位根因 / Screenshot the error details below so we can trace the
  root cause" — developer-process copy + internals in the product UI. The `<pre>` is deleted
  and all three locales recast to product voice (eyebrow 课堂状态 / Classroom status / Estado
  del aula; desc states what happened and the two recovery paths). The server-side telemetry
  (`console.error` + the `/api/classroom-error` POST) stays — legitimate logging, not UI copy.
- **A3 metadata description recast** in `src/app/layout.tsx`: "Prototype implementation of a
  multi-agent interactive classroom." (dev self-description) → product voice stating purpose,
  effect and audience: "MyMAIC 教学工作台：把真实教学目标变成可运行的多智能体互动课堂，课后继续
  答疑、诊断与复习辅导。"
- **F2 skip-link localized** in `src/app/layout.tsx`: server-rendered English "Skip to main
  content" sat under a statically declared `lang="zh-CN"`. Now "跳到主要内容" to match the
  declared document language (the app has no dynamic `<html lang>`; adding one is out of scope).
- **error.tsx / loading.tsx / not-found.tsx already compliant**: all three carry zh/en/es
  `*_COPY` dictionaries in product voice, and their `style={{ color: 'var(--ss-coral)' }}`
  kickers resolve on-system because legacy-aliases re-points `--ss-coral` → `var(--c-primary)`.
  Left as-is.
- **Global copy sweep dry**: repo-wide grep of live `src/**/*.{ts,tsx}` for the design-meta
  keyword set (参考图 / 重新收敛 / 不再承担 / 本次重构 / 全站重构 / 旧站 / 像门户 / 宣传页 /
  叙事： / the refactor / from the reference / reference image / Prototype implementation …)
  returns zero matches.
- Verified: `npx tsc --noEmit` clean; `tmp/ui-before/after-b9/` (notfound both themes) —
  green kicker + ink 404 + product-voice copy + filled green CTA with white label, theme-
  distinct (7 vs 8 painted colors).

### 10 — a11y phase, guards, consistency gate (done, verified after-b10 + authenticated classroom)

- **A11y: static opacity-on-text removed on light backgrounds** (the ship-blocker class:
  ink dimmed via `opacity` on a light surface reads ~2:1). Replaced with token color so the
  glyph keeps full alpha:
  - `95-platform-ui.css`: `.plat-path-card__step/__desc/__meta`, `.plat-classroom-topbar__scenes`,
    `.plat-classroom-loading__eyebrow/__desc` → `color: var(--c-muted)`; `.global-header__chevron`
    (opacity .62 → muted; its borders are `currentColor` so they follow).
  - `98-drexel-chrome.css`: `.drexel-breadcrumb__sep` (opacity .5 → `var(--c-muted)`).
  - `10-page-experiences.css`: `.pptx-process-list li` (opacity .6 → `var(--c-muted)`); the
    `.is-active` state re-pointed off Apple-blue rgba onto `color-mix(... --c-primary ...)`.
  - `auth.css`: `.auth-form__input::placeholder` stacked opacity removed → `var(--text-secondary)`.
  - Left as legitimate: `:disabled` controls, keyframe/transition-driven reveals (opacity 0
    hidden-until-hover/focus, incl. the skip-link and `.cr-lesson-visual-card__hover-hint`),
    and opacity-dimmed LIGHT text on DARK surfaces (passes contrast).
- **A11y: classroom scene-pill number** — `.cr-scene-pill__num` carried a stale `opacity: 0.4`
  from `95-platform-ui.css:1832` that washed the dark-brown-on-gold inactive number to ~2:1.
  `96-classroom-focus-redesign.css` already distinguishes active (blue badge) from inactive
  (gold badge) via `!important` bg/color, so the dim was redundant; added `opacity: 1 !important`
  to the 96 inactive-num rule. Probe dimmed 7 → 4, all remaining op=0 and hidden-until-reveal.
- **102-oscar-apple-gaps.css**: stripped every `:not([data-theme="__retired__"])` gate to plain
  `html[data-theme]` (the retired-theme escape hatch let rules leak), and re-pointed the pricing
  white-lock (`--pricing-bg/--pricing-panel/--pricing-panel-strong` + the 12-panel list) onto
  `var(--c-page)` / `var(--c-surface-solid)` with `background-image: none` (no `!important`).
- **115-apple-design-system.css footer-link narrowing** (root cause of the mobile-drawer CTA
  painting ink-on-green): the over-broad `footer a / [class*="footer"] a` ink rule outranked
  `.plat-nav__cta`'s on-primary label. Base + hover now carry
  `:not([class*="cta" i]):not([class*="btn" i])` so filled CTAs keep their on-primary paint.
- **Audit harness refined** (`tmp/ui-before/audit-links.mjs`): alpha-composites tint backgrounds
  over white before contrast math, parses gradient `background-image` when `background-color` is
  transparent, skips opacity-0 anchors, and tests UA-blue against the painted fill. Result:
  **TOTAL FLAGGED: 0** across 14 routes × 2 themes.
- **Hex-literal reduction** outside design-system files: legacy `1871` (from 4757), module CSS
  `142`, components `62`. Remaining legacy literals are the per-theme `!important` walls slated
  for the deferred teardown (below).
- **Proxy registration two-part fix**: (1) Next 16 requires the export named `proxy` (was
  `middleware`) — build failed with "Proxy is missing expected function export name"; (2) with a
  `src/app` layout the file must live at `src/proxy.ts` or it is type-checked but never registered
  (empty middleware-manifest was a red herring; runtime is ground truth). Moved via `git mv` and
  renamed the export. Prod-verified: `/courses` → 301 `/explore`; `/classroom/demo-1` → 307
  `/auth?redirect=%2Fclassroom%2Fdemo-1` unauthenticated, 200 with a session.
- **Dev now enforces the auth gate.** After the proxy move the dev server executes it, so
  `AUTH_REQUIRED_PATHS = ['/video-lab','/classroom']` redirect unauthenticated dev requests —
  the earlier "classroom dropped to 10 painted colors" was captures landing on `/auth`, not a
  regression. A second `next dev` in the same directory is refused, so instead the harnesses
  (`capture.mjs`, `audit-links.mjs`, `probe-dimmed.mjs`) gained `SESSION_COOKIE` support: a
  throwaway account is registered against the running dev server and its `mymaic_session` cookie
  injected per Playwright context. Classroom/agents then render through the real gate.
- **Authenticated classroom verified** (`tmp/ui-before/after-b10-classroom/`): campus-light 29 /
  charter-navy 26 distinct painted colors (matches the pre-gate baseline), theme-distinct green
  vs navy accents, filled footer CTA with on-primary label, PPT placeholder + role cards in
  product voice, no blue leak; `probe-dimmed` VISIBLE-LIGHT-FAIL 0 on classroom and agents.
- Verified: `npx tsc --noEmit` exit 0; audit TOTAL FLAGGED 0 with the session cookie (i.e. the
  authenticated classroom/agents are inside the gate, not outside it).
- **Deferred** (recorded, not regressions): full teardown of the per-theme `!important` walls
  incl. the body `-webkit-text-fill-color` lockdown (multi-session, per-surface); skip-link ink
  on the dark-slate band at rest; `.explore-btn` masked light-blue color; further audit-heuristic
  refinement.

---

# Re-sweep — 2026-10-09

Batches 0a–10 closed 2026-09-08. This pass re-ran Phase A from scratch against the current
tree. Traversal is **dry on dead code**: every `.tsx` / `.css` outside `hyperframes/` and
`remotion-composition/` has at least one consumer. The prior sweep's own deferred rows stand.

The payload is one thing: a **new surface family** landed after 2026-09-08 (`feat(learning-path)`
+ `feat: self-evolving teaching agents`) and was never audited. It is the Study-Mate integration —
a full page, a workspace, three subcomponents, two CSS modules.

## New inventory rows (Phase A, 2026-10-09)

| Surface | Type | Routes | Status | Batch |
|---|---|---|---|---|
| /dashboard (Phase 3 rewrite) | route | — | done (11) | 11 |
| dashboard.module.css | module | dashboard | done (11) | 11 |
| GuidedLearningPanel | panel | mentor (guided-learning) | done (11) | 11 |
| learning-path.module.css | module | mentor | done (11) | 11 |
| PracticeSession | panel | mentor | done (11) | 11 |
| EvidenceForm | panel | mentor | done (11) | 11 |
| Roadmap (SVG DAG) | subpanel | dashboard | done (11) | 11 |
| roadmap.module.css | module | dashboard | done (11) | 11 |
| NodeDetail | panel | dashboard | done (11) | 11 |
| tutor guided-learning workspace shell | panel | mentor | done (11) | 12 |
| tutor capability workspaces (×4, incl. the 3 new agents) | panel | mentor | not-audited | 12 |
| 4 unnamed tutor controls (sidebar target input, composer textarea) | a11y | mentor | not-audited | 12 |
| remaining ~300 substring collisions (guide / pricing / tutor / settings / auth) | cascade | 5 surfaces | baselined, not fixed | 12+ |
| theme `!important` wall teardown | tokens | all | deferred (multi-session) | — |
| skip-link ink on dark band at rest | a11y | all | deferred | 12 |
| `.explore-btn` masked light-blue color | tokens | explore | deferred | — |

## Batch results

### 11 — learning-path family + the substring-collision class (done, verified `final-b11/`)

Phase A had to be re-run honestly: with no Postgres reachable (port 5432 down, no
Docker on this host) both surfaces render **only their loading shell**, so a plain
capture audits a surface no user sees. Added `capture-lp.mjs` +
`capture-dashboard-tall.mjs`, which stub the four API routes with shape-correct
fixtures (`tmp/ui-before/fixtures/learning-path-*.json`, matching
`src/lib/learning-path/schema.ts`) so the populated panels actually render. Both
harnesses click the workspace by `data-testid`, not by label text, and size the
viewport to the content height so `fullPage` stops stitching past the fixed chrome.

**Colour and type (presentation-only):**
- 10 colour literals in `learning-path.module.css` → tokens. The six `lp-tone-*`
  classes were the substantive one: they invented 5 hues (incl. a purple
  `#4a3f9e`, which PRODUCT.md lists as an anti-reference) for what is a
  *progression*, not six alerts. Now: neutral for the two "not yet" rungs, the
  action hue climbing for the three progress rungs, `--c-warning` for
  `needs_review`, `--c-success` for `verified`. All resolve per theme.
- `dashboard.module.css` was already token-clean; its off-scale type
  (`font-weight: 750`/`650`, `13px`/`14px`/`12px`, `letter-spacing: -0.04em`)
  moved onto `--weight-*` / `--fs-*` / `--tracking-display`.
- Every `--c-line-focus` used as an action fill → `--c-primary`. The accent token
  was being used where the action token belongs, which also cost the ladder its
  theme response.

**Token fix at the source, not locally:** campus `--c-info` was `#2f6bff`, measuring
**4.50:1 on white and 4.16:1 on the page** — under the AA floor with zero headroom,
and about to be used as status text. Darkened to `#2b62e0` (5.35 / 4.95). Because
`legacy-aliases.css` re-points `--ss-blue`, `--mc-blue`, `--plat-blue` and
`--uds-info` at `--c-info`, that one edit also repaired two latent failures it had
nothing to do with: `--uds-info` on its own 8% tint **4.05 → 4.78**, and
`--plat-blue` on white **4.50 → 5.35**. charter-navy's `#14507a` (8.54) needed
nothing. The theme header's stale contrast contract was rewritten to match.

**Opacity-on-text removed** (the ship-blocker class from Batch 10, recurring in new
code): `.ledgerItemResolved` 0.6 and `.nodeLocked` 0.62 dimmed whole cards on a
light surface (~2:1). Both re-expressed with ink + ground. `.edgeSatisfied`'s 0.75
became a solid `--c-primary` stroke. `:disabled` keeps a static opacity — the one
legitimate case — normalised to the app-wide 0.5.

**Accessibility (WCAG 4.1.2 / 1.1.1), three real blockers in the new components:**
- the short-answer input had **no accessible name** (question text sat in a
  sibling `<p>`), and the prev/next pager was two bare `←`/`→` glyphs announcing
  "left arrow" with no destination — both labelled.
- the roadmap's mastery meter is `aria-hidden`, so its percentage existed only
  visually. Folded into the node's accessible name, keeping every visible string
  inside it so 2.5.3 still holds.

**The big one — substring selectors vs CSS Modules.** Three defects turned out to
be one cause. CSS Modules names classes `<file>_<name>__<hash>`, so legacy
`[class*="…"]` selectors written for one BEM element silently match every module
class in that file:
- `[class*="dashboard"]` (104) painted `--color-bg !important` onto all 27
  `dashboard_*` classes — **the activity chart was entirely invisible**, every bar
  the same colour as the page.
- `[class*="dash"] :is(.stat-card, [class*="stat"])` (112 + 115, duplicated) drew
  tile chrome around a stat card's **icon, value and label individually**.
- `[class*="alert"]` (115) matched Lucide's own `lucide-circle-alert`, giving a
  20px icon `padding: 16px 20px` and a border — it rendered **42x34** with an
  empty-looking circle.

All three narrowed to exact classes / BEM modifiers, plus `:not(svg *)` where a
substring had to stay (`[class*="card"]` also reaches `lucide-credit-card`, and
104's rule carries `!important`). A corpus scan put the real scale at **408 live
collisions / ~300 module-class** hits across five surfaces — the previous sweep
fixed these one at a time and left the pattern, which is why they recurred.

**Guard shipped, mutation-tested.** `src/lib/guards/substring-selector-collision.test.ts`
fails on any *new* collision and any icon-class capture, against a frozen baseline
(`substring-collision-baseline.json`, refreshable via
`scripts/refresh-substring-baseline.mts`) so the count can only shrink. The
baseline had to be right for the guard to be worth anything, and four bugs in my
own guard surfaced while building it: an over-aggressive hash-strip that collapsed
distinct classes, `input[type="search"]` being read as a class substring, selectors
inside `:is(...)` truncated at an inner comma, and `:not([class*=…])` exclusions
counted as targets. `tmp/ui-before/mutation-check-guard.mts` reintroduces both the
CircleAlert and stat-pill bugs and asserts the guard goes red, then green on
restore: **mutation-sensitive, 0 problems**.

**A second bug the probes missed, found by reading pixels instead of counts.**
The colour audit reported "12 distinct painted colors" and passed, because the
defect's failure mode was *fewer* colors than expected, not more. Querying the
computed style of each status badge directly showed `distinctColors: 1` — all six
rungs of the mastery ladder rendering in identical inherited ink.

Cause: `labels.ts` maps the enum to plain strings (`lp-tone-learning`) and both
consumers spliced that into `className`, but the rules live in a `*.module.css`,
so the build emits them hashed (`.learning-path_lp-tone-learning__FfR_6`). DOM
carried the raw name, CSS carried the hashed one, nothing matched. `:global()`
is not a fix — a rule with no local class fails the CSS Modules purity check, and
a tone has to apply to two modules' elements anyway.

Fixed by adding `src/components/learning-path/tones.ts`, which reads the class
names off the imported styles object, so the applied and emitted names are the
same string by construction. `labels.ts` stays pure. Verified in the live DOM:
six distinct colors, each the intended token (`#55635c` muted → `#2b62e0` info →
`#176b4d` primary → `#0e5138` → `#9a5b00` warning → `#1f7a3d` success).

This is the same **root cause** as the substring collisions, seen from the other
side: a string crossing a boundary that renames it. Both now have guards —
`substring-selector-collision.test.ts` and `status-tone-seam.test.ts`, each
mutation-tested (reintroduce the bug, guard goes red, restore, guard goes green).

**Guard placement note.** `test:unit` globs `src/lib/**` and `src/app/**` only,
so a test under `src/components/` would never run in CI. Widening the glob to
`src/components/**` instead pulls in the vendored `hyperframes` suite, which uses
a different toolchain and fails under `node --test` — so both guards live in
`src/lib/guards/` and `package.json` is untouched. Suite: 320 → 326.

**Verification** — `npx tsc --noEmit` clean · `eslint` clean · `next build`
compiled · `npm run test:unit` **320/320 pass** (4 of them the new guard) ·
`final-b11/` both themes: dashboard 12 painted colors, mentor 13, **0 unnamed
controls** on the dashboard, **0 horizontal overflow** at 320/768/1440, and the
only dimmed text is `:disabled` controls plus the skip-link's hidden-until-focus
state. Charts render in the action hue with peaks solid and zero-days as a
hairline; the roadmap DAG renders 6 nodes with the full tone ladder and re-tints
per theme; the sixth stat tile sits even with a correctly sized icon.

**Deployed** to `/data/mymaic` (shenmian) via scp + pm2 restart, 2026-10-09.
Surgical overlay of the 17 changed files rather than `deploy-run.sh`, which wipes
the directory and reinstalls `node_modules` — unnecessary for a CSS/a11y change.
Backup of every overwritten file at `/data/mymaic/.deploy-backups/b11-<ts>`.
Server-side `tsc` clean, build compiled, all 8 routes 200, and the three bug
selectors confirmed at **0 occurrences across all 17 built CSS bundles**.
The server runs Node v22, which cannot strip TS types, so its 12 `.ts` test files
fail to load — pre-existing and unrelated (it fails identically on files this
deploy never touched).



Baseline measurements for the new family, before any change:

- Color literals outside the token files: **10** (all in `learning-path.module.css`):
  `#8a6d1f`, `#1f6f8a`, `#a8482f` ×3, `#4a3f9e`, `#ffffff`, `rgba(23,107,77,.1)`, `rgba(168,72,47,.1)`.
  `dashboard.module.css` and `roadmap.module.css` are **already 100% token-clean** — the debt is
  confined to one file.
- Bare `opacity` on text: `.ledgerItemResolved` 0.6, `.nodeLocked` 0.62, `.primaryAction:hover`
  0.88, `.primaryAction:disabled` 0.45, `.quietAction:disabled` 0.4, `.edgeSatisfied` 0.75.
- Off-system weight/size literals in `dashboard.module.css`: `font-weight: 750`, `650`,
  `13px`, `14px`, `12px`, `letter-spacing: -0.04em` — the token scale has `--weight-semibold`
  and `--fs-caption` for all of these.
- Contrast of the six `lp-tone-*` literals on white: `#8a6d1f` 4.90, `#1f6f8a` 5.68,
  `#a8482f` 5.78, `#4a3f9e` 8.41 — all clear AA, so the tones are a **hue-discipline** problem
  (5 hues where the brief allows one accent + semantics), not a legibility one.
- `#2f6bff` (campus `--c-info`) measures **4.50 on white** — exactly at the AA line, and it is
  the one token in the set with no headroom. Recorded before any use of it as text.
