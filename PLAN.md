# CommonBoard UI/UX completion plan

## Goal

Keep CommonBoard's daily-planning model and garden identity, while making the product calmer, clearer, and more useful day to day.

This plan preserves the product principles in `README.md`: column-based status, no measurements of people, actionable numbers only, warnings rather than restrictions, consistent cards across views, distinct empty and failed states, and shareable URL state.

## Work items

- [x] **1. Focus Home on today**
  - Make quick add, My Day, and the next useful action the primary content.
  - Move secondary work sections below the main plan or behind a clear **My work** section.
  - Keep calendar, board summaries, On this day, and garden content secondary.
  - Acceptance: the primary daily flow is understandable without scanning every widget; desktop and 390px layouts preserve all existing actions.

- [x] **2. Make card actions discoverable**
  - Provide a visible **Add to My Day** action instead of relying only on a hover-revealed sun icon.
  - Give move/remove actions clear labels or tooltips and preserve touch targets.
  - Acceptance: a new user can discover the main card actions without hovering or reading keyboard shortcuts.

- [x] **3. Reorder the open-card panel**
  - Put title, status, assignee, and due date first.
  - Put notes, checklist, and comments next.
  - Keep custom fields, files, repeats, and history in clearly labeled secondary sections.
  - Acceptance: the common editing flow reaches notes and comments without passing through every administrative field.

- [x] **4. Simplify board controls**
  - Keep **Add card**, **View**, and **Share** prominent.
  - Move less-used controls such as **Edit board** into an overflow menu.
  - Acceptance: the board header has one clear primary action and does not overwhelm new users.

- [x] **5. Simplify onboarding**
  - Offer one recommended starting board with sample tasks.
  - Keep additional templates and spreadsheet import as secondary options.
  - Acceptance: a new user can create a useful first board and add three cards without configuring advanced options.

- [x] **6. Calm the visual system**
  - Shorten or make collapsible the garden header so decoration does not dominate the task area.
  - Reduce competing glass layers and shadows; use one strong accent and semantic status colors.
  - Reserve pixel icons for brand and delight; use a consistent simple icon family for navigation and actions.
  - Improve metadata size/contrast and make celebrations occasional rather than universal.
  - Acceptance: the task area has clear visual priority in light and dark themes at desktop and phone widths.

- [x] **7. Add a capture inbox and better quick-add feedback**
  - Let quick capture save to an inbox without requiring an immediate board/column decision.
  - Provide triage from inbox to board or daily plan.
  - Show **Open** and **Undo** after quick capture where appropriate.
  - Acceptance: a card can be captured in one step and later routed without loss of context.

- [x] **8. Add mobile share-sheet capture**
  - Let the phone share text or a link into CommonBoard as a new card.
  - Acceptance: capture works from the phone share sheet and lands in the intended inbox/board flow.

- [x] **9. Add gentle reminders**
  - Cover due today, overdue cards, mentions, assignments, and unfinished daily plans.
  - Provide understandable reminder preferences and avoid duplicate notifications.
  - Acceptance: each covered event produces at most one actionable reminder and can be dismissed or configured.

- [x] **10. Add time estimates and a planned-time total**
  - Allow an optional estimate on a card.
  - Show the total for My Day so it can be adjusted.
  - Do not add per-person velocity, workload bars, or leaderboards.
  - Acceptance: the total helps adjust the current plan and is not presented as a measure of a person.

- [x] **11. Add one-tap Snooze**
  - Offer Tomorrow, Next week, and Someday.
  - Preserve Undo and existing due-date/repeat behavior.
  - Acceptance: a card can be snoozed from its common actions without opening every field.

- [ ] **12. Verify the complete change set**
  - Check desktop and 390px phone layouts against the approved prototype.
  - Run lint, typecheck, unit tests, and the production build; run database tests when the local Supabase stack is available.
  - Acceptance: all work items are checked, with any unavailable verification reported explicitly.

## Implementation notes

- The user authorized direct implementation after the prototype capture tools could not provide a signed-in before/after view. The prototype approval gate was skipped; no visual approval is claimed.
- Mobile share capture already existed at `/share` and in the manifest. It was extended with **Inbox** as a destination rather than replaced.
- Reminders remain in-app notifications, matching the existing notification model. No email or push delivery was added.
- The inbox, estimates, snooze, and reminder migrations were applied to the local Supabase database.

## Verification status

Passed:

- `npm test` — 89 unit test files, 1,101 tests.
- `npm run lint`.
- `npm run typecheck`.
- `npm run build` — production build includes `/inbox`.
- Database tests excluding the app-token suites — 35 files, 301 tests.
- Focused inbox/planning database tests — 2 files, 7 tests.

Still unavailable or blocked:

- Signed-in desktop and 390px browser flows were **not visually verified** in this session; the browser read/snapshot tools were unavailable.
- The full database run has six app-token test files failing before their tests execute: `src/mcp/app-in-history.db.test.ts`, `src/mcp/app-limits.db.test.ts`, `src/mcp/connect.db.test.ts`, `src/mcp/teamwork.db.test.ts`, `src/mcp/tools.db.test.ts`, and `src/server/agents.db.test.ts`. They fail at `test/db/allowed-app.ts:48` with `Failed to parse URL from undefined`; the local OpenID configuration lacks `registration_endpoint`. This is an environment/blocker report, not a claim that those suites pass.

## Process

1. Capture the real current UI at desktop width and 390px, or obtain screenshots from Khoa.
2. Read the real design tokens and sizes.
3. Build and obtain approval for the UI prototype before product code.
4. Implement the work items in priority order.
5. Verify the finished flows and report any remaining blockers.
