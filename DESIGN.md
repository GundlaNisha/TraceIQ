---
name: TraceIQ
description: A one-bit context stack connecting code impact, product intent, and review evidence.
world: medium-native-hypercard-stack-shoebox
colors:
  ink: "#111311"
  paper: "#f7f7f4"
  white: "#fff"
  soft: "#e8e8e3"
  mid: "#666a64"
  quiet: "#858982"
  line: "#c7c9c3"
  dark-line: "#383b37"
  workflow-wash: "#eeefeb"
  card-wash: "#efefeb"
  evidence-wash: "#dedfda"
typography:
  display:
    fontFamily: '"Trace Chicago", "Courier New", monospace'
    fontSize: "clamp(58px, 7.1vw, 94px)"
    fontWeight: 400
    lineHeight: 0.92
    letterSpacing: "-0.025em"
  headline:
    fontFamily: '"Trace Chicago", "Courier New", monospace'
    fontSize: "clamp(43px, 5.2vw, 67px)"
    fontWeight: 400
    lineHeight: 0.96
  title:
    fontFamily: '"Trace Chicago", "Courier New", monospace'
    fontSize: "34px"
    fontWeight: 400
    lineHeight: 0.98
  body:
    fontFamily: '"Trace Geneva", Arial, sans-serif'
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: '"Trace Geneva", Arial, sans-serif'
    fontSize: "10px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.09em"
rounded:
  control: "999px"
  card: "13px"
  compact: "8px"
  diagram: "10px"
spacing:
  xs: "8px"
  sm: "14px"
  md: "22px"
  lg: "26px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 21px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
  context-card:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "26px"
  workflow-card:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "12px"
    padding: "22px 23px 20px"
  trace-node:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "7px"
    padding: "9px 11px"
  requirement-card:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.compact}"
    padding: "16px"
---

# Design System: TraceIQ

## Overview

**Creative North Star: “The One-Bit Context Stack”**

TraceIQ’s landing page borrows the compact, linked-card language of HyperCard. A small menu strip introduces one large trace card; that card connects a pull request to changed code, callers, and a versioned requirement. The next review card peeks from underneath, making the stack itself the explanation.

The visual world stays nearly monochrome: crisp ink, warm paper, white cards, and restrained gray washes. A bundled pixel-style display face gives headings a screen-native voice, while a readable sans serif carries product details. Rectangular evidence cards, visible connector lines, and pill-shaped controls give the interface its recurring silhouette. The supplied TraceIQ logo is the only branded color exception.

**Key Characteristics:**
- One-bit black-and-white screen language with grayscale secondary planes.
- Linked, bordered cards make relationships and evidence visible.
- Pixel display lettering paired with a clear sans-serif reading face.
- Pill controls sit alongside squared card geometry.
- Scroll reveals and drawn paths expose connections without hiding content from reduced-motion users.

## Colors

The palette is achromatic and low-glare; its contrast comes from ink, paper, white, and a few measured gray planes.

### Primary
- **Screen Ink** (`{colors.ink}`): Main text, card outlines, active trace paths, and filled primary actions.

### Neutral
- **Warm Paper** (`{colors.paper}`): Main page canvas.
- **Card White** (`{colors.white}`): Card faces, diagram nodes, and button hover surfaces.
- **Soft Gray** (`{colors.soft}`): Quiet secondary planes and supporting UI details.
- **Mid Gray** (`{colors.mid}`): Secondary labels and explanatory annotations.
- **Quiet Gray** (`{colors.quiet}`): Lowest-emphasis text and secondary marks.
- **Divider Gray** (`{colors.line}`): Dividers and low-emphasis outlines.
- **Deep Divider** (`{colors.dark-line}`): Darker supporting rules where a card needs a secondary boundary.
- **Workflow Wash** (`{colors.workflow-wash}`): Full-width workflow section background.
- **Card Wash** (`{colors.card-wash}`): Alternating evidence card surfaces.
- **Evidence Wash** (`{colors.evidence-wash}`): Code and review subpanels inside cards.

### Named Rules
**The One-Bit Rule.** Keep the interface monochrome; reserve color for the supplied TraceIQ logo.

## Typography

