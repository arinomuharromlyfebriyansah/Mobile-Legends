# RULE 04 — UI/UX Design System ("Tactical Matte Esports Pro")

Applies to everything under `src/ui/**` and `src/styles/**`.
Reference: Football Manager's *structure and clarity* (not its assets), plus the calm precision of Linear.app. Goal: ultra-scannable, long-session friendly, zero decoration without meaning.

## 1. Blacklist (never do these)
- **No emoji as UI.** Not in nav, buttons, headings, badges, toasts, or table cells. Use inline SVG from `src/ui/icons.ts`.
- **No neon glow, no gradients** on buttons/cards/backgrounds. No `box-shadow` with colored blur. No glassmorphism (`backdrop-filter`) on the app chrome.
- **No card-in-card-in-card.** Group with surface layering and 1px hairlines.
- **No badge spam.** Max 2 tags per row or card. Status is shown by text color + one small indicator, not a stack of colored pills.
- **No large radii.** Buttons/inputs 6px, panels 8px, nothing above 8px except full circles (avatars, dots).
- **No hardcoded colors or font sizes outside `tokens.css`.** No new inline `style="..."` for static styling. Use classes. Inline style is allowed only for truly dynamic values (e.g. `width: ${pct}%`, or a CSS variable value).
- **No new `window.*` globals and no new inline `onclick`.** New interactive UI uses `data-action="..."` plus one delegated listener in `src/ui/events.ts`. Legacy `onclick` is migrated file by file when that file is being redesigned.

## 2. Tokens (`src/styles/tokens.css`, the only place colors/sizes are defined)
```css
:root {
  /* Surfaces: neutral matte, layered. Darker = further back. */
  --bg-canvas:   #090A0C;
  --bg-sidebar:  #0E1014;
  --bg-surface:  #14171D;
  --bg-elevated: #1B1F27;
  --bg-subtle:   #222731;

  --border-subtle: rgba(255,255,255,0.07);
  --border-strong: rgba(255,255,255,0.14);

  --text-primary:   #F3F4F6;
  --text-secondary: #9CA3AF;
  --text-muted:     #6B7280;

  /* Semantic status (muted, never neon) */
  --status-win:  #22C55E;
  --status-loss: #EF4444;
  --status-warn: #F59E0B;
  --status-info: #38BDF8;

  /* Rating scale for attribute / OVR numbers (applied as TEXT color, not backgrounds) */
  --rating-1: #EF4444;  /* < 65  */
  --rating-2: #F59E0B;  /* 65–74 */
  --rating-3: #A3E635;  /* 75–81 */
  --rating-4: #22C55E;  /* 82–88 */
  --rating-5: #2DD4BF;  /* 89+   */

  /* Club-dynamic accent (set from JS on career load, see §5) */
  --accent-club:      #2563EB;
  --accent-club-soft: color-mix(in srgb, var(--accent-club) 14%, transparent);
  --accent-on:        #FFFFFF;   /* readable text on top of accent */

  /* Shape */
  --radius-sm: 4px; --radius-md: 6px; --radius-lg: 8px;

  /* Spacing (4px base) */
  --sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; --sp-5: 24px; --sp-6: 32px;

  /* Type */
  --font-sans: 'Inter Variable', system-ui, -apple-system, 'Segoe UI', sans-serif;
  --fs-title: 22px;   /* page title, 600 */
  --fs-tile:  12px;   /* tile header, 600, uppercase, letter-spacing .06em */
  --fs-body:  14px;
  --fs-data:  13px;   /* table cells, 500, tabular-nums */
  --fs-small: 12px;

  --motion-fast: 120ms; --motion-base: 180ms;
}
```
- Numbers always use `font-variant-numeric: tabular-nums` and are right-aligned in tables.
- Labels are `--text-muted`/`--text-secondary`; values are `--text-primary`. Color is reserved for meaning (status, rating, accent for the single primary action and active state).

## 3. Layout (FM structure)
**App shell**
- **Top bar (always visible):** back / forward (hub-tab history), global search (Ctrl/Cmd+K), current date + phase, inbox with unread count, overflow menu (Database, Hall of Fame, Language, Main Menu), and **one primary button at the far right: Continue** (becomes "Matchday" on match days). There is exactly one primary CTA on screen.
- **Left sidebar:** club header (crest-color bar, club name, record) then nav items **grouped with small muted group labels**:
  - *Club:* Dashboard, Inbox, Squad, Tactics
  - *Competition:* Calendar, Competitions
  - *Operations:* Scouting, Finances, Board
  - *System:* Save / Load
  - Items are icon + short label (single line, no wrapping). Counts/values go in a small right-aligned muted number, not a colored pill. Collapsible to icon-only (~64px); expanded ~232px.
