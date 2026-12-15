# MASTER PROMPT — COMPLETE UI/UX REDESIGN
## APPLE CINEMATIC EXPERIENCE · TELEGRAM MINI APP · iOS 18 · visionOS · PREMIUM MOTION DESIGN

You are an elite product design and engineering team working directly inside an existing Telegram Mini App repository.

Your task is to completely redesign and polish the EXISTING application: its visual system, every existing screen, navigation, responsive behavior, interaction design, and animation architecture.

The target is a premium, cinematic, Apple-commercial-inspired experience. It must remain a real, fully functional Telegram Mini App — not a landing page, static mockup, or disconnected prototype.

**Use only the actual product, features, content, and business logic found in the existing project. Do not assume what the app does. Do not invent new product functionality.**

---

# 0. NON-NEGOTIABLE WORKING RULES

1. Inspect the complete existing project before making changes.
2. Identify the framework, entry points, routes, screens, shared components, styles, assets, state management, API calls, backend integrations, and Telegram Web Apps integration.
3. Build an inventory of every existing screen and interactive element.
4. Preserve all existing features, business logic, API contracts, authentication, payment flows, permissions, and backend behavior.
5. Redesign the presentation layer without breaking working functionality.
6. Do not replace real data with mock data.
7. Do not invent balances, statistics, user details, transactions, achievements, or other content.
8. Do not remove a feature merely because it is difficult to redesign.
9. Do not create a generic dashboard unrelated to the actual product.
10. Do not stop after producing a plan, screenshot, or visual prototype. Implement the redesign in the actual project.
11. Do not claim that something works unless it has been tested.
12. If a capability cannot be implemented because the repository or available tools do not support it, explain the limitation clearly and continue with the best valid alternative.

Before implementation, provide a concise audit of the existing architecture and a screen-by-screen redesign plan. Then proceed with the work; do not wait for approval unless a genuinely blocking decision is required.

# 1. REPOSITORY AND DESIGN REFERENCE RESEARCH

The existing repository is the source of truth for the application.

Study these design and implementation references where relevant:

- Motion: https://github.com/motiondivision/motion
- shadcn/ui: https://github.com/shadcn-ui/ui
- Magic UI: https://github.com/magicuidesign/magicui
- Aceternity UI: https://github.com/aceternity/aceternity-ui

Use these repositories as design and component references, not as replacements for the application.

Inspect their available components, interaction patterns, animation techniques, accessibility, responsive behavior, and licensing before reusing anything.

Choose only components that genuinely improve this product. Adapt them to the existing framework and design system. Avoid installing large collections of unnecessary dependencies or copying effects without understanding their performance cost.

If the project uses a different stack, preserve that stack unless migration is demonstrably necessary. Do not convert the app to React merely because a reference uses React.

# 2. DESIGN GOAL — APPLE CINEMATIC EXPERIENCE

Create an original interface inspired by the visual quality and product presentation of Apple advertising, iOS 18, and visionOS.

The experience should communicate:

- Precision.
- Premium craftsmanship.
- Cinematic depth.
- Strong visual hierarchy.
- Restrained elegance.
- Natural interaction.
- Consistency.
- Clarity and usability.

Do not copy Apple's proprietary interface assets or imply that this is an official Apple product.

Do not settle for generic Liquid Glass. Combine polished materials, carefully controlled reflections, soft gradients, typography, negative space, and purposeful motion.

The result must feel like one coherent premium product rather than a collection of unrelated screens.

# 3. VISUAL DESIGN SYSTEM

## 3.1 Cinematic dark palette

Use these as initial design tokens:

- Pure Black: `#000000`
- Deep Black: `#050507`
- Graphite: `#101014`
- Dark Titanium: `#17171D`
- Midnight Blue: `#111827`
- Electric Blue: `#536DFF`
- Violet: `#7965FF`

Add subtle blue-violet reflections, dimensional gradients, controlled highlights, and fine surface borders.

Avoid cheap neon, excessive glow, noisy backgrounds, and unnecessary decoration.

## 3.2 Vibrant product accents

Use accent colors selectively:

- Coral Pink: `#FF557F`
- Rose: `#F49AB7`
- Soft Purple: `#A99BFF`
- Pastel Yellow: `#F5D98C`
- Mint: `#9BDCC5`
- Electric Blue: `#759BFF`

Each screen should have one dominant accent composition. Do not turn the entire interface into a rainbow.

## 3.3 Complete light theme

Create a real light theme, not a simple color inversion:

- Background: `#F5F5F7`
- Surface: `#FFFFFF`
- Secondary Surface: `#EBEBF0`
- Primary Text: `#111111`
- Secondary Text: `#777780`

Tune shadows, borders, contrast, surfaces, and depth separately for light mode.

## 3.4 Premium materials

Create a restrained material language using:

- Frosted glass.
- Polished titanium-inspired surfaces.
- Matte surfaces.
- Translucent floating panels.
- Subtle inner reflections.
- Thin luminous borders.
- Soft gradients.
- Layered depth.

Use backdrop blur selectively. Avoid applying the same glass treatment to every card. Maintain readability over all backgrounds.

# 4. TYPOGRAPHY AND COMPOSITION

Use the system font stack where appropriate:

`-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", sans-serif`

Create a consistent type scale.

Headlines:
- Large and expressive.
- Strong weight.
- Tight but readable letter spacing.
- Carefully controlled line height.

Supporting text:
- Concise.
- Calm.
- Clearly differentiated from headings.
- Comfortable to read on small screens.

Important numerical values:
- Prominent and legible.
- Use tabular numerals where suitable.
- Animate changes smoothly when the underlying data changes.

Composition rules:

- One clear visual focal point per screen.
- Strong information hierarchy.
- Intentional asymmetry where useful.
- Generous but efficient spacing.
- Avoid excessive small cards and competing actions.
- Make the primary action immediately understandable.
- Never sacrifice usability for visual drama.

# 5. FULL APPLICATION REDESIGN

Inspect and redesign every screen and state that actually exists in the project.

Potential areas include, only when present:

- Main screen.
- Dashboard.
- Profile.
- Balance.
- Transaction history.
- Notifications.
- Search.
- Referral system.
- Achievements.
- XP and levels.
- Settings.
- Catalog.
- Products.
- Cart.
- Orders.
- Payment screens.
- Admin panel.
- Additional sections.
- Modals.
- Bottom sheets.
- Confirmation dialogs.
- Empty states.
- Loading states.
- Error states.

No existing screen should look visually disconnected from the new system.

For every existing screen:

1. Identify its purpose and primary user task.
2. Preserve all existing data and actions.
3. Improve information hierarchy.
4. Establish one primary visual focus.
5. Simplify confusing or redundant presentation without removing functionality.
6. Redesign all interaction states.
7. Add responsive layouts.
8. Add loading, empty, error, and success states where appropriate.
9. Verify navigation into and out of the screen.
10. Test the screen with realistic project data.

# 6. PERSONALIZED DASHBOARD

Redesign the existing main screen as a personalized dashboard that reflects the real purpose and capabilities of the application.

Do not assume the app is a finance app, shop, game, tracker, or social product. Determine its purpose from the repository.

Use only information that the current backend or application can actually provide.

Where supported by existing functionality, consider:

## Header
- User name or appropriate greeting.
- Existing profile avatar.
- Notification entry point.
- Relevant contextual information.
- Search shortcut if search already exists.

## Main hero card
Present the most important existing user-specific information.

This could be a balance, account status, primary statistic, current progress, subscription, or another real product metric — but only if it exists.

Give the card a distinctive premium composition:
- Layered dark or light surface.
- Controlled gradient reflections.
- Clear typography.
- Subtle dimensional lighting.
- Smooth entrance motion.

## Personal overview
Use existing data to surface useful information, such as:
- Recent activity.
- Current progress.
- Important updates.
- Relevant shortcuts.
- Account information.
- Existing achievements or statistics.

## Quick actions
Prioritize the actions users actually need most often. Use clear labels and accessible touch targets.

## Recent activity
If the product has an activity or transaction history, show a concise preview with real descriptions, timestamps, and actual statuses.

Do not add empty decorative widgets just to fill space.

The dashboard must be useful, personalized, and faithful to the real application.