**Display Font:** Trace Chicago (with Courier New, monospace fallback; bundled VT323 face).
**Body Font:** Trace Geneva (with Arial, sans-serif fallback; bundled Source Sans 3 face).
**Label/Mono Font:** Trace Geneva for compact uppercase metadata; Trace Chicago for menu-strip labels.

**Character:** The pixel display face makes headings feel native to a card-based computer interface. The sans-serif body face keeps longer explanations, navigation, and dense comparison data comfortable to read.

### Hierarchy
- **Display** (400, `clamp(58px, 7.1vw, 94px)`, `0.92` line height): The centered hero statement.
- **Headline** (400, `clamp(43px, 5.2vw, 67px)`, `0.96` line height): Major section headings.
- **Title** (400, `34px`, `0.98` line height): Workflow-card titles; feature titles scale from `31px` to `41px` on wide layouts.
- **Body** (400, `15px`, `1.6` line height): Product explanations and card descriptions; wider paragraphs are capped around `500–640px`.
- **Label** (700, `10px`, `0.09em` tracking, uppercase): Source names, states, counters, and card metadata.

### Named Rules
**The Screen-Then-Read Rule.** Use Trace Chicago for display and menu-strip moments; use Trace Geneva for navigation, labels, and prose.

## Layout

The hero is a centered stack rather than a split headline-and-device composition: a sticky pill navigation sits above a menu strip, a single broad lead card, and a narrow review-card peek. The hero frame caps at `1240px`; content sections use a centered shell capped at `1180px` with `36px` minimum side gutters on wide screens. The workflow pairs a sticky source card with a vertical stack of four numbered steps, while feature evidence uses a twelve-column bento arrangement with broad diagram cards and narrower requirement/review cards.

At `960px`, card grids reflow to two columns. At `700px`, navigation becomes a menu button, section grids become single-column, and the hero trace rearranges its nodes for a narrow viewport. At `390px`, the section gutters tighten and hero type and diagram labels step down. Comparison data keeps a minimum-width table inside a horizontally scrollable region rather than compressing its labels.

Spacing is deliberately measured: section bands use `102px` vertical padding on wide screens and `72px` on mobile; card grids use `13–14px` gaps, while text blocks use smaller `7–18px` intervals. Maintain generous outer breathing room around each evidence stack.

**Scroll Reveal.** Elements begin their reveal near the viewport line (92% of viewport height), with a top-down clip and slight upward offset. The transition uses `620ms` opacity/position and `760ms` clipping with a firm ease-out curve. Workflow cards stagger by `70ms` per step. The active SVG path draws over `1.3–1.5s`. Honor `prefers-reduced-motion`: reveal content immediately and disable smooth scrolling and prolonged transitions.

## Elevation & Depth

Depth comes primarily from bordered planes and alternating paper-gray fills, not floating-card shadows. The sticky navigation has a restrained ambient shadow (`0 8px 22px rgba(17, 19, 17, .08)`); the expanded mobile menu uses a slightly stronger separation shadow (`0 14px 32px rgba(17, 19, 17, .14)`). Keep other evidence cards flat so their outlines and connections carry the hierarchy.

### Shadow Vocabulary
- **Navigation lift** (`0 8px 22px rgba(17, 19, 17, .08)`): Separates the sticky top navigation from the page.
- **Open menu lift** (`0 14px 32px rgba(17, 19, 17, .14)`): Separates the expanded mobile menu from the content below.

### Named Rules
**The Card-Plane Rule.** Use tonal changes and crisp borders for card hierarchy; reserve shadows for floating navigation.

## Shapes

Cards use small, consistent rounded corners (`7–13px`) and one-pixel ink outlines. The hero menu strip joins the lead card with square lower corners; evidence and workflow cards use softly rounded corners. Buttons, navigation containers, and compact actions are pill-shaped (`999px`), distinguishing controls from the rectangular evidence surfaces. Trace nodes and requirement subcards use tighter radii (`7–10px`).

## Components

### Navigation
- **Character:** A floating pill-shaped menu that keeps the product name, page links, and account actions together.
- **Desktop:** White surface, one-pixel ink outline, `68px` minimum height, and a quiet ambient shadow. Navigation links use the body face at `14px` and underline on hover.
- **Mobile:** At `700px` and below, hide desktop links and show a `40px` circular menu control; the opened white menu is a bordered panel with pill-shaped links.
- **Focus:** Use a `2px` ink outline with `4px` offset for links and buttons.

