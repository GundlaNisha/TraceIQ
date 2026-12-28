---
name: TraceIQ
description: A lit arrivals board where every layer of merge evidence is a linked row.
colors:
  midnight: "#040c22"
  midnight-deep: "#03081a"
  board-navy: "#071530"
  hall-blue: "#0b2149"
  electric-blue: "#2f6bff"
  signal-cyan: "#57c8ff"
  lamp-cyan: "#2ee3d4"
  clear-emerald: "#2be39b"
  ink: "#081226"
  ink-soft: "#24395c"
  slate: "#56688a"
  daylight: "#f4f8fe"
  daylight-deep: "#eaf1fc"
  seam: "#d6e2f3"
  white: "#ffffff"
typography:
  display:
    fontFamily: '"Bricolage Grotesque", sans-serif'
    fontSize: "clamp(2.7rem, 5.3vw, 4.65rem)"
    fontWeight: 620
    lineHeight: 0.98
    letterSpacing: "-0.035em"
  headline:
    fontFamily: '"Bricolage Grotesque", sans-serif'
    fontSize: "clamp(1.95rem, 3.6vw, 3.1rem)"
    fontWeight: 620
    lineHeight: 1.02
    letterSpacing: "-0.032em"
  title:
    fontFamily: '"Bricolage Grotesque", sans-serif'
    fontSize: "1.62rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.028em"
  body:
    fontFamily: 'Manrope, sans-serif'
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.7
  lede:
    fontFamily: 'Manrope, sans-serif'
    fontSize: "1.05rem"
    fontWeight: 400
    lineHeight: 1.72
  label:
    fontFamily: '"JetBrains Mono", monospace'
    fontSize: "0.6rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0.16em"
rounded:
  board: "16px"
  panel: "16px"
  control: "10px"
  icon: "9px"
  chip: "6px"
spacing:
  "2xs": "6px"
  xs: "10px"
  sm: "16px"
  md: "24px"
  lg: "40px"
  xl: "56px"
  section: "96px"
components:
  button-primary:
    backgroundColor: "{colors.electric-blue}"
    textColor: "{colors.white}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 24px"
    height: "54px"
  button-ghost:
    backgroundColor: "{colors.board-navy}"
    textColor: "{colors.daylight}"
    rounded: "{rounded.control}"
    padding: "0 22px"
    height: "54px"
  board-row:
    backgroundColor: "{colors.board-navy}"
    textColor: "{colors.daylight}"
    rounded: "{rounded.chip}"
    padding: "17px 24px"
  evidence-panel:
    backgroundColor: "{colors.board-navy}"
    textColor: "{colors.daylight}"
    rounded: "{rounded.panel}"
    padding: "20px"
  status-chip:
    backgroundColor: "{colors.hall-blue}"
    textColor: "{colors.signal-cyan}"
    rounded: "{rounded.chip}"
    padding: "5px 9px"
---

# Design System: TraceIQ

## Overview

**Creative North Star: "The Lit Departure Board"**

TraceIQ's landing page is a night terminal hall: one change, read down a board of linked rows. The change is the anchor row; code impact, requirement intent, and review evidence are rows beneath it, each lit in its own colour and connected by a rail that keeps position visible. The board is not a screenshot of a product — it is the page's own structure, and the sections below it open one row at a time.

The world is built from light rather than ornament. Deep navy grounds, cool white type, and the logo's own spectrum — electric blue, signal cyan, clear emerald — carried as cell light, tick marks, and seams. Between night sections the hall turns to daylight: blue-tinted paper, white planes, and the same hairline seams. Nothing is a monochrome mockup and nothing is a rainbow: each evidence layer owns exactly one hue.

The hero is staged in depth without haze: a crisp dot field lags, the copy drifts a few pixels, and the board is the front plane. Every surface is a flat fill; depth comes from scale, hairlines, and short navy shadows.