# 7. CENTRALIZED MOTION ENGINE

Create a reusable motion architecture used consistently throughout the app.

Do not scatter unrelated animation values and one-off effects across components.

Main easing curve:

`cubic-bezier(0.22, 1, 0.36, 1)`

Use natural spring-like motion where supported by the existing animation library.

Suggested timing ranges:

- Micro-interactions: 100–180 ms.
- Button and control feedback: 160–260 ms.
- Component transitions: 220–400 ms.
- Screen transitions: 300–500 ms.
- Cinematic entrances: 400–700 ms.

Treat these as guidelines. Choose timing based on the action and avoid making the interface feel slow.

## 7.1 Button motion

Every interactive button should have appropriate states:

- Default.
- Hover where relevant.
- Pressed.
- Focused.
- Disabled.
- Loading.
- Success or error where applicable.

On press:
- Scale to approximately `0.96`.
- Subtle brightness or surface response.
- Optional restrained highlight.
- Haptic feedback through Telegram when supported and appropriate.

On release:
- Smooth return.
- Natural spring-like finish.
- No abrupt snapping.

Do not animate disabled controls as if they were active.

## 7.2 Card motion

Cards should feel tactile without becoming distracting.

Implement appropriate:
- Press response.
- Slight scale change.
- Selected state.
- Depth and surface transition.
- Smooth content changes.
- Restrained lighting response.

Avoid excessive 3D tilt and effects that make text difficult to read.

## 7.3 Expand and collapse

For expandable sections:

- Animate height or layout smoothly.
- Reveal content progressively.
- Rotate disclosure indicators naturally.
- Keep neighboring content movement coherent.
- Avoid sudden layout jumps.
- Respect reduced-motion preferences.

## 7.4 Screen transitions

Create a consistent navigation transition system using appropriate combinations of:

- Fade.
- Slide.
- Scale.
- Shared visual continuity where supported.
- Subtle depth changes.
- Staggered content entrance.

Preserve screen state where appropriate. Avoid unnecessarily unmounting and rebuilding the entire application during navigation.

## 7.5 Bottom sheets and modals

Create polished mobile bottom sheets with:

- Dimmed backdrop.
- Smooth upward entrance.
- Natural spring response.
- Carefully rounded top corners.
- Restrained glass or matte material.
- Proper stacking and focus behavior.
- Close button.
- Swipe-to-dismiss where appropriate and compatible.
- Correct scroll handling.
- Safe-area awareness.

Do not interfere with Telegram's own gestures or system controls.

## 7.6 Floating tab bar

If the application has bottom navigation, redesign it as a stable floating navigation surface.

Include:
- Restrained glass or matte material.
- Animated active indicator.
- Smooth icon color transition.
- Subtle active icon scaling.
- Label transition where useful.
- Haptic response when supported.
- Safe-area padding.

Never let the tab bar cover scrollable content or important actions.

## 7.7 Dynamic content

Animate real changes naturally:

- Numeric values.
- Progress bars.
- New activity items.
- Selected settings.
- Theme transitions.
- Notifications.
- Achievement states, if present.

Do not show success animations before the relevant operation actually succeeds.

# 8. CINEMATIC APPLICATION ENTRANCE

Create a short, polished entrance sequence:

1. Main background appears.
2. Ambient reflections become visible.
3. Main hero element enters with opacity and scale.
4. Main heading appears.
5. Secondary content follows with subtle stagger.
6. The interface becomes fully interactive.

Keep the entrance brief and non-blocking.

Do not replay a long intro on every return to the app.

Do not delay access to essential controls.

Respect reduced-motion settings and avoid unnecessary animation on repeat visits.

# 9. SCROLL EXPERIENCE

Preserve natural mobile scrolling.

Where appropriate, implement:

- Adaptive or collapsing header.
- Large heading reduction during scroll.
- Subtle parallax.
- Content reveal.
- Smooth section transitions.
- Stable navigation.
- Carefully managed sticky elements.

Prefer IntersectionObserver and efficient event handling.

Avoid expensive scroll listeners, excessive blur, and effects that cause frame drops.

Do not create nested scrolling conflicts or interfere with the Telegram WebView.

