# WhatToEat

WhatToEat helps answer two questions: **what is nearby, and how do I choose?** Discover searches for nearby food places, while Decide turns a shortlist or a list you enter yourself into one choice.

The project is built around a common meal-time problem: finding options is only half the work when several places sound good.

## Features

- **Discover:** Search around a selected Singapore location or your current location. Choose a search radius and filter results by restaurants, cafes, fast food, food courts, or hawker centres.
- **List and map:** Browse results as cards or on a Leaflet map. Selecting a card highlights its map marker, while selecting a marker can take you back to its card on mobile.
- **Shortlist:** Save places across searches and remove them when plans change. The shortlist is stored in browser `sessionStorage`.
- **Discover-to-Decide handoff:** Send shortlisted place names to Decide without re-entering them. Decide imports the list through a one-time `sessionStorage` handoff.
- **Quick Pick:** Randomly choose one item from a list.
- **Guided Decision:** Resolve an elimination bracket by choosing each winner yourself, or let the app resolve matchups at random. Manual mode supports undo, while random mode supports skipping animation waits and replaying the bracket.
- **Information pages:** Privacy Policy and Terms of Use are available from the shared footer.

No sign-in flow is implemented. Decide's active options and bracket are stored in page state and are not restored after a reload.

## How it works

1. On the home page, choose **Discover** to search or **Decide** to start with your own options.
2. In Discover, select a suggested Singapore location or grant browser location access, set a radius, and search. Typed location suggestions use OneMap. Restaurant results come from OpenStreetMap data services, while hawker-centre data comes from OneMap.
3. Review results in the list or map and add places to your shortlist. The shortlist remains available across Discover searches in the same browser tab session.
4. Choose **Decide where to eat** to import the shortlisted names. Select Quick Pick or Guided Decision, then review the result.

The Discover page fetches supported categories together and applies category filters to the returned results in the browser. Provider outages can therefore produce partial results. The interface displays a notice when a source is unavailable.

## Technology

- **Next.js 16 App Router**, **React 19**, and **TypeScript**
- **CSS Modules** for page-specific styling and **Tailwind CSS 4** in the global stylesheet
- **Leaflet** and **React Leaflet** for the Discover map
- **Zod** for Discover API request validation
- **Upstash Redis** for API sliding-window rate limiting
- **Vitest** for unit and component integration testing
- **React Testing Library** and **jsdom** for component tests
- **Playwright** for browser-level end-to-end testing
- **ESLint** for linting
- **GitHub Actions** for continuous integration
- **OneMap** for Singapore location search and hawker-centre data
- **OpenStreetMap** data services for other food categories and OpenStreetMap tile servers for the map

## Project structure

```text
.github/
  workflows/
    ci.yml                  GitHub Actions CI workflow

docs/
  TESTING.md                Manual testing notes and regression checklist

e2e/
  decide.pw.ts              Decide browser tests
  discover.pw.ts            Discover browser tests
  discover-decide.pw.ts     Discover-to-Decide integration tests
  frontend-resilience.pw.ts Frontend resilience tests
  usability.pw.ts           Browser and usability tests

scripts/
  provider-validation/      Provider inspection and comparison scripts

src/
  app/
    api/
      discover/             Restaurant discovery API
      location-search/      Location suggestion API
    decide/                 Decide page and component tests
    discover/               Discover page and component tests
    privacy/                Privacy Policy page
    terms/                  Terms of Use page
    page.tsx                Home page
    layout.tsx              Root layout
    globals.css             Global styles

  components/
    discover/               Discover map component
    layout/                 Shared navigation and footer

  lib/
    decide/                 Decision and bracket logic
    discover/
      providers/             OneMap and OpenStreetMap providers
      schemas/               Request validation schemas
      services/               Discovery, filtering, distance,
                              normalisation and duplicate handling
      __tests__/              Discovery logic tests
      shortlist-storage.ts   Shortlist storage validation
```

## Setup

### Requirements

- Node.js 22
- npm
- OneMap credentials for typed location search and OneMap-backed results

Install the locked dependencies:

```bash
npm ci
```

### Environment variables

Create `.env.local` in the repository root:

```dotenv
ONEMAP_EMAIL=your-onemap-email
ONEMAP_PASSWORD=your-onemap-password

# One of these Upstash pairs is required by production rate limiting.
KV_REST_API_URL=your-upstash-rest-url
KV_REST_API_TOKEN=your-upstash-rest-token
```