**Key Characteristics:**
- A rail of numbered, stacked rows is the page's primary structure, in the hero and in the workflow.
- Colour is light: blue for the change, cyan for intent, emerald for a cleared review.
- Condensed display grotesque over a quiet humanist body, with mono reserved for data, labels, and code.
- Night sections and daylight sections are the same hall at different hours.
- Scroll flips rows into focus and pins the source change while its context opens.
- Hero depth is staged: the dot field lags, the copy drifts a few pixels, and the board is the front plane — it starts set back at 92% and grows to 104% as the hero leaves, while lagging the page slightly. Nothing overlaps the copy at any scroll offset.
- Surfaces are flat fills. No gradients anywhere on the page — no glows, no washes, no faded hairlines, no gradient text. Depth comes from scale, hairline borders, and named shadows only.
- The MCP section is the one place where terminal output is native: a governed-call panel and a client config block, both mono, both flat.

## Colors

The palette is a night-lit instrument: a deep navy field, cool white type, and four signal hues taken from the logo that never mix within one layer.

### Primary
- **Electric Blue** (`{colors.electric-blue}`): The change itself — primary actions, the change row, the focused step, the code-impact rail.
- **Signal Cyan** (`{colors.signal-cyan}`): Product intent — requirement rows, the second evidence layer, the accent word in the hero headline.
- **Lamp Cyan** (`{colors.lamp-cyan}`): Travelling light — the pulse on the board rail, connections between caller nodes, active requirement versions.
- **Clear Emerald** (`{colors.clear-emerald}`): A cleared review — review rows, confirmation marks, available CI context, approval actions.

### Neutral
- **Midnight** (`{colors.midnight}`): The base night canvas behind every dark section.
- **Midnight Deep** (`{colors.midnight-deep}`): Page edges, hero, footer, and the closing band.
- **Board Navy** (`{colors.board-navy}`): Panel, board, and row surfaces on the dark ground.
- **Hall Blue** (`{colors.hall-blue}`): Occasional tint on raised interior surfaces; never as a section wash.
- **Daylight** (`{colors.daylight}`): The daylight-section canvas.
- **Daylight Deep** (`{colors.daylight-deep}`): The comparison section, one step cooler than the rest of daylight.
- **Seam** (`{colors.seam}`): Hairline dividers, table borders, and row seams on daylight surfaces.
- **Ink** (`{colors.ink}`): Headings on daylight surfaces.
- **Ink Soft** (`{colors.ink-soft}`): Table cells and secondary headings on daylight surfaces.
- **Slate** (`{colors.slate}`): Body copy on daylight surfaces; verified at or above 4.5:1 on Daylight.
- **White** (`{colors.white}`): Panel faces on daylight and primary-action text.

### Named Rules
**The Lit-Cell Rule.** Colour is light, and light belongs to a cell. Every hue is attached to a row, tick, chip, or seam; no hue floats on the page as decoration.

**The One-Hue-Per-Layer Rule.** A layer of evidence owns exactly one hue. If two rows need different meanings, they get different layers — never two hues inside one row.

## Typography

**Display Font:** Bricolage Grotesque (with sans-serif fallback)
**Body Font:** Manrope (with system sans-serif fallback)
**Label/Mono Font:** JetBrains Mono

**Character:** Bricolage gives headings a slightly compressed, human-cut voice that reads like board lettering rather than a startup template. Manrope keeps long explanations plain and calm. JetBrains Mono is held back for data that really is data: row labels, counts, file names, versions, and code.

### Hierarchy
- **Display** (620, `clamp(2.7rem, 5.3vw, 4.65rem)`, `0.98`): The hero statement only, with one phrase in Signal Cyan.
- **Headline** (620, `clamp(1.95rem, 3.6vw, 3.1rem)`, `1.02`): Section statements on both night and daylight grounds.
- **Title** (600, `1.62rem`, `1.1`): Panel titles, source-change titles, and step headings at their large end.
- **Body** (400, `1rem`, `1.7`): Explanations, capped near 66ch in the hero and 48–58ch in feature copy.
- **Label** (500, `0.6rem`, `0.16em`, uppercase): Row labels, chips, board metadata, and status flags.

