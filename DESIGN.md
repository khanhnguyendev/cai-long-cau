---
name: CLC · Cái Lồng Câu
description: Spaces. A sharp neutral shell, a floating white window, and each app owning a living colour space that you are carried into.
colors:
  page: "#eceef3"
  bg: "#fbfbfd"
  surface: "#ffffff"
  surface-2: "#f0f1f5"
  surface-3: "#e3e5ec"
  plate: "#ffffff"
  line: "rgb(15 17 21 / 0.08)"
  line-strong: "rgb(15 17 21 / 0.16)"
  fg: "#0f1115"
  muted: "#5f6474"
  primary: "#0f1115"
  primary-hover: "#2a2d35"
  on-primary: "#ffffff"
  danger: "#d92d3a"
  danger-fg: "#c21f2c"
  warn: "#a15c00"
  ok: "#1a7f45"
  ww-1: "#3b2a8f"
  ww-2: "#1d1546"
  ww-light: "#7b61ff"
  bt-1: "#d7f0c4"
  bt-2: "#a6d98a"
  bt-ink: "#16330a"
  night-page: "#08060f"
  night-bg: "#0c0a18"
  night-surface: "#15122a"
  night-surface-2: "#1d1938"
  night-surface-3: "#2a2550"
  night-plate: "#342e66"
  night-fg: "#efecff"
  night-muted: "#a7a2c9"
  night-primary: "#6c55f0"
  night-primary-hover: "#5d46e0"
  night-accent: "#9c8cff"
  night-danger: "#e5484d"
  night-danger-fg: "#ff8b92"
  night-warn: "#ffc24b"
  night-ok: "#5fd39a"
  night-ok-strong: "#1f8a55"
  night-wolf: "#ff8b92"
  night-village: "#6fe0aa"
  night-solo: "#c6b8ff"
  night-moon: "#b9acff"
typography:
  display-tv:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11rem"
    fontWeight: 800
    lineHeight: 0.85
    letterSpacing: "-0.035em"
  display-app:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3.25rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.035em"
  display-space:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 800
    lineHeight: 1.04
    letterSpacing: "-0.035em"
  display-page:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.035em"
  display-mark:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 800
    lineHeight: 1.04
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 650
    lineHeight: 1.4
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 650
    lineHeight: 1.4
    letterSpacing: "-0.015em"
  title-row:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 650
    lineHeight: 1.375
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "\"ss01\", \"cv11\""
  body-sm:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  meta:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.375
  label:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.33
  micro:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.25
  micro-tile:
    fontFamily: "Mona Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "10px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.025em"
rounded:
  chip: "6px"
  plate: "8px"
  control: "12px"
  tile: "16px"
  space: "20px"
  window: "26px"
  space-tv: "28px"
  pill: "9999px"
spacing:
  window-inset: "10px"
  row: "10px"
  space-gap: "10px"
  card: "16px"
  space-pad: "20px"
  page-x: "24px"
  section: "32px"
  section-event: "40px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-primary-night:
    backgroundColor: "{colors.night-primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.control}"
    height: "48px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.fg}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "48px"
  button-secondary-hover:
    backgroundColor: "{colors.surface-2}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.control}"
    height: "48px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.fg}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "48px"
  segmented:
    backgroundColor: "{colors.surface-2}"
    rounded: "{rounded.control}"
    padding: "4px"
    height: "52px"
  segmented-plate:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.fg}"
    rounded: "{rounded.plate}"
    height: "44px"
  filter-chip:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.fg}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "44px"
  filter-chip-active:
    backgroundColor: "{colors.fg}"
    textColor: "{colors.bg}"
  back-pill:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.fg}"
    rounded: "{rounded.pill}"
    padding: "4px 16px 4px 8px"
    height: "44px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.tile}"
    padding: "{spacing.card}"
  window:
    backgroundColor: "{colors.bg}"
    rounded: "{rounded.window}"
    width: "768px"
  space-werewolf:
    backgroundColor: "{colors.ww-1}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.space}"
    padding: "{spacing.space-pad}"
    height: "192px"
  space-badminton:
    backgroundColor: "{colors.bt-1}"
    textColor: "{colors.bt-ink}"
    rounded: "{rounded.space}"
    padding: "12px 20px"
    height: "72px"
  space-pill:
    textColor: "{colors.on-primary}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  date-leaf:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.fg}"
    rounded: "{rounded.control}"
    width: "48px"
    height: "52px"
  date-leaf-lg:
    backgroundColor: "{colors.surface-2}"
    rounded: "{rounded.tile}"
    size: "72px"
  avatar:
    rounded: "{rounded.pill}"
    size: "40px"
