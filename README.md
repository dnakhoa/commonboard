# CommonBoard

Jira is a pain, so I made my own task board.

You make a board, name the columns your way, add cards and drag them along. Home is for today:
pick three things, push the rest to this evening or someday, and close the day when you're done.

It's the board I plan my own days on. The code is MIT licensed, so fork it and change whatever
you like.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/home-dark.jpg">
  <img src="docs/images/home.jpg" alt="CommonBoard's Home page: a pixel-art garden over My Day, This evening, Someday, the week and your boards">
</picture>

- **Site:** <https://commonboard-pi.vercel.app>. It's invite-only for now.
  [Message me](https://www.linkedin.com/in/kay-doan) if you'd like in.
- **Run your own:** see [Getting started](#getting-started).

## Why I made it

The tools built for software teams come with sprints, ticket types and pages of settings. That's
fine for engineers and tiring for everyone else. A spreadsheet is easy to start, and a month
later nobody knows which row is current. The friendlier tools are nice until you want them to
work your way.

I wanted something a person in ops, marketing or HR could open and use without a tour, and that
I could change myself when it didn't fit. So it's a simple board on top, with the boring parts
done carefully underneath: how a card moves, what counts as done, and what the board never shows.

## What works today

- Sign in by email, with a link or a 6-digit code. There are no passwords.
- Boards with your own columns. Each column has a type (to do, doing, waiting, done, set aside),
  so the app knows what "done" means whatever you call it.
- Cards with a due date, notes, a checklist, links and files, and a history of where they've been.
- Giving a card to someone on the board. What is yours shows on your Home.
- Comments on a card, with replies and @mentions. A mention or a card given to you arrives as a
  letter in the garden on Home, and opening the card reads it.
- Labels on cards.
- Custom fields a board tracks on its cards: text, number, date, choice, person, link or checkbox.
- Starting points for a new board, some with fields and first cards: a reading list, a project,
  hiring, someone new starting, a payroll month.
- Start a board from a spreadsheet: choose an Excel or CSV file, drop it or paste the cells, check
  what each column becomes, then make the board.
- Paste a list where you add a card, on a board or on Home, and each line becomes a card.
- Card templates: what a kind of card starts with, picked as you add one. Save a good card as a
  template, or make a copy of it.
- Move a card to another board, seeing first where it lands, what stays behind and who will see it.
- Bring cards into a board you already have from a spreadsheet: its columns, fields and people are
  matched by name, rows already there are left out, and you check it all before anything is added.
- Download a board as a spreadsheet.
- A shared board says how many cards others changed while you were away, and lists it all if you ask.
- Copy where a board stands as text, for a message or an email: done this week, in hand, next.
- Print a board, its timeline, one open card, the calendar or your list: only what you would read,
  in ink on white, whatever theme you use.
- A View menu: show only your own cards, what is late or due this week, or some labels; group cards
  by who has them or by a field; sort by a date or a number. The link carries it all, and you can
  keep a view under a name.
- Archive a card or a whole board, and restore it later.
- A card limit on any column, shown as a warning when the column goes over.
- Drag and drop, with undo, on the board and from day to day on the calendar, with a mouse or a
  finger. Select several cards with Shift-click or X to move, label, date or archive them together.
- What an agent changes while a board is open says so on the card, with undo for a move.
- Board, List, Calendar and Timeline views of the same cards.
- Home: My Day, This evening, Someday, and Close the day, which copies as text for a message. If you
  skip closing a day, Home offers that day's unfinished picks back for a week: bring them to today,
  send them to Someday or let them go.
- A garden on Home that follows the season where you are, with visitors and a little weather.
- Cards that repeat every day, weekday or week, or come back a set number of days after you finish
  them.
- A quick add that reads whole phrases: "put the bins out every friday #home" makes a card on that
  board, due on Friday, and due again each Friday after it's done.
- A focus room: one card, 25 minutes, and the sounds of a garden if you want them.
- Search that finds cards and boards, and does things to them: type "movers done", "carpet friday"
  or "lease my day". Whatever you type can also become a card.
- Keyboard shortcuts, listed when you press ?, and ⌘Z or Ctrl Z to undo the last thing you did.
- An open page keeps up by itself with what other people, your other screens and agents change.
- Sharing a board by email. People can edit it or only view it, see only that board, and can
  leave it. Its maker changes its columns and decides who's on it.
- A phone layout.
- An MCP server, so an AI agent such as Claude can read and work your boards as you. You allow each
  one on a page that says what it can and can't do, and disconnect it on your You page. See
  [AI agents](#ai-agents).
- Invite-only mode for a site you host yourself.

## Not built yet

- Notifications outside the app, such as email or push.
- Sprints, for teams that want them. They'll be optional.
- Integrations with chat, email and code hosting.

## Principles

These settle any argument about how a feature should behave.

1. **A card's status is the column it's in.** There is no separate status field to get out of
   sync.
2. **Nothing on the board measures a person.** It counts cards, columns and sprints. There are no
   leaderboards, no per-person velocity and no workload bars.
3. **A number is shown only if someone would act on it.** If nobody would do anything different
   because of a figure, it stays off the screen.
4. **Limits and late dates are warnings.** Nothing stops a person doing what they decided.
5. **Nothing is tucked behind "show more".** Long columns get section labels, and every field on
   a card is visible or one click away.
6. **A card looks the same in every view.** Views change which cards and fields you see.
7. **An empty board and a failed load look different.** "Nothing here" is never shown for "we
   could not load this".
8. **What you're looking at is in the address bar.** Filters, grouping, sort and the open card
   are part of the link, so you can send someone exactly what you see.

## Changing it

| You want to… | Start with… |
|---|---|
| Change how the board looks | the card and column components in `src/` |
| Add a workflow step | a new column with the right column type |
| Track something new on one board's cards | a field, in Edit board; no code |
| Let an AI agent work the board | [AI agents](#ai-agents), then the tools in `src/mcp/` |
| Draw the garden or the icons | the text grids in `scripts/pixel-art/`, then `node scripts/pixel-art.mjs` |
| Change the weave a board colour wears | `scripts/weaves.mjs`, then run it with `node` |

A card's history is written by the database, so it stays correct whether a change comes from the
app, a script or an agent.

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
npm install
supabase start               # local Supabase in Docker, with the migrations applied
cp .env.example .env.local   # the local stack's URL and publishable key
npm run dev
```

Then open <http://localhost:3000> and sign in with any email address. The sign-in link lands in
the local mail catcher at <http://127.0.0.1:54324>.

Checks (nothing runs them on push; CI runs them on every pull request, and builds the site):

```bash
npm run lint
npm run typecheck
npm test                     # unit tests
npm run test:db              # database tests, against the local stack
supabase db reset            # re-apply the migrations after changing them
npm run db:types             # regenerate the database types after changing the schema
npm run build                # then `node scripts/function-size.mjs` says how big the functions are
```

### Hosting it on Vercel

Vercel keeps the functions of every deployment it keeps, and they count towards the plan's storage.
So `vercel.json` gives branches named `claude/*` no preview, and CI fails when the functions grow
past 4 MB. Under Settings, Build and Deployment, the Deployment Retention Policy decides how long old
deployments stay.

### AI agents

An agent works your boards as you: it sees the boards you can open and changes what you could
change, because the same database rules decide. It can't share a board, change who is on it,
archive a board or remove a column. It never deletes a card, and a move can be undone.

On a board you share, it can give a card to someone and post a comment. Both reach other people under
your name, so it is told to do them only when you ask.

To connect one to a hosted site, open You: the steps are there for Claude and Claude Code. The agent
sends you to a page on the site where you allow it, and it stays connected until you press
Disconnect. Whoever runs the site switches this on once, in the Supabase project (Authentication,
OAuth Server): turn the server on, set the authorization path to `/oauth/consent`, and allow
dynamic registration. Until then, You doesn't offer it.

An agent on your own computer can also use a saved sign-in. Sign in once, from this folder, with the
address of the site your boards are on:

```bash
npm run agent -- login --site https://your-commonboard.example
```

It emails you the usual sign-in message. Type the 6-digit code, or if your email has only a link,
copy the link without opening it and paste that. The session is kept in
`~/.config/commonboard/session.json`, readable only by you.

Then connect your agent. For Claude Code:

```bash
claude mcp add --scope user commonboard -- node "$PWD/scripts/agent.mjs"
```

For an app that takes a JSON config, such as Claude Desktop, use the full path to this folder:

```json
{
  "mcpServers": {
    "commonboard": { "command": "node", "args": ["/path/to/commonboard/scripts/agent.mjs"] }
  }
}
```

Add `serve --read-only` after the path for an agent that may look and not touch. Then ask it
things: "what's on today?", "add a card to Office move: book the movers, due Friday", "what's
waiting on someone else?". It also has ready-made requests: what's next, plan my day, look back at
the week, tidy a board, and turn notes into cards.

`npm run agent -- status` says who is signed in, and `npm run agent -- logout` signs out.

### Invite-only sites

A site is open by default: anyone signs in with their email, and the first sign-in makes their
account. To run one where you choose who gets in:

1. In the Supabase project, switch off new sign-ups (Authentication, "Allow new users to sign
   up"). This is what keeps people out. The app's publishable key is public, so the app can't do
   it alone.
2. Set `ASK_FOR_ACCESS_URL` to where people should ask you (an `https://` or `mailto:` address)
   and deploy again. The landing page then offers "Ask for access" in place of "Get started",
   and the sign-in form tells an email with no account that the site is invite-only.
3. To let someone in, add their email as a user in the Supabase project. They then sign in like
   everyone else, with the emailed link or code.

People who already have an account keep signing in as before. Sharing a board with an email that
has no account saves the invite but can't make the account: let that email in as in step 3, and
the board is theirs when they first sign in.

The emails come from the templates in `supabase/templates/`. A hosted project needs them pasted
into Authentication, Email Templates ("Magic link" and "Confirm signup"), with the subject "Your
CommonBoard sign-in link", or invites go out as plain sign-in emails.

On Supabase's free plan, connect your own email service first (Authentication, SMTP Settings, with
any SMTP provider). Without it Supabase won't let you change the templates, and its built-in
mailer only sends to members of the project's Supabase team, so nobody else gets a sign-in or
invite email.

## Contributing

It's early and a lot is missing. Open an issue, send a pull request, or fork it and go your own
way.

## License

[MIT](LICENSE). Keep the copyright notice.