### Buttons
- **Character:** Painted black pills with white text; icon movement gives a small directional cue.
- **Primary:** Ink fill, white `15px` bold text, pill silhouette, and `48px` minimum height with `21px` horizontal padding. Mobile uses a `46px` minimum height.
- **Hover / Focus:** Hover inverts to white with ink text; the arrow shifts `3px` to the right. Keyboard focus uses the shared visible ink outline.
- **Text action:** Keep secondary actions unboxed and underlined on hover, with a rightward-moving arrow.

### Announcement Badge & Section Kickers
- **Announcement badge:** A compact bordered pill above the hero headline with a `6px` ink dot, tracked uppercase label, and an outbound arrow. It links to the public repository and stays within the monochrome palette.
- **Section kickers:** A `10px` tracked uppercase label with a short rule, placed above each section heading inside the `h2`. They number the stack (`01 — Workflow` through `07 — Get started`) without changing the heading’s display face.
- **Hero trust line:** A small tracked line under the hero actions naming GitHub App, Jira OAuth 2.0, and MCP readiness. Keep it factual and low-emphasis.

### Cards / Containers
- **Character:** Flat evidence surfaces with crisp ink borders; each card carries a source, relationship, or review state.
- **Corner Style:** `12–13px` for workflow and feature cards; the hero lead card joins the menu strip with square top corners.
- **Background:** White at the base, with workflow, requirement, review, and agent cards using subtle gray washes to distinguish planes.
- **Shadow Strategy:** No card shadow; see Elevation & Depth.
- **Border:** One-pixel ink outline. Internal subpanels use divider gray or ink as appropriate to their hierarchy.
- **Internal Padding:** `22–26px` on wide cards, reduced to `15–19px` on mobile.
- **Hover:** Workflow and feature cards lift `2px` using the independent `translate` property, so scroll-reveal transforms are not overridden. Reduced-motion users keep the cards flat.

### Trace Nodes
- **Character:** Compact, bordered labels sitting directly on a dotted canvas and joined by visible paths.
- **Style:** White fill, ink outline, `7–8px` corners, small icon, bold value, and a tracked uppercase source label.
- **State:** Related paths are gray and dashed; the active path is ink-colored and draws on reveal. At mobile widths, the SVG wires are hidden and the nodes are repositioned to preserve legibility.

### Requirement and Review Evidence
- **Character:** Nested cards make the requirement version and review evidence inspectable within the larger stack.
- **Requirement card:** White, bordered, `8px` corners, compact padding, uppercase Jira/version metadata, and a gray code subpanel linked by a visible connector.
- **Review rows:** White rows separated by divider-gray rules; a gray header bar labels the pull request, and the footer keeps the team’s decision visible.

### Workflow Cards
- **Character:** Numbered context steps with one circular icon, a tracked source label, a display title, concise explanation, and an underlined next action.
- **Layout:** A sticky source card sits beside a vertical stack of four numbered steps on desktop; at mobile the source card precedes the stack in a single column.
- **Hover / Reveal:** Hover lightens the surface. On scroll reveal, cards settle with a brief contrast transition and a small stagger.

## Do's and Don'ts

### Do:
- **Do** keep the page’s core palette monochrome and use the supplied logo as the color exception.
- **Do** use visible borders and connectors to show which code, requirement, and review evidence belongs together.
- **Do** keep navigation and calls to action pill-shaped while evidence cards stay rectangular.
- **Do** use the bundled display face for prominent headings and the bundled sans-serif for reading text.
- **Do** keep narrow comparison tables horizontally scrollable and retain a visible keyboard focus outline.
- **Do** respect reduced-motion preferences by revealing the content immediately.

### Don't:
- **Don't** add accent colors, gradients, or decorative imagery to the interface surfaces.
- **Don't** detach the hero trace into a floating product mockup or turn the page into a row of interchangeable feature tiles.
- **Don't** add shadows to ordinary evidence cards; use borders and gray planes to define them.
- **Don't** use movement to gate access to content; reveal motion is progressive enhancement.