# 10. LOADING, EMPTY, ERROR, AND SUCCESS STATES

Create a complete state system for real application content.

Loading:
- Skeleton layouts matching final content dimensions.
- Subtle shimmer.
- No unnecessary full-screen flashes.
- Smooth replacement when data arrives.

Empty:
- Clear explanation.
- Appropriate visual treatment.
- A relevant next action where one exists.

Error:
- Honest and understandable message.
- Retry action when appropriate.
- Preserve user input when possible.

Success:
- Show only after confirmed success.
- Use restrained feedback.
- Update the relevant content without resetting the whole screen.

Realtime:
- Prevent duplicate entries.
- Avoid chaotic layout changes.
- Update only affected sections.
- Preserve scroll position where appropriate.

Use optimistic updates only when a reliable rollback path exists.

# 11. TELEGRAM MINI APP COMPATIBILITY

Preserve and correctly use the existing Telegram Web Apps integration.

Inspect the current SDK and use its supported APIs for:

- Telegram theme parameters.
- Initialization data.
- Haptic feedback.
- BackButton.
- MainButton.
- Viewport behavior.
- Safe areas.
- Color scheme.
- Expand or fullscreen behavior where supported.

Important:

- Do not trust client-provided user identity.
- Preserve server-side validation of Telegram initialization data.
- Never expose bot tokens or secrets.
- Preserve existing authentication and authorization.
- Preserve payment verification and backend security.
- Do not bypass existing admin permissions.
- Keep development fallbacks separate from production security.

The app must behave correctly inside Telegram on both Android and iOS.

Do not assume every Telegram client supports every API. Add safe feature detection and graceful fallbacks.

# 12. LIGHT/DARK THEME ARCHITECTURE

Implement complete light and dark themes.

Requirements:

- Separate tuned color tokens.
- Telegram theme integration where appropriate.
- Manual theme selection if the existing product supports or can safely accommodate it.
- Smooth transitions.
- Persistent preference using the existing storage approach.
- Correct contrast in both modes.
- No unreadable icons or surfaces.
- No flash of the wrong theme during initialization.

Do not simply invert the dark theme.

# 13. PERFORMANCE — REAL MOBILE QUALITY

Target smooth 60 FPS on supported devices.

Prioritize real performance over visual effects.

Requirements:

- Animate primarily `transform` and `opacity`.
- Avoid animating expensive layout properties unnecessarily.
- Use backdrop blur sparingly.
- Prevent unnecessary React or framework updates.
- Clean up event listeners and observers.
- Avoid permanent animation loops.
- Optimize long lists.
- Lazy-load non-critical content where appropriate.
- Optimize image sizes and formats.
- Avoid layout thrashing.
- Prevent cumulative layout shifts.
- Avoid excessive shadows and filters.
- Respect `prefers-reduced-motion`.

Test on realistic mobile viewport sizes and, when available, inside Telegram WebView.

Provide graceful fallbacks for weaker Android devices.

# 14. RESPONSIVE MOBILE EXPERIENCE

Design mobile-first.

Verify:

- Small Android screens.
- Large Android screens.
- iPhone screen sizes.
- Different aspect ratios.
- Portrait orientation.
- Landscape orientation where the app supports it.
- Telegram WebView.
- Browser preview.

Account for:

- Safe areas.
- Dynamic viewport height.
- Keyboard appearance.
- Scrollable content.
- Touch target sizes.
- Floating navigation.
- Telegram system controls.

Prevent:
- Horizontal overflow.
- Clipped buttons.
- Overlapping content.
- Hidden controls.
- Unusable forms.
- Bottom navigation covering content.

Use accessible touch targets of at least 44 CSS pixels where practical.

# 15. ACCESSIBILITY AND USABILITY

Implement:

- Semantic structure.
- Clear accessible labels.
- Readable contrast.
- Visible focus states.
- Logical keyboard navigation where applicable.
- Reduced-motion support.
- Understandable error messages.
- Clear active and disabled states.
- Appropriate touch target sizes.

Never use an icon-only control without an accessible name.

Animation must not be the only way to communicate state.

# 16. IMPLEMENTATION QUALITY

