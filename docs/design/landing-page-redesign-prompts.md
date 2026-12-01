# TraceIQ Landing Page Redesign Brief

Use this brief to plan and implement a complete landing-page refresh. The visual direction is a premium developer product: calm, crisp, confident, and specific to code intelligence. The companion [`traceiq-landing-concept.html`](./traceiq-landing-concept.html) is a visual direction sample, not a production page or a pixel-perfect spec.

## Product truth

TraceIQ helps engineering teams understand the effect of code changes before merge. Its real product combines repository indexing and code search, dependency/impact analysis, requirement traceability, GitHub pull-request review, Jira integration, and a governed AI agent with permission-aware execution.

Use only capabilities and performance claims that are verifiable in the repository or approved by the product owner. Avoid invented customer logos, adoption numbers, uptime promises, speed claims, security certifications, or workflow outcomes. Describe the product plainly before using internal implementation terms.

## Prompts

### 1. Set the direction

> Redesign the TraceIQ public landing page as a professional, modern developer product site. The desired feel is premium and precise, with a distinctive visual idea that comes from code relationships and change impact rather than generic AI gradients. Keep the page calm and readable: strong typography, generous whitespace, restrained ink/navy surfaces, one bright signal accent, thin technical lines, and a carefully composed product interface. Preserve the current TraceIQ identity and useful content, but improve the hierarchy, pacing, and conversion path. Use the HTML concept as inspiration, not a template to copy blindly.

### 2. Tell one clear product story

> Build the page around one promise: understand what a code change touches before it ships. Lead with the developer's problem and show how TraceIQ connects a changed symbol to downstream code, requirements, CI, and PR review. Keep the story understandable to engineering leaders and individual developers. Explain AST, RRF, LangGraph, and other implementation terms only after the user understands the outcome. Use short, concrete copy and one primary CTA. Do not repeat the same claim in every section.

### 3. Make the product the visual centerpiece

> Replace abstract decoration with a believable TraceIQ product moment. Show a repository change flowing into an impact graph, affected files, a requirement link, and a review result. Make the graph legible at desktop and mobile sizes, use actual product terminology, and distinguish observed evidence from AI-generated suggestions. Keep sample data clearly illustrative. Use real application components or a lightweight, accessible visual when practical; do not build a fake live product that implies backend behavior it does not have.

### 4. Shape the landing-page sequence

> Organize the page into a focused narrative: compact navigation; hero with clear value proposition, primary action, and product visual; trust/integration row based on real integrations; the change-impact workflow; three or four benefit-led capability sections; a short explanation of permissions and human review; concise FAQ or setup reassurance if it answers real objections; final CTA; complete footer. Remove redundant feature grids and inflated technical claim strips. Each section should add new information and move the user toward trying or understanding TraceIQ.

### 5. Add purposeful motion and feedback

> Use motion to explain relationships and give controls feedback. Consider a restrained line-draw through the impact graph, small staggered entrances, a clear active state for product tabs, and a scan action with a stable progress state followed by a result. Keep transitions short, smooth, and interruption-safe. Avoid scroll-jacking, forced parallax, looping distractions, layout shifts, or animation that blocks reading. Honor `prefers-reduced-motion` and render the full final state without motion. Loading states should announce progress accessibly and preserve layout.

### 6. Make the experience responsive and accessible

> Design mobile-first and verify at 375, 768, 1024, and 1440 CSS pixels. Keep the main message and CTA visible early; simplify the graph into a readable stacked or cropped-safe composition on small screens. Use semantic headings, descriptive link text, keyboard-operable controls, visible focus, accessible status announcements, adequate contrast, and touch targets of at least 44px. Do not rely on color, hover, or motion alone to communicate state.

### 7. Implement without damaging the app

> First inspect the current Next.js landing route, its components, metadata, navigation destinations, and design tokens. Reuse the existing stack and dependencies. Keep Clerk auth behavior, sign-in/sign-up links, docs links, canonical/SEO metadata, responsive behavior, and accessibility intact. Avoid adding animation libraries unless the design cannot be achieved cleanly with existing CSS and React. Keep the page server-renderable where possible; isolate only genuinely interactive pieces as client components. Preserve reduced-motion behavior and prevent hydration mismatches.

### 8. Finish with a product-quality review

> Review the result against the design brief at mobile and desktop sizes. Confirm every CTA and nav link works, the product visual explains the change-impact story, text remains readable, transitions do not shift layout, and reduced-motion mode is complete and usable. Check the built page for console errors, hydration warnings, broken images, horizontal overflow, and missing metadata. Report any unsupported product claim or unfinished interaction instead of hiding it.

## Suggested implementation order

1. Agree on the story, section order, copy, and product visual before polishing animation.
2. Build the hero and product visual as one responsive composition.
3. Complete the page's content hierarchy and link destinations.
4. Add restrained motion and loading feedback after static states read well.
5. Review accessibility, responsive layouts, SEO, and the production build.

## Acceptance checklist

- The first screen says what TraceIQ does, who it helps, and what to do next.
- A real product workflow is more prominent than abstract illustration.
- The narrative works with animation disabled and without JavaScript-driven scrolling.
- No claims, customer proof, or product behaviors are invented.
- The page is usable at 375px wide without horizontal scrolling.
- Keyboard focus, reduced motion, loading feedback, and accessible labels are present.
- Existing auth, documentation, and support routes remain correct.
- Metadata and canonical URL remain correct after the redesign.