---

# Design System: CLC · Cái Lồng Câu

## Overview

**Creative North Star: "Spaces"**

The hub is a sharp, neutral shell: a cool grey page holding one floating white window, set in ink and hairlines, with nothing coloured except what belongs to an app. Each app owns a living colour space: Ma Sói a deep violet field lit by a blurred violet light, Giải cầu lông a grass-green field. Opening an app carries you into its space; the hub's violet card morphs into the Ma Sói header and the whole app then lives inside the violet night.

Density is calm and phone-first: one column, generous row padding, a single heavy display face used tightly and a quieter title weight. Depth is a hairline plus a soft long shadow; glass appears only on a space's own pill. The craft bar is Linear / Apple / Arc; the world is its own. It replaced the earlier "Quán Vỉa Hè" signboard-and-plastic-stools costume, which read as old and cheap, and it equally refuses the one-accent grey dashboard.

The group is in one room with phones in hand and a TV on the wall, so the same system has to scale from a 390px phone to an 11rem number read across a living room, and it must never leak secret game information through layout or colour.

**Key Characteristics:**
- Neutral ink-on-white hub shell; colour lives only inside app spaces.
- One floating window per hub page (26px corners, hairline + long soft shadow).
- App spaces: gradient colour fields with their own light, morphing into the app via view transitions.
- Ma Sói re-points every semantic token to a violet night (`.theme-night`).
- Mona Sans throughout: 800 display with tight tracking, 650 titles, sentence case.
- People as soft hue discs tinted by seat or name, never by role.
- Things arrive slow on an expo-out curve and leave faster than they came.

## Colors

A cool, near-colourless shell with two owned colour fields and a violet night that only Ma Sói enters.

### Primary
- **Ink** (`primary` / `fg`): the hub's only "accent". Primary buttons, the selected filter chip (inverted ink), top-3 rank numerals, attendance bars, focus rings, caret and selection tint. In the shell, primary is ink, not a hue.
- **Night Violet** (`night-primary`): primary inside `.theme-night` only (Ma Sói home, GM, player, TV). Buttons, selected seats, focus. Hover deepens to `night-primary-hover`; links, focus outlines and soft accents use the lighter `night-accent`.

### Secondary
- **Ma Sói Field** (`ww-1` → `ww-2`, light `ww-light`): the werewolf space, a 140° gradient from deep violet to violet-black with a 260px `ww-light` disc blurred 56px at 55% opacity in the top-right corner. White text, 75%-white secondary text. Fixed in every theme.

### Tertiary
- **Grass Field** (`bt-1` → `bt-2`, ink `bt-ink`): the badminton space, a 140° light-green gradient with dark green text. Tournament kind labels in the timeline use `bt-ink`. Fixed in every theme.

### Neutral
- **Cool Grey Page** (`page`): the ground behind the window; also the browser theme colour.
- **Window White** (`bg`): the window's fill and the sticky year scrim (at 90%).
- **Surface** (`surface`, `plate`): cards, inputs, secondary buttons, the segmented control's sliding plate.
- **Wash** (`surface-2`): hover fills, date tiles, chips, back pill, segmented track, empty-state panels (at 60%).
- **Deep Wash** (`surface-3`): pressed/hover on chips, bar tracks, empty avatar discs.
- **Hairline** (`line`, `line-strong`): 8% and 16% ink; card borders, dividers, input and secondary-button strokes.
- **Muted Ink** (`muted`): meta lines, counts, captions, inactive tab labels.
- **Status** (`danger`, `danger-fg`, `warn`, `ok`): toasts, alerts, field errors, countdown warning. Each has a brighter night counterpart.
- **Night Neutrals** (`night-page` … `night-muted`): the violet-black ground, three surface steps and a lifted `night-plate`; the night body also carries a 900×520 `ww-light` radial glow at 22% from the top-right.
- **Team colours** (`night-wolf`, `night-village`, `night-solo`, `night-moon`): Ma Sói team and captain semantics, used only where a role is legitimately revealed (role card, GM views, end-of-game). The light-theme counterparts (`#c21f2c`, `#1a7f45`, `#6a4bd6`) exist in `@theme` for completeness but are not used in the hub.

