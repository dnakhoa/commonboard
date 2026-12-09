# CommonBoard

**A task board for every team, not just engineers.**

Use it as it comes, vibe-code on top of it, or engineer it into something of your own.
CommonBoard is the baseline that is right to build on.

> **Status: early.** You can sign in with a magic link, make boards, add cards and drag them
> between columns with undo. The rest of the first release is being built; see
> [Roadmap](#roadmap).

---

## Why

Most teams still hand out and track work in one of four ways:

- **A spreadsheet.** Everyone can open it, nobody knows which row is current, and history is
  whatever someone remembered to type.
- **A vibe-coded app.** Quick to make, but built on guesses about how tracking work should behave,
  so it breaks the first time a real team uses it.
- **A tool built for software teams.** Powerful, full of sprints, tickets and jargon, and hard
  going for the rest of the company.
- **A friendly all-rounder.** Pleasant to use, until you need it to work the way your team does
  and it won't bend.

CommonBoard sits in the gap. It is plain enough for anyone to pick up on day one, and its
foundations (the data model, the rules about how a card moves, what the board shows and refuses
to show) are designed properly, so whatever you build on top stands on solid ground.

## Who it is for

- **Teams outside tech:** operations, marketing, HR, finance, agencies, studios, schools. Anyone
  who has outgrown a spreadsheet.
- **People who vibe-code their own tools:** start from a board that already behaves correctly,
  and spend your prompts on what is special about your team.
- **Engineers:** a clean, documented Postgres schema and a typed Next.js app you can fork and
  extend without fighting it.

## Principles

These decide every feature, and settle any question the code leaves open.

1. **The column is the status.** A card is open, done or set aside because of the column it is
   in. There is no second status field that can disagree.
2. **No figure describes a person.** The board counts cards, columns and sprints, never people.
   No leaderboards, no per-person velocity, no workload bars. It is a tool for the work, not for
   watching the workers.
3. **A number must earn its place.** If nobody would act differently because of a figure, it is
   not shown.
4. **Inform, never enforce.** Limits and late dates warn; nothing stops a person doing what they
   decided.
5. **Nothing is hidden away.** Long columns get clear section labels instead of "show more"
   buttons. Every field on a card is visible or one click away.
6. **One card design everywhere.** Every view draws the same card; views differ in what they
   include, never in how a card looks.
7. **A failure is not an empty board.** "Nothing here" and "we could not load this" always look
   different.
8. **Every view is a link.** Filters, grouping, sort and the open card live in the address bar,
   so you can share exactly what you see.

## Roadmap

### First release

- [ ] Boards, columns and cards; archive instead of delete
- [ ] **Your own columns:** add, rename and reorder them, each with a type (to do, doing,
      waiting, done, set aside) so reports still understand them
- [ ] Board view with drag and drop, reorder and undo
- [ ] Card panel that saves as you type, with a full activity history
- [ ] Search and filters, kept in the link
- [ ] List view over the same cards
- [ ] Members and permissions: admin, member, read-only guest

### Next

- [ ] **Custom fields:** text, number, date, choice and person, on any board
- [ ] Group by and sort by any field
- [ ] Comments, mentions and notifications
- [ ] Features (groups of related cards), optional effort estimates and subtasks
- [ ] Sprints, for the teams that want them (optional, never required)
- [ ] Calendar view
- [ ] Command palette and keyboard shortcuts; a one-column phone layout

### Later

- [ ] A CLI and an MCP server, so AI agents can read and update the board
- [ ] Import from spreadsheets and CSV
- [ ] Saved views, card templates, repeating cards
- [ ] Integrations: team chat, email, code hosting

## Building on CommonBoard

CommonBoard is meant to be extended. The parts you will touch first:

| You want to… | Start with… |
|---|---|
| Change how the board looks | the card and column components in `src/` |
| Track something new on every card | a custom field (no code), or a column in the schema |
| Add a workflow step | a new column with the right column type |
| Let an AI agent work the board | the CLI / MCP server *(planned)* |

A card's history is recorded by the database itself, not by the app, so it stays correct whether
a change comes from the UI, a script or an agent. Today that covers creating and moving cards;
edits, archiving and restoring join it as they arrive.

## Tech stack

- [Next.js](https://nextjs.org) (App Router) with TypeScript
- [Tailwind CSS](https://tailwindcss.com)
- [Supabase](https://supabase.com): Postgres, auth, row-level security and realtime
- [Vitest](https://vitest.dev) for unit and database tests

## Getting started

Requires Node.js 22.12 or later, Docker, and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

```bash
git clone https://github.com/dnakhoa/commonboard.git
cd commonboard
npm install                  # also installs the pre-push hook
supabase start               # local Supabase in Docker, with the migrations applied
cp .env.example .env.local   # the local stack's URL and publishable key
npm run dev
```

Then open <http://localhost:3000> and sign in with any email address. The sign-in link lands in
the local mail catcher at <http://127.0.0.1:54324>.

Checks:

```bash
npm run lint
npm run typecheck
npm test                     # unit tests
npm run test:db              # database tests, against the local stack
supabase db reset            # re-apply the migrations after changing them
npm run db:types             # regenerate the database types after changing the schema
```

### Invite-only sites

A site is open by default: anyone signs in with their email, and the first sign-in makes their
account. To run one where you choose who gets in:

1. In the Supabase project, switch off new sign-ups (Authentication, "Allow new users to sign
   up"). This is the lock: the app's publishable key is public, so the app alone can't be it.
2. Set `ASK_FOR_ACCESS_URL` to where people should ask you (an `https://` or `mailto:` address)
   and deploy again. The landing page then offers "Ask for access" in place of "Get started",
   and the sign-in form tells an email with no account that the site is invite-only.
3. To let someone in, add their email as a user in the Supabase project. They then sign in like
   everyone else, with the emailed link or code.

People who already have an account keep signing in as before.

## Contributing

CommonBoard is early and built in the open. Issues and ideas are welcome, and so are forks that
take it somewhere of your own.

## License

[MIT](LICENSE). Fork it, change it and build on it; keep the copyright notice.
