# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Sound
- Game sounds are a little louder than the casino crowd, as they are when you stand at the table. The quieter ones (chips, clicks, buttons) no longer get lost in it.
- **Two sound switches in the top bar of every page, both on to start with**: *Game sound* (dice, chips, the puck, wins and losses) and *Casino crowd* (a casino floor around you, on the setup page and at the table). Your choice is remembered.
- Win and lose sounds follow what the whole roll did for you: a small win beside a bigger loss sounds like a loss. The seven-out has a bell of its own.
- Rapid play has no dice or result sounds.
- Replaces the table's single, off-by-default sound button. If you had switched that off, the game sound stays off.

### A livelier table
- **The other players' chips are on the felt**, one colour per player, matched on the Players tab.
- **Chips move**: they drop when you bet, slide to you when they win and to the dealer when they lose, from the spot the bet was on.
- **Seven-out moment**: who shot, how many rolls and points, and what the hand did for you. Long hands get a "Hot hand" badge.

### Math review
- **The luck meter waits until it can be right.** Its percentile assumed a bell curve from the first roll, so one lost Any 7 "beat 33% of players" (really none). It now appears once the bets made support it, and is then within about 5 points.
- **The advisor's bankroll warning counts what each bet really does on a 7.** It used to add up everything on the table, including Lay and Come bets that win on one.
- The advisor's odds advice never names more than your bankroll covers.
- Buying back in ends a challenge, and a bankroll too small to bet ends it at once.
- A shooter with chips on a removable bet must still make a line bet. Calling that bet OFF used to win Survive without risk.
- Challenges count settled wagers only.
- The advisor bets whole dollars, recommends Buy over Place on the 4 and 10 whenever the vig is due, and says whether Field results are winning or losing.
- Challenges do not allow Pass with Don't Pass, or Come with Don't Come: the pair cancels out and won almost every time. Ordinary games still allow it.
- **Survive is a real challenge**: 200 rolls on $100. The old 100 rolls on $200 was almost impossible to lose with $10 Pass bets; this is won about 78% of the time that way, and 21% with max odds.
- Personal bests ignore the tutorial's arranged dice, and record the furthest you were ahead.
- History and the hand summary include Buy commissions paid up front.

### Luck, goals and phones
- **Luck meter** (Session tab and Analysis): how your result compares with other players making the same bets, and the range 95% of them would land in. It accounts for bets that win and lose together.
- **Challenges**: Survive, Double up and Sharp player, plus personal bests and a session recap when you leave.
- **History** shows what each roll was thrown at and what it won or lost you.
- The advisor warns when a recommended bet puts 10% or more of your money at risk.
- **Phone layout**: the main bets fill the screen, with the center bets behind a tab.

### Fixed (December audit)
- **Space rolls the dice again after a mouse click on a button.** It used to press that button a second time, so clicking Pass and then Space raised the bet.
- **The advisor bets the amount it names.** "Bet $10" used to put down whatever chip was selected.
- **Taking down a Don't Pass or Don't Come after its point is charged properly** in expected loss (it costs 13.9% of the bet on average, and was counted as almost free). The table also warns you first.
- **Side panel tabs work on phones and tablets**; the header used to cover them.
- The ON puck and Place chips no longer hide the number and payout, a repeated stickman call shows again, small grey text meets AA contrast, and Analysis uses proper bet names.

### Bet sizing
- **Stacked chips are one bet.** Each chip on a spot used to be a separate bet with its own payout rounding, so three $10 chips on Place 6 won $33 instead of $35. Chips now join the bet already there, and table limits apply to the whole stack.
- **Place bets are sized to pay in full.** The chips on offer could not make $6 or $12, so a Place 6 or 8 cost 9.09% at $5 or 4.55% at $10 while the table quoted 1.52%. The chip is now rounded up to the next $6 on the 6 and 8, or $5 on the other numbers.
- **Line bets can be raised.** Pass and Don't Pass took a single chip. Both can now be built up on the come-out, and Pass can also be raised after the point (MBS 1.1.4).
- **More amounts**: $1 chips at the $10 table, smaller chips at higher stakes, and a box for any whole-dollar amount.
- **Undo and Clear** take back chips put down since the last roll. Undoing a Don't Pass does not count as removing it under MBS 3.16.1.