### Named Rules
**The Data-Only Mono Rule.** Mono is for values that would be monospaced in the product: ids, file names, versions, counts, and code. It never dresses up ordinary prose as technical.

## Layout

The page runs on a 1180px centered shell. The hero is full-bleed with 150px of top padding, a 1000px copy block, and a board that spans the shell beneath it. Daylight and night sections use 96px vertical padding at desktop and 68px on phones, with seams between them.

The workflow is a two-column composition: a 370px sticky source panel and a 76px gap to a rail of steps that reveal in scroll order. Feature evidence alternates sides in a 1fr/1fr grid with a 60px gutter. The MCP section uses a 1.02/0.98 split: explanation, transports, and a governed tool catalog on the left; a governed-call panel and a client setup block on the right. Comparison, FAQ, and integrations use asymmetric splits (1.02/0.98, 0.85/1.15, 1/1) rather than equal cards.

Breakpoints at 1080px, 960px, 720px, and 460px. At 960px the sticky panel releases, the step rail narrows, evidence rows stack, and the footer folds to two columns; at 720px the board becomes a two-line row per layer and the comparison table keeps a sticky capability column while the other three columns scroll.

## Elevation & Depth

Depth is planar, not hazy: flat navy surfaces, hairline borders, and a single short navy shadow per raised surface. The hero board separates from the ground by scale and by a 2px electric-blue rule on its top-left corner; the dot field behind it is a crisp SVG pattern, not a blur. Daylight surfaces are flat fills; only the comparison table and the dark evidence panels lift, and they lift with a navy shadow rather than a gray one.

### Shadow Vocabulary
- **Board lift** (`0 40px 90px -52px rgba(2, 8, 24, 0.95)`): The hero board.
- **Panel lift** (`0 26px 60px -42px rgba(8, 26, 64, 0.85)`): Evidence panels sitting on daylight surfaces.
- **Source lift** (`0 40px 90px -50px rgba(0, 0, 0, 0.95)`): The sticky source change panel and integration panel.
- **Action lift** (`0 18px 36px -26px rgba(2, 8, 24, 0.9)`): Under primary actions only.
- **Table lift** (`0 24px 60px -48px rgba(10, 32, 74, 0.45)`): The comparison surface.

### Named Rules
**The Flat-Surface Rule.** A surface is one fill, one hairline, one short shadow. Nothing is simulated with a gradient, a blur, or a coloured halo — if a plane needs to separate, it separates by scale, border, or shadow.

## Shapes

Boards, panels, and the source card are 16px rounded; buttons and nav controls are 10px; chips are 6px; icon tiles are 9px. Rows are square-ended strips inside the board, divided by seams, never nested cards. Pills appear only on the status flag in the board header. Borders are hairlines: `rgba(96,150,255,0.24)` on navy, `{colors.seam}` on daylight.

**The Seam Rule.** Structure stays visible. Rows are strips with a shared rail and a dividing line, and no group of evidence is boxed inside another box.

## Components

### Buttons
- **Shape:** 10px radius, 54px tall on the page, 38px in navigation.
- **Primary:** Flat Electric Blue (`#2563ff`), white text, 0 24px padding, and the action lift.
- **Hover / Focus:** Lifts 2px on hover, brightens the fill to `#3573ff`, and keeps a visible 2px `#7fb3ff` focus outline with 3px offset.
- **Ghost:** Board-navy at 4.5% white, hairline `rgba(150,190,255,0.28)` border, daylight text.

### Chips
- **Style:** 6px radius, 5px 9px padding, mono uppercase, tone-soft background with a tone-edge border; text uses the layer's hue.
- **State:** On the board, the chip is a status flag (`OPEN`, `2 HOPS`, `v3`, `READY`); it never acts as a filter.

### Cards / Containers
- **Corner Style:** 16px.
- **Background:** Flat board navy; no wash, no overlay.
- **Shadow Strategy:** See Elevation; the board, source panel, and evidence panels each use their role's lift.
- **Border:** One hairline in `rgba(96,150,255,0.24)`.
- **Internal Padding:** 20–22px, with a mono header and a footer seam.