`OVERPASS_URL` is optional. Set it only if you want to use a different Overpass-compatible endpoint. When unset or empty, the application uses its configured default.

Do not commit credentials or other environment secrets.

Without valid OneMap credentials, typed location suggestions and OneMap-backed hawker-centre results will be unavailable. OpenStreetMap results may still be returned when that provider is available.

The API routes use Upstash Redis for sliding-window rate limiting. The application supports both `KV_REST_API_*` and `UPSTASH_REDIS_REST_*` environment variable names. Redis is optional for local development, but production requests fail closed when Redis configuration or the trusted Vercel client IP is unavailable.

## Run the application

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The main routes are:

| Route | Description |
| --- | --- |
| `/` | Home page |
| `/discover` | Search for nearby food places |
| `/decide` | Choose between food options |
| `/privacy` | Privacy Policy |
| `/terms` | Terms of Use |

To create and run a production build locally:

```bash
npm run build
npm run start
```

## Testing

The project uses Vitest and React Testing Library for unit and component integration tests, and Playwright for browser-level end-to-end tests.

### Unit and component tests

Run the test suite:

```bash
npm run test
```

Run Vitest in watch mode:

```bash
npm run test:watch
```

Generate a coverage report:

```bash
npm run test -- --coverage
```

The tests cover:

- Decision bracket creation, match resolution and winner selection.
- Restaurant normalisation, validation and duplicate handling.
- Distance calculations and category filtering.
- Restaurant discovery and provider failure handling.
- API route validation and responses.
- Discover and Decide component behaviour.
- Shortlist storage validation, including malformed data and duplicate entries.

### End-to-end tests

The Playwright tests run against Chromium and use a local development server.

Install the Playwright browser if you have not already done so:

```bash
npx playwright install chromium
```

Run the complete E2E suite:

```bash
npx playwright test
```

Open the HTML report after a test run:

```bash
npx playwright show-report
```

The browser tests cover:

- Direct navigation to Discover and Decide.
- Discover search and category filtering.
- Adding and removing shortlist entries.
- Transferring shortlisted places from Discover to Decide.
- Completing the decision workflow.
- Frontend behaviour when storage or API responses are invalid or unavailable.
- Selected mobile viewport and interaction usability checks.

The E2E tests use mocked API responses where appropriate. They verify application behaviour without depending on live OneMap or OpenStreetMap responses. They do not replace testing against live third-party services.

### Code quality checks

Run the main checks locally:

```bash
npm run lint
npm run typecheck
npm run test
npx playwright test
npm run build
```

## Continuous integration

GitHub Actions runs the project checks on pushes and pull requests.

The workflow:

1. Checks out the repository.
2. Sets up Node.js 22 and installs dependencies with `npm ci`.
3. Installs the Playwright Chromium browser.
4. Runs ESLint and TypeScript checks.
5. Runs the Vitest suite.
6. Runs the Playwright E2E suite.
7. Creates a production build.
8. Uploads the Playwright report and test results as workflow artifacts.

The workflow uses mocked providers for automated tests, so CI does not require live OneMap or OpenStreetMap API requests.

## Known limitations

- Typed location search and OneMap's hawker-centre dataset are Singapore-specific.
- Restaurant coverage, map details and service availability depend on third-party data providers. Important details should be confirmed with the restaurant.
- Discover returns a maximum of 50 results per search.
- The shortlist uses browser `sessionStorage`. Decide's options and active decision are kept in page state and reset when the page is reloaded.
- Map tiles are requested by the browser from OpenStreetMap tile servers. Location and search information is sent to the providers needed for the selected Discover features. See the [Privacy Policy](/privacy).
- Automated tests cover core logic and selected browser workflows, but they do not establish live provider reliability, accessibility conformance or cross-browser compatibility.
- Production deployment requires Redis credentials and a trusted Vercel client-IP header for rate limiting to operate.
- Provider-level caches are in-process. They are reused within a running server instance but are not shared across serverless instances.
- Live provider availability, OneMap credentials and Upstash Redis behaviour should be checked against the target deployment before relying on them.

## Further improvements

- Review accessibility, including screen-reader behaviour and reduced-motion support.
- Evaluate whether Decide options should persist across page reloads.
- Add monitoring and repeatable checks for third-party provider availability.