### Named Rules
**The Neutral Shell Rule.** In the light hub, `primary` is ink (#0f1115). No brand hue is introduced into the shell; a hub control that wants emphasis uses ink, inverted ink, or weight.

**The Owned Colour Rule.** Violet belongs to Ma Sói (its space and its night theme); green belongs to badminton. Neither colour appears anywhere else, and a new app gets its own space colour rather than borrowing one.

**The Re-point Rule.** Components use only the semantic token names. `.theme-night` re-points them; components never hardcode a night value or branch on theme.

**The No Secret Colour Rule.** Colour and layout never reveal hidden game state. Team colours appear only on surfaces where that role is already known to the viewer.

## Typography

**Display Font:** Mona Sans (variable, `wdth` axis loaded, Vietnamese + Latin subsets; fallback ui-sans-serif, system-ui)
**Body Font:** Mona Sans
**Label/Mono Font:** none; numerals use `tabular-nums` where they count or align.

**Character:** One family doing everything. Heavy 800 display with -0.035em tracking gives the premium, compressed presence; 650 titles at -0.015em stay firm but quiet. Body carries stylistic sets `ss01` and `cv11`.

### Hierarchy
- **Display TV** (800, 11rem, 0.85): TV screen only: "Đêm N" and the room code (the code adds 0.08em tracking). The countdown on TV scales as min(22vw, 12rem).
- **Display App** (800, 3.25rem, 1): the Ma Sói header title inside its space.
- **Display Space** (800, 2.5rem, 1.04; 3rem from sm): the live app's title on its hub space.
- **Display Page** (800, 2.25rem, 1.02; 3rem from sm): event page title, balanced.
- **Display Mark** (800, 1.25rem): the CLC wordmark and timeline year numerals.
- **Headline** (650, 1.25rem): event-page section headings, with a muted count pill.
- **Title** (650, 1.125rem): hub section headings ("Hành trình của nhóm", "Lịch sử tham dự"), modal titles.
- **Title Row** (650, 1.0625rem, 1.375): card titles and timeline row titles. 1.0625rem is also the recap reading size (max 65ch).
- **Body** (400, 1rem, 1.5): default text, inputs, buttons (600).
- **Body Small** (0.875rem): summaries (max 60ch), taglines (max 34ch), chips, segmented labels (600).
- **Meta** (13px): timeline meta lines, people/photo counts, the footer line, badminton tagline.
- **Label** (600, 0.75rem): hints, "Sắp có", attendee notes, large date-tile month.
- **Micro** (600, 11px): status chips (offline, lost vote) and empty-seat labels.
- **Micro Tile** (600, 10px, uppercase, 0.025em): the small date tile's weekday · month line and xs avatar initials. This is data inside a tile, not a heading label.

### Named Rules
**The No Eyebrow Rule.** No small uppercase or tracked label sits above a title. Headings stand on their own; context lives in a meta line below the title or in a count pill beside it.

**The Sentence Case Rule.** Display and titles are sentence case. Uppercase is reserved for room codes and the date tile's micro line.

## Layout

One centred column. Every hub page sits in a floating window: max width 768px, inset 10px from the viewport on phones (respecting the top safe area) and 24px with a 24px top gap from `sm`, filling at least the viewport height minus the inset. Inside, content is padded 12px on phones and 24px from `sm` (event pages 16px / 32px).

The hub stacks: header (wordmark left, 208px segmented tabs right, min 64px tall), the app spaces 10px apart, then the timeline, then a hairline-topped footer pinned to the bottom with the Quản trị link. Sections are 32px apart on the hub and 40px on the event page. Timeline rows are full-bleed hover targets (10px padding, 12px from `sm`) with date tile left, text centre, 72px thumbnail right (128×96 from `sm`); years group under a sticky blurred scrim. Ma Sói pages drop the window and use a max-width 512px column with safe-area padding. The TV is a full-bleed stage.

Touch targets are at least 44px everywhere: buttons 44/48/56/64px tall, chips, tabs, back pills and list links 44px, attendance rows 64px, seat buttons 56px.

## Elevation & Depth

A hybrid of hairlines and soft long shadows. Surfaces are separated by tone first (page → window → wash), then by a hairline, and only lifted elements get shadow. Colour spaces carry their own depth through gradient and a blurred light disc, not shadow. In the night theme, raised surfaces get a 6%-white inset top edge and a darker drop.

### Shadow Vocabulary
- **Window** (`box-shadow: 0 0 0 1px rgb(15 17 21 / 0.06), 0 24px 48px -24px rgb(15 17 21 / 0.22)`): the floating hub window only.
- **Raised** (`box-shadow: 0 1px 2px rgb(15 17 21 / 0.08), 0 8px 20px -12px rgb(15 17 21 / 0.25)`): cards, empty-state icon tiles. Night: `0 1px 0 rgb(255 255 255 / 0.06) inset, 0 12px 28px -14px rgb(0 0 0 / 0.7)`.
- **Primary Button** (`box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.18), 0 6px 16px -8px rgb(15 17 21 / 0.35)`): the filled button's lit top edge and short drop.
- **Plate** (`box-shadow: 0 1px 2px rgb(0 0 0 / 0.12), 0 2px 8px -4px rgb(0 0 0 / 0.2)`): the segmented control's sliding plate.
- **Dialog** (`box-shadow: 0 24px 60px -20px rgb(0 0 0 / 0.6)`, backdrop black 65%): modals.
- **Toast** (`box-shadow: 0 6px 20px -6px rgb(0 0 0 / 0.45)`): toasts.

### Named Rules
**The Glass Belongs To Spaces Rule.** The frosted pill (16% white, 28% white border, 8px blur) appears only on a colour space. The one other blur in the system is the sticky year scrim over the timeline.

## Shapes

Soft, nested radii that step down from container to control: window 26px, colour spaces and cover photos 20px (the TV's big space 28px), cards, tiles, modals and row hovers 16px, buttons, inputs, alerts, small date tiles and seat buttons 12px, the segmented plate 8px, inline chips and bar tracks 6px. Pills (filter chips, back links, space pills, count badges, toggles, avatars) are fully round. Borders are 1px hairlines; there are no heavy outlines. Avatars are discs; thumbnails clip to their tile radius.

## Components

### Buttons
Firm and quiet; weight and ink do the work.
- **Shape:** gently rounded (12px).
- **Primary:** ink fill with white text in the hub, night violet in Ma Sói; 600 weight; sizes 44 / 48 / 56 / 64px tall with 12–24px side padding; a lit inset top edge and short drop shadow.
- **Hover / Focus / Active:** hover deepens to `primary-hover` (danger and success brighten 10%); active scales to 0.98; focus is a 2px outline in primary at 2px offset (accent in the night). Disabled drops to 45% opacity.
- **Secondary:** white surface, 16% hairline, tiny drop; hover to wash. **Ghost:** transparent, hover to wash. **Danger / Success:** red / deep-green fills with white text.

### Chips
- **Filter chips:** 44px pills on wash, 600 weight; the selected chip inverts to ink with window-white text.
- **Count pill:** muted tabular number on wash beside a section heading.
- **Status chips:** 6–8px radius, 11px semibold, tinted 15% of their status colour.

### Cards / Containers
- **Corner Style:** 16px.
- **Background:** surface with a hairline border.
- **Shadow Strategy:** Raised (see Elevation).
- **Internal Padding:** 16px; title row in Title Row type with an optional action on the right.
- **Empty states:** wash at 60%, centred muted text, a raised 48px icon tile when there is an icon.

### Inputs / Fields
- **Style:** 48px tall, white surface, 16% hairline, 12px radius, 16px side padding; label above in 600 small text, hint below in muted 12px.
- **Focus:** border turns primary with a 4px primary ring at 15%.
- **Error:** danger-fg message with an icon, announced as an alert. The room-code input is the exception that goes large (3xl, 0.3em tracking, uppercase).

### Navigation
- **Hub tabs:** a segmented control (wash track, 4px inset, hairline ring) whose white plate slides between "Trang chủ" and "Thành viên" on a 220ms expo-out. Both tabs always render; the Thành viên tab shows an empty state when there is no attendance yet. Content swaps with a short rise.
- **Back pill:** a 44px wash pill with a chevron and "CLC", top-left of inner pages.
- **Footer:** hairline-topped, muted, with a pill-shaped Quản trị link.

### App Space (signature)
A colour field per app, 20px corners. The live app's space is tall (192px, 224px from `sm`): icon top-left at 75% white, Display Space title, 34ch tagline, and a 40px frosted "Mở phòng →" pill whose arrow nudges on hover; the light disc drifts on hover over 900ms. A coming-soon app gets a slim 72px space with its title, a two-line tagline and a "Sắp có" pill at 55% white. The live space is a view-transition morph source named `space-<appId>`; the app's header carries the same name.

### Date Tile and Timeline Row (signature)
A wash tile (48×52px, 12px radius; 72px and 16px radius on the event page) with the day numeral in display weight over a 10px uppercase weekday · month line. Each timeline row is a full-width link: tile, Title Row heading, a 13px meta line (kind, location), optional summary, then an overlapping avatar stack with counts; a cover thumbnail on the right scales to 1.05 on hover. Tile and cover morph into the event page as `leaf-<slug>` and `cover-<slug>`.

### Avatar
A soft disc with initials (24 / 32 / 40 / 56 / 80px). Its hue comes from `hueFor`: seat id when there is one, otherwise a hash of the name; light theme uses L 0.92 C 0.05 fill and L 0.38 C 0.11 text, the night inverts. Empty or dead seats use deep wash and muted text. Avatars are decorative: the name is always shown beside them.

### Motion
Arrivals use `cubic-bezier(0.16, 1, 0.3, 1)` (fast 150ms, base 240ms, slow 420ms); exits use `cubic-bezier(0.4, 0, 1, 1)` at the fast duration. Lists settle in with a 40ms stagger capped at 160ms; tabs rise 8px; dialogs lift from 10px / 0.98 and drop away faster; toasts drop from the top; seats rise and their avatar is "set down" (520ms); vote bars grow from the left over 700ms; the TV fades to night over 900ms. Route morphs run 460ms with a slight mid-flight blur; incoming page content rises after 80ms. Under reduced motion, travel, scale and blur are removed, morphs are instant, and fades and colour changes remain so state still reads.

## Do's and Don'ts

### Do:
- **Do** keep the hub shell neutral: `primary` is ink (#0f1115) outside Ma Sói.
- **Do** put Ma Sói screens inside `.theme-night` and let the semantic tokens re-point; night primary is #6c55f0.
- **Do** give every new app its own space colour, gradient and on-space text colour, fixed across themes.
- **Do** keep every touch target at least 44px tall.
- **Do** derive avatar hue from seat id or name with `hueFor`, and always show the name beside the disc.
- **Do** always render both hub tabs, Trang chủ and Thành viên, with an empty state rather than a hidden tab.
- **Do** name shared-element morphs `space-<appId>`, `leaf-<slug>` and `cover-<slug>`, and keep the reduced-motion fallbacks.
- **Do** use `tabular-nums` for counts, years, dates, codes and timers.

### Don't:
- **Don't** use violet anywhere except the Ma Sói space and its night theme, or green except badminton.
- **Don't** let avatar hue, seat order, layout or any colour encode a role or team.
- **Don't** put an eyebrow (small uppercase or tracked label) above a title.
- **Don't** use frosted glass outside a colour space.
- **Don't** hardcode hex values in components; use the semantic tokens so the night theme can re-point them.
- **Don't** bring back the signboard, condensed caps or plastic-stool costume of the discarded "Quán Vỉa Hè" world.