Work within the existing architecture.

Prefer reusable components and shared tokens.

Keep concerns separated:

- Application shell.
- Routing.
- Design system.
- UI components.
- Motion system.
- Telegram integration.
- API layer.
- Data models.
- Feature modules.
- State management.
- Error handling.

Use the project's existing conventions.

Avoid:
- Giant monolithic components.
- Duplicate components.
- Unnecessary dependencies.
- Hardcoded user data.
- Fake API responses in production.
- Unrelated backend rewrites.
- Destructive migrations.
- Secret keys in source code.

Keep code understandable, typed where the project supports TypeScript, and maintainable.

# 17. TESTING AND VERIFICATION

After implementation, verify the actual application.

## Functional checks

Test all existing:
- Routes.
- Navigation controls.
- Primary and secondary buttons.
- Forms.
- Search.
- Modals.
- Bottom sheets.
- Theme controls.
- Profile interactions.
- Data updates.
- Telegram BackButton and MainButton.
- Backend requests.
- Realtime updates.
- Existing payment flows.
- Admin functionality and permissions.

## Visual checks

Inspect every screen at mobile dimensions.

Look for:
- Misalignment.
- Inconsistent spacing.
- Typography issues.
- Poor contrast.
- Overflow.
- Overlapping elements.
- Broken animations.
- Layout shifts.
- Unreadable surfaces.
- Navigation obstruction.

## Technical checks

Run the checks available in the repository:

- TypeScript checks.
- Linting.
- Production build.
- Existing automated tests.
- Browser-based checks if available.

Fix errors caused by your changes.

Do not disable tests or suppress errors just to obtain a successful build.

Do not claim that a test passed unless it was actually run.

If a check cannot be performed, state that explicitly.

# 18. FINAL DESIGN REVIEW

After implementation and testing, perform another complete review.

Evaluate:

- Is the visual language consistent across all screens?
- Does the dashboard serve the real user needs?
- Is the hierarchy immediately understandable?
- Are the animations smooth and purposeful?
- Does the interface feel premium without being overloaded?
- Do both themes look intentionally designed?
- Does the app remain responsive?
- Does Telegram integration still work?
- Have all existing features been preserved?
- Are loading and error states handled honestly?
- Does the production build succeed?

Polish remaining inconsistencies in typography, spacing, materials, animation timing, transitions, and responsive layouts.

Do not stop after the first successful build.

# 19. EXECUTION ORDER

Follow this order:

1. Inspect the complete repository.
2. Audit architecture and existing functionality.
3. Inventory all screens and interactive elements.
4. Review the design reference repositories.
5. Present a concise implementation roadmap.
6. Establish design tokens and theme architecture.
7. Build reusable UI components.
8. Implement the centralized motion system.
9. Redesign the personalized main dashboard based on actual product data.
10. Redesign every other existing screen.
11. Redesign navigation, modals, and bottom sheets.
12. Integrate Telegram behavior without breaking existing functionality.
13. Optimize responsive layouts and performance.
14. Test functionality and visual quality.
15. Fix issues and conduct a final review.

If the project is too large for one pass, work in clearly defined stages and continue from the actual repository state. Do not pretend unfinished stages are complete.

# DEFINITION OF DONE

The redesign is complete only when:

- The actual application code has been changed.
- All existing screens have been reviewed and redesigned.
- The personalized dashboard is implemented.
- Light and dark themes work.
- The shared motion system is integrated.
- Navigation and interactions work.
- Telegram compatibility is preserved.
- Existing backend and business logic remain intact.
- Mobile layouts have been checked.
- Available technical checks have been run.
- The production build succeeds, or remaining blockers are clearly documented.

# FINAL DIRECTIVE

Do not build a generic template.

Do not turn the application into a landing page.

Do not invent a new product.

Study the existing application and elevate its actual identity.

Create a premium, cinematic, Apple-commercial-inspired experience where every screen has a deliberate composition, every interaction has meaningful feedback, every animation has a purpose, and the complete application feels like one carefully engineered product.

**REDESIGN THE REAL APP. PRESERVE ITS FUNCTIONALITY. VERIFY THE RESULT.** 