### Auto-roll
- **Auto-roll no longer stops when your line bet is decided.** A new Re-bet switch (on by default) puts your bets back up after each roll; taking a bet down drops it. With it off, auto-roll says it is waiting for a line bet and resumes when you make one. It also resumes after Study mode, a bet, or a dialog, all of which used to stop it for good. There is a new Fast speed.

### Added
- **Expected loss**: what the house edge predicts for the exact bets and amounts you made, next to your actual result, on the Session tab and Analysis page. Analysis also charts your net result.
- **Pass the dice** between points, and **buy back in** when you are out of chips (a rebuy is not counted as winnings).
- **Hop bets on any two-dice combination**, including 5 through 9, and **Horn High on 2, 3, 11 or 12**.
- **Lay bets can be called off** (MBS 3.4.11).

### Fixed
- **Advisor odds winnings were inverted**: $30 in odds on a 4 was described as winning $15; it wins $60, which is what the table paid.
- **Advisor advice for Don't Pass players**: it told them to hope for the point and to add Come bets. It now stays on their side, and its Lay Odds button places the full amount the table allows.
- **Advisor and Study text**: the chance of making the point is no longer called a per-roll chance, the Field's payout on 12 and its edge follow the table rules (as does the felt), the combined edge with odds reflects the table's odds limit, and the "You hit the point!" explanation appears again.
- **Same Bet** restored only the first chip of a stack.
- **Stuck shooter**: losing a Don't Pass with a Come bet still up and no money for a line bet left no way to roll. The dice are now thrown until the remaining bets are decided (MBS 3.12).
- **Chips on the table no longer show as losses** in the header and the Players tab.
- **A winning Lay bet** was taken down on a seven-out; it now stays up, as it did on a come-out 7.
- A seven-out 7 is red instead of green, the quick-bet buttons say why a bet was refused, Study mode describes Buy and Lay bets when they are selected, and the Field's numbers no longer overlap.

### Dependencies
- **Vite 8.3.8 → 8.4.4.** 8.3.8 was not affected by CVE-2026-140097 (GHSA-p4f5-76q4-ffq7).
- **TipTap packages aligned at 3.33.1.** A mismatch left `pnpm dev` stuck on the loading screen after a clean install.

### Added