- **Sub-tabs:** each hub page has a horizontal tab bar under the title for its sections (e.g. Squad: Starters · Substitutes · Academy · Contracts). Active tab = 2px accent underline.
- **Content:** 12-column grid of **tiles**. Tile sizes: S (3 col), M (4–6 col), L (8 col), full (12). Dashboards are tile grids, never a vertical stack of full-width banners.
- **Mobile (<900px):** sidebar becomes a bottom tab bar (5 items max: Dashboard, Squad, Inbox, Competitions, More) + "More" opens a drawer with the rest. Continue stays reachable (top bar or sticky bottom bar). Content must be visible without scrolling past navigation.

## 4. Components (build once in `src/ui/components/`, reuse everywhere)
| Component | Rules |
|---|---|
| `tile.ts` | Header (title 12px uppercase muted, optional icon-button on right), body, optional footer. Hairline separator under header. Provides skeleton + empty state. |
| `dataTable.ts` | Sticky header, sortable columns (aria-sort), numeric cols right-aligned tabular, row hover `--bg-elevated`, selected row `--bg-subtle` + 2px accent left border, compact density default. |
| `ratingValue()` | Maps 1–99 to `--rating-1..5` text color. Single source of truth for all attribute/OVR coloring. |
| `roleTag()` | One neutral tag for role (EXP/JGL/MID/GOLD/ROAM). Role colors are subtle, same hue family, not rainbow. |
| `formStrip()` | Last 5 results as small squares (W/L). |
| `statBar()` | Thin 4px progress bar for stamina/morale/familiarity. |
| `tabs.ts` | Sub-tab bar, keyboard arrow navigation. |
| `modal`/`drawer` | Focus trap, Esc to close, restore focus. |
| `radarChart.ts` | Keep. Restyle strokes to tokens; label contrast AA. |

## 5. Club-dynamic accent
On career start and club change, call one function `applyClubAccent(club.color)` that sets `--accent-club` and `--accent-on` (choose black or white by luminance so text on the accent is always readable) on `:root`. Accent is used **only** for: primary button, active nav item/tab marker, selected row marker, focus ring, key chart series. Never for body text. Large fills are allowed in exactly two places: the sidebar club header and the match name plates (`components/scoreboard.ts`), which carry club identity.
- Club emblems come from `components/emblem.ts`: original heraldic shields only, never real club logos.
- Smallest text is `--fs-micro` (12px); descriptions use `--fs-small` (13px).
- "OVR" always means a player's true ability. Team strength is "Power Tim"; stamina/morale-adjusted ratings are "Kondisi".

## 6. Interaction
- Every row/tile that has detail is clickable with consistent hover + focus states.
- Motion: 120–180ms ease-out for hover/tab/panel only. Respect `prefers-reduced-motion`.
- Keyboard: visible `:focus-visible` ring (2px `--accent-club`), logical tab order, Ctrl/Cmd+K search, Esc closes overlays.
- Every screen needs: loading state (if async), empty state with helpful text, and clear disabled state with a reason (tooltip/text), especially for locked actions (e.g. transfer window closed).
- Accessibility: WCAG AA contrast, `aria-label` on icon-only buttons, `role`/`aria-selected` on tabs, `aria-sort` on sortable headers.

## 7. Icons (`src/ui/icons.ts`)
- Export `icon(name, size = 16)` returning an inline SVG string: `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `stroke-width="1.75"`, `stroke-linecap/linejoin="round"`, `aria-hidden="true"`.
- Hand-write the paths (Lucide-style geometry, original drawing) for the set the app needs: dashboard, inbox, users, tactics/map, calendar, trophy, search, wallet, building, save, chevron-left/right/down, play, skip-forward, settings, globe, lock, alert, check, x, arrow-up/down, filter, more.
- Icons inherit text color. No colored icons except semantic status.

## 8. Definition of Done for any UI change
- `npm run build` passes.
- `npm run ui:audit` reports no new violations (emoji, gradients/glows, radius > 8px, hardcoded hex outside tokens, new inline static styles).
- Checked in browser at 1440×900 and 390×844, zero console errors, both languages (ID/EN) for any text change.
- No engine/data file edited.
