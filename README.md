
# WhatToEat

WhatToEat helps answer two questions: **what is nearby, and how do I choose?** Discover searches for nearby food places; Decide turns a shortlist, or a list you enter yourself, into one choice.

The project is built around a common meal-time problem: finding options is only half the work when several places sound good.

## Features

- **Discover:** Search around a selected Singapore location or your current location. Choose a search radius and filter results by restaurants, cafes, fast food, food courts, or hawker centres.
- **List and map:** Browse results as cards or on a Leaflet map. Selecting a card highlights its map marker; selecting a marker can take you back to its card on mobile.
- **Shortlist:** Save places across searches and remove them when plans change. The shortlist is stored in browser `sessionStorage`.
- **Discover-to-Decide handoff:** Send shortlisted place names to Decide without re-entering them. Decide imports the list from a one-time `sessionStorage` handoff.
- **Quick Pick:** Randomly choose one item from a list.
- **Guided Decision:** Resolve an elimination bracket by choosing each winner yourself, or let the app resolve the matchups at random. Manual mode supports undo; random mode supports skipping animation waits and replaying the bracket.
- **Information pages:** Privacy Policy and Terms of Use are available from the shared footer.

No sign-in flow is implemented. Decide's active options and bracket live in page state and are not restored after a reload.

## How it works

1. On the home page, choose **Discover** to search or **Decide** to start with your own options.
2. In Discover, select a suggested Singapore location or grant browser location access, set a radius, and search. Typed location suggestions use OneMap; restaurant results come from OpenStreetMap data services, and hawker-centre data comes from OneMap.
3. Review results in the list or map and add places to your shortlist. The shortlist remains available across Discover searches in the same browser tab session.
4. Choose **Decide where to eat** to import the shortlisted names. Select Quick Pick or Guided Decision, then review the result.

The Discover page fetches supported categories together and applies category chips to the returned results in the browser. Provider outages can therefore produce partial results; the interface displays a notice when a source is unavailable.

## Technology

- **Next.js 16 App Router**, **React 19**, and **TypeScript**
- **CSS Modules** for page-specific styling and **Tailwind CSS 4** in the global stylesheet
- **Leaflet** and **React Leaflet** for the Discover map
- **Zod** for Discover API request validation
- **Vitest** for unit and component integration testing, with **React Testing Library** and **jsdom**
- **ESLint** for linting
- **OneMap** for Singapore location search and hawker-centre data; **OpenStreetMap** data services for other food categories and OpenStreetMap tile servers for the map

## Project structure

```text
src/
  app/                 Home, Discover, Decide, Privacy, Terms, and API routes
  components/          Shared navigation/footer and the Discover map
  lib/discover/        Providers, validation, normalisation, filtering, and search
  lib/decide/          Decision and bracket logic
  ...
docs/
  TESTING.md           Manual test cases and recorded test status
scripts/
  provider-validation/ Provider inspection and comparison utilities
public/                Static assets
```

## Setup

### Requirements

- Node.js **20.9.0 or later** (the installed Next.js version's minimum)
- npm
- OneMap credentials to use typed location search and OneMap-backed results

Install the locked dependencies:

```bash
npm ci
```

### Environment variables

Create `.env.local` in the repository root for OneMap-backed Discover features:

```dotenv
ONEMAP_EMAIL=your-onemap-email
ONEMAP_PASSWORD=your-onemap-password
```

`OVERPASS_URL` is optional. Set it only to use a different Overpass-compatible endpoint; when unset or empty, the app uses its configured default. Do not commit credentials.

Without valid OneMap credentials, typed location suggestions and OneMap-backed hawker-centre results will be unavailable. OpenStreetMap results may still be returned when that provider is available.

## Run the application

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The main routes are `/`, `/discover`, `/decide`, `/privacy`, and `/terms`.

To run a production build locally:

```bash
npm run build
npm run start
```

## Scripts and testing

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server. |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Check TypeScript types. |
| `npm run test` | Run the Vitest test suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |
| `npm run test -- --coverage` | Run the tests and generate a coverage report. |
| `npm run build` | Create a production build. |
| `npm run start` | Serve the production build. |

### Test coverage

The automated suite contains unit tests for the core decision and restaurant discovery logic, as well as component integration tests for the Discover-to-Decide flow.

Unit tests cover:

- Bracket creation, match resolution, and winner selection.
- Restaurant normalisation and validation.
- Duplicate detection and merging.
- Distance calculations and category filtering.
- Restaurant discovery and provider failure handling.

Seven component integration tests currently cover:

- Restoring the Discover shortlist from `sessionStorage`.
- Adding and removing shortlist entries and checking that storage is updated.
- Writing the Discover shortlist to the one-time Decide handoff payload.
- Importing options in Decide and removing the one-time payload.
- Ignoring imported names that are duplicates, regardless of letter case.
- Adding manual options alongside imported options.

These are component integration tests run with React Testing Library and jsdom. They do not exercise a real browser navigation or replace browser-level end-to-end testing. In particular, the Discover handoff test checks that the payload is written; it does not verify the subsequent page navigation.

The following coverage figures were recorded for the unit-test suite before the component integration tests were added:

| Metric | Coverage |
| --- | ---: |
| Statements | 98.96% |
| Branches | 94.5% |
| Functions | 100% |
| Lines | 98.9% |

Treat these as the recorded unit-test baseline, not as a fresh coverage report for the expanded suite. Coverage may change as the project develops.

### Continuous integration

GitHub Actions runs the project checks automatically, including dependency installation, linting, type checking, tests, and a production build.

The automated tests use mocked providers, so CI does not require live OneMap or OpenStreetMap API requests.

For the manual regression checklist and the distinction between automated and historical manual test results, see [`docs/TESTING.md`](docs/TESTING.md).

## Known limitations

- Typed location search and OneMap's hawker-centre dataset are Singapore-specific.
- Restaurant coverage, map details, and service availability depend on third-party data providers. Confirm important details with the restaurant.
- Discover returns a maximum of 50 results per search.
- The shortlist uses browser `sessionStorage`; Decide's options and active decision are in-memory and reset when the page is reloaded.
- Map tiles are requested by the browser from OpenStreetMap tile servers. Location and search information is sent to the providers needed for the selected Discover features; see the [Privacy Policy](/privacy).
- Automated unit and component integration tests cover core logic and selected Discover-to-Decide interactions. Browser-level end-to-end, accessibility, and cross-browser test results are not currently documented.

## Possible next steps

- Add browser-level tests for the main Discover-to-Decide journey.
- Verify keyboard, screen-reader, and reduced-motion behaviour across the interactive pages.
- Decide whether Decide options should be restorable after leaving or reloading the page.
- Add repeatable checks for provider outages, incomplete results, and location-permission failures.