### Navigation
- **Style:** A floating pill, `min(1120px, 100%)` wide, 16px from the top, 999px radius, 66px tall. A flat translucent navy fill over a 22px backdrop blur, with a hairline `rgba(150,190,255,0.16)` border.
- **Structure:** Three-column grid — brand left, a 999px segmented capsule of links centered on the pill's true midpoint, quiet Sign in plus a 46px electric-blue pill action with a circular arrow at the right.
- **States:** Links warm to white on a 6% fill; the link for the section in the viewport stays active on a 9% fill with an inset highlight. Scroll shrinks the pill to 56px, deepens its ground, and shrinks the action to 40px.
- **Mobile:** Below 960px the links and Sign in leave the pill; the pill keeps the logo, a 42px action, and a circular menu control. The action drops below 460px. The menu opens as a 26px-radius floating sheet under the pill over a blurred scrim, with 50px link rows and a 2-up action footer.

### Board Row (signature)
- **Shape:** A 22px numbered tick on a shared vertical rail, a mono layer label, a value with a mono detail line, and a status chip.
- **Behavior:** Rows flip in on load with a slight X-rotation; the rail carries a travelling cyan light; at 720px the chip moves beside the label and the value takes its own line.
- **State:** Hover tints the row 7% electric blue; the active row in the workflow owns its layer hue.

### MCP Server
- **Placement:** A night section between the evidence rows and the comparison table, anchored at `#mcp`, with a seam on either side.
- **Left:** Two short explanations of access and approvals, two transport rows (`Local stdio`, `Hosted Streamable HTTP /mcp`), a docs link, then a hairline-separated catalog strip of domains with tool counts totalling 28.
- **Right:** A governed-call panel — workspace, actor, and scopes in the header; four tool calls with their scope and role floor; outcome flags (`ALLOWED`, `JOB QUEUED`, `APPROVAL · 300S`) in the call's hue. Below it, the stdio `mcp.json` block with a mono header.
- **Rule:** Every claim in this section comes from the repository's MCP implementation (OAuth 2.1 + PKCE, dynamic client registration, per-call role checks, 300-second approval challenge, async job polling). The call panel stays marked `ILLUSTRATIVE`.
- **Mobile:** Stacks to one column; transport metadata wraps under its label and outcome flags move below the tool name.

### Comparison Table
- **Style:** White surface, 14px radius, mono column headers, 1px row seams, a flat `#f4f8ff` TraceIQ column with a 2px blue top rule.
- **Responsive:** Horizontally scrollable below 960px with the capability column pinned left and a visible dash for an absent capability.

## Do's and Don'ts

### Do:
- **Do** attach every colour to a row, tick, chip, or seam, one hue per layer.
- **Do** keep the rail and the seams visible; they are how the page explains linkage.
- **Do** use Bricolage for statements and Manrope for explanation, with mono only for data.
- **Do** alternate night and daylight sections, and keep 96px of section breathing room on desktop.
- **Do** keep navigation in a floating pill inset from the top edge, centered on the page, and never as a full-width bar.
- **Do** label every illustrated panel `ILLUSTRATIVE` and keep the trace values synthetic.
- **Do** honour `prefers-reduced-motion` by shipping the page unanimated and fully visible.

### Don't:
- **Don't** use gradients of any kind — text, buttons, section washes, hairlines, or blurred colour blobs. Glass panels as decoration are also out.
- **Don't** float badges or tags over the hero artwork; the board is the only hero object.
- **Don't** nest a card inside a card, or turn a section into a row of equal icon tiles.
- **Don't** mix hues inside one evidence layer or tint secondary text gray on a coloured ground.
- **Don't** invent testimonials, adoption numbers, benchmark claims, or competitor capabilities.
- **Don't** use pills for large surfaces; pills are reserved for the status flag.
- **Don't** re-introduce the previous monochrome HyperCard language on this surface.
