# WhatToEat

WhatToEat helps answer two related questions: **what is nearby, and where should we actually go?** Discover is for finding places to eat; Decide is for turning a list of possibilities into a choice.

Restaurant discovery alone does not always solve the last-mile problem: people can have several plausible options and still struggle to choose. Decide addresses that moment with two different levels of commitment: a one-step random pick or a guided elimination bracket.

## My Stand out Feature: Decide

Decide is a client-side feature for choosing from a user's own list of places. Add options, choose a decision method, and get to one result. It does not fetch restaurant data or require an account.

### Options and decision methods

- **Add and remove options.** Input is trimmed, empty values are ignored, and duplicates are prevented without regard to letter case. Each option is limited to 80 characters. There is no separate maximum option count.
- **Quick Pick.** Selects one item at random from the list and presents it as the result. Users can pick again without rebuilding their list.
- **Guided Decision — Manual.** Presents one matchup at a time; the user selects which option advances. An Undo action restores the previous bracket state.
- **Guided Decision — Random.** Resolves each eligible matchup automatically, showing the active matchup and winner as it proceeds. The user can skip the animation delays or replay the bracket with a newly generated draw.

Guided Decision requires at least two options; Quick Pick requires one. The setup, bracket, and result stages keep list editing and method selection separate from making and reviewing a decision. Exiting a bracket returns to setup and preserves the option list.

### How it is implemented

The feature lives in [`src/app/decide/page.tsx`](src/app/decide/page.tsx) as a React client page, with its presentation rules in [`src/app/decide/decide.module.css`](src/app/decide/decide.module.css). There is no separate Decide API or persistence layer.

Options are represented as `{ id, name }` values. IDs are generated with `crypto.randomUUID()`, so duplicate names remain distinct records only if they pass the case-insensitive name check.

The bracket is stored as rounds of matches. A match tracks two participant slots, its winner and loser, and a `pending`, `complete`, or `bye` status. Later rounds begin with empty participant slots:

```text
BracketRound[]
  └─ matches[]
       ├─ participantA / participantB
       ├─ winner / loser
       └─ status: pending | complete | bye
```

`createBracket` shuffles the options, calculates the next power-of-two bracket size, and derives the number of byes. It builds first-round matchups and placeholder matches for later rounds. Bye winners are placed into their next-round slots immediately. Matchups and participant sides are shuffled as well, so the input order does not determine the bracket layout.

`findNextMatch` scans rounds in order for a pending match with two participants. `resolveMatch` copies the rounds and matches, records the winner and loser, marks the match complete, and places the winner into the corresponding slot in the next round. The final match winner is the champion. Completed matches are counted separately from byes to calculate progress.

Manual and random mode share this bracket representation and match-resolution function. Manual mode resolves one match in response to a user choice and stores the prior rounds in a history stack; Undo restores the latest snapshot. Random mode runs the same resolution step in a loop, choosing one of the two participants with `Math.random()`. After all matches have resolved, the result stage shows the champion. Replay calls bracket generation again, producing a fresh shuffle and new random outcomes.

The random loop uses short waits to reveal each active matchup and winner. A skip flag bypasses animation waits as the loop proceeds; if a wait is already underway, it finishes before the next step checks the flag. A run ID is checked before and after those waits and before finalizing. Exiting increments the ID, invalidating an older run so it cannot update the new setup session.

React state holds the option list, selected method and bracket mode, current stage, rounds, manual undo history, and animation status. This keeps the current decision session in the page; a reload does not restore it.

### Engineering considerations

- **Uneven bracket sizes:** Padding to a power of two gives every round a predictable shape. Byes are represented as first-round matches with a single participant and are advanced before users begin choosing.
- **Consistent progression:** Manual and random modes use the same `resolveMatch` path, so winner recording and next-round slot assignment stay aligned.
- **Undo without mutating earlier state:** Resolution copies the round and match arrays before updating a result. Manual mode retains those prior round snapshots for one-step-at-a-time undo, including undoing the final decision.
- **Async session changes:** Random resolution checks a run ID around waits. Exiting invalidates the run before resetting the visible state, preventing an old loop from writing results into a new setup.
- **Animation versus completion:** Skipping bypasses subsequent reveal waits but does not interrupt a timeout already in progress. This keeps the resolution loop sequential while allowing users to move through the remaining bracket faster.

This feature illustrates why interactive UI state benefits from an explicit data model: the same matchup needs to be represented consistently in the active view, bracket overview, progress count, and final result.

### Possible next steps

Possible future work—not implemented—could include a Discover-to-Decide handoff, saved decision history, other decision mechanisms, or richer restaurant filters. Each would need its own product and state-persistence decisions.

## Technical stack

| Technology | Use in this project |
| --- | --- |
| Next.js 16 App Router | Application routes, including `/decide` and the separate Discover routes/API. |
| React 19 | Client-side interactive views and state. Decide is a client component. |
| TypeScript | Types for Decide options, stages, match statuses, rounds, and active matchups. |
| CSS Modules | Scoped Decide page styling and responsive layouts. |
| Tailwind CSS 4 | Imported by the shared global stylesheet; Decide's page-specific layout is implemented with its CSS Module. |

Decide does not depend on additional third-party runtime libraries. Other dependencies in `package.json`, such as Leaflet and Zod, are used by other parts of the application rather than this feature.

## Getting started

### Prerequisites

- Node.js compatible with the installed Next.js version.
- npm.

### Install and run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), then visit `/decide`.

Decide itself requires no environment variables. The separate Discover feature uses `ONEMAP_EMAIL` and `ONEMAP_PASSWORD` for OneMap authentication. `OVERPASS_URL` can optionally override the Overpass endpoint; otherwise the application uses its configured default. Put any needed values in a local `.env.local` file and do not commit credentials.

### Available npm scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server. |
| `npm run lint` | Run ESLint. |
| `npm run build` | Create a production build. |
| `npm run start` | Start the production server after building. |

## Learning more

- [Next.js documentation](https://nextjs.org/docs)
- [React documentation](https://react.dev/learn)