- **The hub exit — a way back to the floor.** A gold **METAINCOGNITA** wordmark now sits at the far left of the top status bar on every route, linking to [metaincognita.com](https://metaincognita.com) — the floor where all nine Metaincognita games live. Until now the hub linked out to every game and not one of them linked home; a player deep in a session had no way back but the browser's back button. It is a real `<a href>`, opens in the **same tab** (an exit, not a side trip), is never hidden or gated, and **never confirms** — it destroys nothing, and the point is that you can always leave. Suite chrome, per METAINCOGNITA-GUIDELINES v1.2 §5.

### Guided tutorial
- **New to craps? Take the guided tutorial.** A button on the setup screen starts a 29-step walkthrough of one complete round. Each step explains what is happening in plain language and asks for exactly one action; the spot or button to use glows, and everything else waits. The dice are pre-arranged so every situation comes up once, in an order that builds: a come-out natural, a craps, setting a point, taking odds, a roll where nothing happens, a Come bet travelling to its number, a Place bet that pays and stays up, a one-roll Field bet, making the point, and a seven-out. Every roll still runs through the real engine and the amounts quoted come from the table rules. It can be left at any time, resumes after a reload, and hands over to normal play at the end.

### Table play
- **Centre bets are no longer held to the table minimum.** Hardways and the one-roll propositions take small units as they do in a casino — $1 at a $5 or $10 table, $5 at $25, $25 at $100, $100 at $500 — instead of the full line-bet minimum. Prop Bet Pete now plays the $9-a-roll game from the design doc ($1 on each hardway, a $4 horn, $1 any craps) rather than $90.
- **Horn, Horn High and C&E accept the chip in your hand.** These split evenly across 4, 5 and 2 numbers, so most chips were refused outright (a Horn at a $10 table only took the $100 chip). The chip is now rounded up to the next amount that divides: $10 on the Horn places $12, $3 a number.
- **Study mode explains the bets you cannot make.** Unavailable spots ignored the pointer, so the bets most worth reading about had no tooltip. They now respond in Study mode, and the tooltip gives the game's actual reason ("Must have a Pass Line bet to place Pass Odds").
- **The other players now actually bet.** The eight bot co-bettors were seated and took their turn with the dice, but never put a chip down. Each now plays its named system mechanically (Doc 04): Carl takes Pass with max odds, Debbie lays the Don't, Molly keeps Pass plus two Come points with odds, Mike doubles after every loss, Irene runs the Iron Cross, Rick regresses his 6 and 8 after the first hit, Patricia presses every win, and Pete plays hardways, horn and any craps. A bot holding the dice always covers the line bet. A new **Players** tab shows each seat's system, bankroll, profit/loss, money on the table and bankroll trend; busted bots are marked and skipped when the dice pass. Session stats, the advisor and the chips on the felt remain the hero's alone.
- **Winning Place, Buy, Lay, Hardway and Big 6/8 bets stay up.** They used to be paid and taken down, so the player had to re-bet after every hit. Now the winnings are paid and the wager keeps working until it loses or is taken down, as at a real table. (On a vig-on-bet table a Buy bet pays its vig again for the next decision.)
- **Bets can be called OFF and back ON.** The engine always supported it; there was no control. The Bets tab now has an ON/OFF switch on every Place, Buy, Hardway and odds bet, and an OFF bet is dimmed and labelled on the felt.
- **Buy, Lay, Come Odds and Don't Come Odds can be placed.** None of them had a working spot on the layout. A Place / Buy / Lay selector now decides what a click on a number box makes, and the odds button offers Come / Don't Come odds as well as line odds, sized to the table limit.
- **Every bet shows a chip.** Props, Horn, C&E, Hop, Buy, Lay and come-side odds were on the table but invisible. Come and Don't Come bets now move to their number box once their point is set, with their odds beside them.

### Bug Fixes
- **Odds limit could be bypassed one chip at a time**: The odds maximum was checked per chip, not per bet, so repeated clicks stacked unlimited zero-edge odds behind a line bet. The limit is now cumulative. The table maximum is likewise applied to the total riding on a bet rather than to each chip.
- **Buy bet vig was charged on the winnings, not the wager**: With vig-on-win, a winning Buy paid 5% of what it *won* (double the vig on the 4/10). It now pays 5% of the wager per MBS 3.4.10, matching vig-on-bet tables and the 1.67% house edge the advisor quotes.
- **Lay bets were free on vig-on-bet tables**: Choosing "charged on every buy" switched Lay vig off entirely, leaving a zero-edge bet. Lay vig (5% of the win, MBS 3.4.11) is now always collected.
- **No more bets while the dice are in the air**: The roll was decided before the dice animation began, and bets could still be placed or taken down during it. Betting now closes the moment the dice are thrown.
- **Table could soft-lock in the point phase**: Taking down a Don't Pass after the point left the Roll button permanently disabled ("place a line bet first") with no way to place one. A line bet is now required only of the shooter, on the come-out roll (MBS 3.7).
- **Come odds went to the wrong come point**: With several come points working, odds always attached to the first. They now go behind the first come point with room, and each come point's odds are settled with their own flat bet — a Come 6 resolving no longer sweeps the odds off the Come 8.
- **Orphaned odds**: Taking down a Don't Pass / Don't Come now brings its odds down too, instead of leaving them to resolve alone.
- **Losses displayed without their sign**: Negative amounts rendered as `$-10` (and `formatSignedCents` dropped the minus entirely). Now `-$10`.
- **Session stats**: Bets taken down without action no longer count as "wagered"; up-front Buy vig now shows in Net P&L (so P&L always equals the change in bankroll); a player with chips still on the felt is no longer flagged busted.
- **Stale roll results**: After a roll on which none of your bets resolved, the advisor and Bets tab kept showing the previous roll's wins and losses as if they had just happened. Results are now cleared on every roll.
- **Table could overlap the controls**: The layout sized the table from its width only, so on a wide, short window (most easily with the sidebar closed) the felt spilled over the dice and buttons. It now fits whichever dimension is tighter.
- **Analysis page**: Roll-distribution percentages were divided by the lifetime roll count but counted from the capped history window, so every bar shrank in long sessions. Bars can no longer overflow their track.
- **Same Bet** now restores Hop and Horn High bets with their chosen number.
- **Advisor**: "The point is now N" appears whenever a point is set (it was hidden unless set on the shooter's first roll).

### Added
- **Out-of-chips notice**: When the bankroll falls below the table minimum with nothing on the felt, the table says so and offers New Game instead of silently disabling everything.

### Security
- **Saved sessions are validated before use**: State read back from `localStorage` is now treated as untrusted input — every field is type- and range-checked and the session rebuilt from known fields only; anything malformed, hand-edited, or from an incompatible build is discarded rather than half-loaded. The "can't re-place a removed Don't bet" rule (MBS 3.16.1) now also survives a reload.

### Earlier Bug Fixes
- **Contract bet takedown**: Pass Line / Come bets could previously be removed via Take-Down mode even after a point was established. Now locked once a point is on, per MBS 3.7.
- **Working toggle honored in point phase**: Toggling a bet OFF previously had no effect once the point phase started (the toggle was inert). Bet working status is now correctly honored during point phase.
- **Seven-out returns OFF bets**: OFF Place/Buy/Hardways bets were being swept as losses on seven-out. They are now correctly returned to the player instead.
- **Horn High payout**: Was paying the doubled "high" portion regardless of which number actually rolled. Now pays the doubled unit only when the designated high number hits, and the single-unit payout otherwise.
- **C&E payout**: The payout configuration was underpaying both legs. Corrected to 7:1 on the Any Craps unit and 15:1 on the Yo unit.
- **Hop bets can win**: Hop Easy/Hop Hard bets had no assigned target number and could never resolve as a win. Added a target-number picker so hop bets place and pay against a real target.

### Accessibility
- **Keyboard-operable betting zones**: All ~40 table betting zones are reachable and actionable via keyboard (Tab, Enter/Space), with ARIA labels and visible focus rings.
- **Reduced motion support**: Dice, chip, and payout animations respect the OS-level `prefers-reduced-motion` setting.
- **Rejection toasts**: Invalid bet attempts (wrong phase, bankroll too low, etc.) now surface a toast explaining why, instead of silently failing.

### Performance
- **Rapid-mode history cap**: Per-player bankroll history is capped and localStorage writes are throttled (with a flush on navigating away), preventing slowdowns and excessive writes during rapid-fire rolling.

### Layout
- **Responsive table page**: Header and chip tray wrap instead of overflowing horizontally down to 390px-wide viewports; the stats/advisor sidebar collapses into a drawer below the `lg` breakpoint.

### Deploy & Security
- **Hardened `netlify.toml`**: Added HSTS (`Strict-Transport-Security`), `Permissions-Policy` (camera/microphone/geolocation denied), and a tightened CSP (`base-uri`, `form-action`, `frame-ancestors`, and `object-src` all locked down). Hashed `/_nuxt/*` assets are served with immutable caching. The Netlify build now runs `pnpm typecheck` before `pnpm generate`, failing the deploy on type errors.
- **Icons pinned to the local bundle**: All app icons (`@iconify-json/lucide`, `@iconify-json/simple-icons`) are bundled at build time — the app no longer depends on the Iconify API at runtime, so `connect-src` no longer needs an external allowance. Fonts remain fully self-hosted.

## [0.3.0] - 2026-04-04

### Screenshots
- **Setup and table screenshots**: Added setup screen and game table screenshots to README for a quick visual preview of the app.

### Advisor "Do This" Actions
- **Clickable advisor recommendations**: The "DO THIS →" boxes in the advisor panel are now buttons when an actionable bet is available. Click to instantly place the recommended bet.
- **Odds bets auto-max**: Clicking "DO THIS" for Pass Odds or Don't Pass Odds automatically places the maximum allowed odds bet.
- **Regular bets use selected chip**: All other advisor bets place at the currently selected chip denomination.
- **Study mode blocks actions**: Advisor buttons are disabled during study mode.

### Game Engine Fixes (Critical + High)
- **Come Odds orphan fix**: OFF Come/Pass Odds are now returned to the player when their parent bet is resolved while odds are not working (e.g., come-out 7 with established Come bet)
- **Seven-out sweep**: OFF Place/Buy/Hardways are swept as losses on seven-out. OFF odds are returned to player.
- **Hop bet resolution**: `hopEasy` and `hopHard` bets now resolve correctly (15:1 and 30:1 payouts)
- **C&E payout fix**: C&E is now a 2-unit bet — one unit on Any Craps (7:1), one unit on Yo (15:1). Previously overpaid by applying ratio to full amount.
- **Horn High payout fix**: Horn High is now a 5-unit bet (2 units on the high number, 1 each on others). Previously used 4-unit Horn math.
- **Don't Pass/Don't Come Odds max**: Lay odds now enforced — sized so payout doesn't exceed the equivalent pass odds max.
- **dontPassOdds always working**: Can no longer be toggled off (was missing from the always-working check in `toggleBetWorking`).
- **C&E/Horn High divisibility**: C&E requires divisible-by-2, Horn High requires divisible-by-5.

### Study Mode
- **Study Mode toggle**: New "Study" button in header pauses the game and lets you hover over any zone for a detailed explanation.
- **Context-aware tooltips**: Study tooltips show bet name, house edge, full description, and current status (your bet amount, availability, why it's disabled).
- **Cursor changes to help**: Visual indicator that betting is paused while studying.
- **Auto-roll pauses**: Auto-roll stops when study mode is activated.
- **Removed browser tooltips**: Removed native SVG `<title>` elements that caused random question mark cursors.

### App Shell & Navigation
- **Top status bar**: Context-aware back button across all pages. On table page, warns before resetting session. On sub-pages, returns to previous page with game state preserved.
- **Bottom status bar**: Persistent footer with links to History, Analysis, and GitHub repository.
- **History page** (`/history`): Roll-by-roll session log with summary stats (total rolls, points made/missed, longest shooter).
- **Analysis page** (`/analysis`): Statistical dashboard with P&L overview, roll distribution chart (actual vs. expected), and per-bet-type performance table.
- **Default layout**: All pages wrapped in consistent layout with top/bottom bars. Game state auto-saves on navigation.
- **Session indicator**: Pulsing green dot in top bar shows when an active session exists while browsing sub-pages.

### Polish & DX
- **Hero image**: SVG + PNG hero banner for README with dice, chips, advisor panel, session stats, and casino aesthetic
- **SPA loading screen**: Dark-themed loading template with animated dice and gold progress bar (eliminates white flash on load)
- **Cache clean script**: `pnpm clean` removes `.nuxt` and `node_modules/.vite` for stale dependency issues
- **README hero**: Hero image added to top of README
- **Simulation disclaimer**: README now explicitly states this is a single-player simulation with no real money or gambling

## [0.2.0] - 2026-04-04

### Phase 3 — Game Loop & Hero Interaction
- **Same Bet button**: Re-places the hero's previous bet configuration after a roll resolves. Skips bets invalid for the current phase.
- **Auto-roll mode**: Toggle with configurable speed (1s, 2s, 3s, 5s). Countdown progress bar shows time to next roll. Pauses when hero interacts with the table.
- **Rapid play mode**: Toggle that skips dice animation for faster rolls (~50ms per roll vs 800ms).
- **Payout animations**: Floating +$X (green) and -$X (red) text rises from the table after each roll, staggered for multiple bets.
- **Take-down mode**: Toggle that lets you click any removable bet to remove it. Contract bets (Pass/Come with point) stay locked.
- **Keyboard shortcut**: Spacebar to roll dice.
- **Shooter rotation**: Shows current shooter name in header. Roll button label changes from "Shoot" (hero is shooter) to "Roll" (bot is shooter).
- **Auto-roll countdown bar**: Green progress bar below table shows time until next auto-roll.
- **Same Bet tracks full config**: Saves all active bet types and amounts before each roll for accurate re-placement.

## [0.1.0] - 2026-04-04

### Phase 1 — Visual Foundation
- Interactive SVG craps table with all 44 betting zones and semantic IDs
- Tooltips on every zone explaining the bet, house edge, and availability
- Pointer cursor on available zones, not-allowed cursor on disabled zones
- 3D-style dice with shake animation and pip display
- Chip tray with denomination selection ($5, $10, $25, $100)
- Chip placement on table zones with bet amount display
- ON/OFF puck with correct positioning for all 6 point numbers
- Setup page with hero config, 5 stake levels, configurable table rules, and 0-7 bot selection
- Casino-dark aesthetic with emerald felt, gold accents, dark mode default
- Responsive layout with collapsible stats sidebar
- Light/dark mode support (table felt stays emerald in both modes)
- Stickman call announcements with color-coded floating banner

### Phase 2 — Dice Engine & Bet Resolution
- Complete dice engine with Math.random() uniform [1,6] generation
- Integer-cent arithmetic for all money (prevents floating-point payout errors)
- Full bet resolution engine covering all 44 bet types
- Game state machine: COME_OUT → POINT_PHASE → RESOLVING → SEVEN_OUT → SHOOTER_CHANGE
- Seven-out cascade: all bets resolve correctly in a single cascade (pending Come bets WIN on 7)
- Payout calculator with configurable rounding (dollar, quarter, exact — all Math.floor)
- Vig calculation for Buy/Lay bets (on-bet or on-win, configurable)
- Bet validation: timing, sizing, bankroll, odds constraints, Don't bet removal (MBS 3.16.1)
- Buy bet vig refund on takedown before next roll (MBS 3.4.10.1)
- Working/not-working rules per MBS 3.17 (Place/Buy/Hardways OFF on come-out by default)
- Lay bets always working including come-out (MBS 3.4.11)
- Statistical validation test suite: chi-squared dice uniformity, house edge convergence, payout precision, come bet lifecycle, seven-out cascade (63 tests, all passing)

### Advisor & Stats Panel
- Real-time teaching advisor with beginner-friendly explanations
- Separate "Action" (what to do), "DO THIS →" (where to click), and "Detail" (why) sections
- Post-roll result analysis explaining what happened and why in plain English
- All available bets ranked best → worst with house edge, payout, rating, and board location
- Color-coded ratings: ★ BEST (green), ✓ GOOD (blue), ○ OK (neutral), ⚠ POOR (amber), ✗ AVOID (red)
- Sucker bet warnings with concrete math (e.g., "Big 6 costs 6× more than Place 6")
- Bet sizing tips (Place 6/8 in multiples of $6, etc.)
- Gambler's fallacy guard ("dice have no memory")
- Session stats: rolls, P&L, wagered, points made, roll distribution chart, last 20 rolls
- Per-bet-type performance tracking (W/L/P, net P&L, total wagered)

### Game Controls
- Roll requires Pass Line or Don't Pass bet (MBS Rule 3.7)
- Quick-bet buttons: Pass Line, Come, Place 6, Place 8, Max Odds
- Visible clickable Odds zone on table with pulsing dashed border when available
- Context-aware button states with tooltips explaining why buttons are disabled
- New Game confirmation modal (Nuxt UI v4 UModal with title/description/footer slots)

### Infrastructure
- Nuxt 4 SPA mode (ssr: false) with Pinia state management
- Nuxt UI v4 component library
- Vitest test suite (63 unit tests, 100% coverage on engine)
- TypeScript strict mode (zero type errors)
- Netlify deployment config with CSP headers
- localStorage session persistence with graceful corruption handling
- MIT License
- pnpm package manager
- Node 22.22.0 (.nvmrc)
