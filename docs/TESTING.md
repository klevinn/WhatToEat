# Testing

This document records the automated test suites and the manual regression checklist for WhatToEat.

The project uses Vitest for unit and component integration tests, and Playwright for browser-level end-to-end tests. The manual cases below remain separate from those automated checks.

## Status and evidence

The automated test coverage is split into three areas:

- **Unit tests:** Test individual functions and modules, including decision logic, restaurant discovery, validation, normalisation, filtering, and provider failure handling.
- **Component integration tests:** Use React Testing Library and jsdom to test component behaviour and session-storage interactions.
- **End-to-end tests:** Use Playwright to exercise application flows in a real browser, including Discover, Decide, shortlist handoffs, and frontend resilience.

The latest local verification on 26 December 2026 confirmed the following:

- ESLint passed.
- TypeScript typecheck passed.
- 198 Vitest tests passed across 16 test files.
- 54 Playwright Chromium tests passed.
- `npm run build` completed successfully.
- `npm audit --omit=dev` reported no known vulnerabilities.

The manual checklist below is separate from these automated results. Its existing **Passed** statuses are retained from previous written records. They are historical manual-test claims, not results produced by the automated suite. No test logs, screenshots, browser versions, or execution dates were supplied for those historical checks.

Checks without a prior recorded manual result remain **Not Tested**. A **Blocked** status means a required test target or prerequisite is not currently documented or available.

## Automated test suite

Run the automated checks from the repository root.

| Command | Purpose |
| --- | --- |
| `npm run test` | Run the Vitest suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |
| `npm run test -- --coverage` | Run the suite and generate a coverage report. |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Run the TypeScript type check. |
| `npm run build` | Create a production build. |
| `npx playwright install chromium` | Install the Chromium browser required by Playwright. |
| `npx playwright test` | Run the Playwright E2E suite. |
| `npx playwright show-report` | Open the Playwright HTML report when one has been generated. |

### Unit tests

Unit tests cover individual parts of the application, including:

- Decision and bracket logic.
- Restaurant discovery and provider behaviour.
- Input validation and data normalisation.
- Filtering and search-related logic.
- Provider failure handling.
- Shortlist storage validation.

The suite uses Vitest.

### Component integration tests

Seven component integration tests currently cover:

1. Discover restores the shortlist from `sessionStorage` on mount.
2. Discover adds a restaurant to the shortlist and persists the updated list.
3. Discover removes a restaurant from the shortlist and updates storage.
4. Discover writes the expected options into the one-time Decide handoff payload.
5. Decide imports the options from storage and removes the one-time payload.
6. Decide ignores duplicate imported names case-insensitively.
7. Decide allows manually added options to coexist with imported options.

The tests are located in:

- `src/app/discover/__tests__/page.test.tsx`
- `src/app/decide/__tests__/page.test.tsx`

These tests use React Testing Library and jsdom. They exercise component behaviour and session-storage interactions, but they do not run a real browser or verify browser navigation.

The Discover handoff test verifies the payload written to `sessionStorage`. It does not verify the subsequent `window.location.assign` navigation, because jsdom does not perform a real page navigation.

### Playwright end-to-end tests

Playwright tests exercise application behaviour in a browser rather than testing components in isolation.

The test files are organised by functionality:

| File | Coverage |
| --- | --- |
| `e2e/discover.pw.ts` | Discover functionality, including search results and shortlist interactions. |
| `e2e/decide.pw.ts` | Decide workflows and decision-making interactions. |
| `e2e/discover-decide.pw.ts` | Integration between Discover and Decide, including shortlist handoff and imported options. |
| `e2e/usability.pw.ts` | Navigation and usability checks, including mobile viewport behaviour. |
| `e2e/frontend-resilience.pw.ts` | Frontend resilience under storage, network, and interaction-related failure conditions. |

The Playwright suite covers areas such as:

- Direct navigation to application routes.
- Discover and Decide interactions.
- Shortlist addition and removal.
- Discover-to-Decide handoff.
- Decision workflows.
- Frontend behaviour under failure conditions.
- Mobile viewport and interaction checks.

The tests use mocked API responses where appropriate. They verify frontend behaviour without depending on live OneMap or OpenStreetMap requests. Passing these tests therefore does not establish that the external providers are currently available or that every live provider response works correctly.

### GitHub Actions

GitHub Actions runs the project's automated quality checks on pushes and pull requests.

The current workflow includes:

1. Install dependencies using `npm ci`.
2. Set up Node.js 22.
3. Install Playwright and its Chromium dependencies.
4. Run ESLint.
5. Run the TypeScript type check.
6. Run the Vitest suite.
7. Run the Playwright E2E suite.
8. Create a production build.
9. Upload Playwright reports and test results as workflow artifacts.

The tests use mocked providers and do not require live OneMap or OpenStreetMap API requests.

## Build and application startup

| ID | Prerequisite | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| BLD-001 | Node.js 20.9+ and dependencies installed | Run `npm run build`. | Next.js completes a production build without errors. | Passed — historical build success was recorded. |
| BLD-002 | Dependencies installed; OneMap credentials configured to exercise Discover | Run `npm run dev`, then open `/`, `/discover`, `/decide`, `/privacy`, and `/terms`. | The development server starts and each route renders. | Not Tested |
| BLD-003 | A successful production build; OneMap credentials for Discover checks | Run `npm run start`, then open the same routes and exercise Discover. | The production server starts and routes render without runtime errors. | Not Tested |
| BLD-004 | A deployed WhatToEat URL and any required deployment credentials | Open the deployment and repeat the main Discover and Decide flows. | The deployed app loads and its provider-backed features work. | Blocked — no deployment target is documented in this repository. |
| BLD-005 | Dependencies installed | Run `npm run lint`. | ESLint completes without errors. | Not Tested |

## Discover functionality

| ID | Prerequisite | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| DSC-001 | A selected location and available search providers | Search for nearby food places. | Matching results appear in the results list. | Passed — previously recorded as Tested. |
| DSC-002 | Search results displayed | Select a restaurant card. | The restaurant is selected and its corresponding map marker is highlighted. | Passed — previously recorded as Tested. |
| DSC-003 | A completed search | Change the selected location and search again. | Results update for the new location; the existing shortlist is retained. | Passed — previously recorded as Tested. |
| DSC-004 | Search results displayed | Toggle individual category chips on and off. | The visible list and map markers update to show only selected categories; no new search is required. | Not Tested |
| DSC-005 | A location for which no matches can be returned, or a temporarily unavailable provider | Search, then observe the result and provider notices. | The empty or partial-result state is clear and the page remains usable. | Not Tested |

## Search and location behaviour

| ID | Prerequisite | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| LOC-001 | OneMap credentials and network access | Type at least two characters of a Singapore location; select a suggestion and run a search. | Suggestions appear, the chosen location is shown, and search uses its coordinates. | Not Tested |
| LOC-002 | A browser that supports geolocation; location permission available | Select **Use my location**, allow access, then search. | The current location is selected and can be used to find nearby places. | Not Tested |
| LOC-003 | A browser that supports geolocation | Deny location permission, then select **Use my location**. | A location error is shown and the user can still select a typed location. | Not Tested |
| LOC-004 | A selected location | Repeat a search using each available radius: 500 m, 1 km, 1.5 km, 3 km, and 5 km. | Each search accepts the selected radius and returns results for that search area. | Not Tested |

## Map functionality

| ID | Prerequisite | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| MAP-001 | A search with results | Select a marker and inspect its popup and the selected state. | The selected restaurant is identified on the map and its details are available in the popup. | Not Tested |
| MAP-002 | A search with results on a narrow/mobile viewport | Open the map view, select a marker, and observe the list. | Discover returns to the list and scrolls the corresponding restaurant card into view. | Not Tested |
| MAP-003 | A search with results | Switch between List and Map at desktop and mobile widths; resize the map container. | The map remains usable, displays the result markers, and fits the available container. | Not Tested |
| MAP-004 | Application running | Navigate away from Discover and return repeatedly, then run a search and open the map. | The map initializes without lifecycle errors and displays the current results. | Not Tested |

## Shortlist persistence

The shortlist is stored in browser `sessionStorage`. These checks concern the current tab session, not permanent or cross-device storage.

| ID | Prerequisite | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| SHL-001 | A search result | Add a restaurant to the shortlist. | The place appears in the shortlist. | Passed — previously recorded as Tested. |
| SHL-002 | A restaurant is already shortlisted | Add the same restaurant again from a result card. | The shortlist contains only one entry for that restaurant. | Passed — previously recorded as Tested. |
| SHL-003 | A non-empty shortlist | Remove a shortlisted restaurant. | The selected entry disappears from the shortlist. | Passed — previously recorded as Tested. |
| SHL-004 | A non-empty shortlist and another searchable location | Run another search. | Existing shortlist entries remain available. | Passed — previously recorded as Passed. |
| SHL-005 | A non-empty shortlist | Navigate away from Discover and return in the same tab. | The shortlist is restored. | Passed — previously recorded as Passed. |
| SHL-006 | A non-empty shortlist | Refresh Discover in the same tab. | The shortlist is restored from session storage. | Passed — previously recorded as Passed. |
| SHL-007 | Browser storage controls available | Block or disable session storage, then add a place and try the Decide handoff. | Discover remains usable in memory; if the handoff cannot be saved, a clear error is shown. | Not Tested |

## Discover-to-Decide integration

| ID | Prerequisite | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| INT-001 | One or more places in the shortlist | Select **Decide where to eat**. | Decide opens with the shortlisted names in its options list. | Passed — previously recorded as Passed. |
| INT-002 | Multiple distinct places in the shortlist | Send the shortlist to Decide. | All valid shortlisted names are imported. | Passed — previously recorded as Passed. |
| INT-003 | Imported options visible in Decide | Choose Quick Pick and continue. | An imported option is selected as the result. | Passed — previously recorded as Passed. |
| INT-004 | At least two imported options visible in Decide | Choose Guided Decision and continue. | The imported options can be used in a bracket. | Passed — previously recorded as Passed. |
| INT-005 | Options imported from Discover | Add another option manually. | The new option is added alongside the imported options. | Passed — previously recorded as Passed. |
| INT-006 | Options imported from Discover | Remove one imported option. | Only that option is removed. | Passed — previously recorded as Passed. |
| INT-007 | A non-empty Discover shortlist | Send it to Decide, then navigate back to Discover. | The original Discover shortlist remains available. | Passed — previously recorded as Passed. |
| INT-008 | Browser storage controls available | Put malformed JSON or an invalid payload under the Decide handoff key, then open Decide. | Decide remains usable, ignores invalid data, and removes the one-time handoff payload. | Not Tested |

## Quick Pick

| ID | Prerequisite | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| QP-001 | Exactly one option in Decide | Select Quick Pick and continue. | The only option is shown as the result. | Passed — previously recorded as Tested. |
| QP-002 | Multiple options in Decide | Select Quick Pick and continue. | One option from the list is shown as the result. | Passed — previously recorded as Tested. |
| QP-003 | A Quick Pick result is displayed | Select **Pick again**. | Another pick is made from the current list without rebuilding it. | Passed — previously recorded as Tested. |

## Guided Decision

| ID | Prerequisite | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| GD-001 | At least two options in Decide | Select Guided Decision in Manual mode and continue. | A bracket with eligible matchups is displayed. | Passed — previously recorded as Tested. |
| GD-002 | A manual bracket is active | Select one participant in a matchup. | That option advances to the next round. | Passed — previously recorded as Tested. |
| GD-003 | A manual bracket is active | Choose winners until all matchups are resolved. | The final winner is displayed. | Passed — previously recorded as Tested. |
| GD-004 | At least two options in Decide | Select Guided Decision in Random mode and continue. | Matchups resolve automatically and a final winner is displayed. | Passed — previously recorded as Tested. |
| GD-005 | An odd number of options greater than one | Start a manual bracket and resolve its matchups. | Byes advance automatically and the bracket can be completed. | Passed — previously recorded as Tested. |
| GD-006 | At least one manual matchup has been resolved | Select Undo. | The previous bracket state is restored, including the prior matchup. | Passed — previously recorded as Tested. |
| GD-007 | A random bracket has completed | Select **Replay bracket**. | A newly generated bracket runs and produces a result. | Passed — previously recorded as Tested. |
| GD-008 | A random bracket is resolving | Select **Skip animation**. | Subsequent animation waits are skipped and the bracket completes. | Passed — previously recorded as Tested. |
| GD-009 | A bracket is active | Select **Exit**, then inspect the setup screen. | The bracket closes and the existing option list remains available to edit. | Not Tested |
| GD-010 | At least two options in Decide; mobile viewport | Complete the manual bracket and inspect matchup and result layouts. | Matchups and controls remain usable at the mobile width. | Passed — previously recorded as Tested. |

## Privacy Policy and Terms of Use

| ID | Prerequisite | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| LEG-001 | Application running | Open `/privacy` and `/terms` directly. | Both information pages render and present their respective headings and content. | Not Tested |
| LEG-002 | Application running | Use the footer links to open the Privacy Policy and Terms of Use. | Each link opens the matching page. | Not Tested |
| LEG-003 | Review the current app flows and provider integrations | Compare the Privacy Policy's location, provider, and browser-storage descriptions with current behaviour. | The policy distinguishes the session-stored Discover shortlist and one-time handoff from Decide's in-memory options and bracket. | Not Tested — source review found wording that should be clarified; see the audit note below. |

## Loading and error states

| ID | Prerequisite | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| ERR-001 | Network controls or a test setup that can make OneMap or the Discover provider unavailable | Trigger location-search or Discover failure, then observe the loading and error states and retry. | Loading ends, an understandable error or partial-results notice appears, and the page remains usable. | Not Tested |

## Responsive behaviour

| ID | Prerequisite | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| RSP-001 | Application running; desktop and mobile viewport sizes | Review the Discover and Decide layouts at both widths. | Both pages remain usable at desktop and mobile widths. | Passed — historical review recorded. |
| RSP-002 | Application running; mobile viewport | Complete the manual bracket and inspect its matchup and result controls. | The bracket controls and matchup content remain usable at the mobile width. | Passed — historical mobile-bracket check recorded. |

## Accessibility and browser compatibility

| ID | Prerequisite | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| ACC-001 | Application running | Navigate the home, Discover, and Decide interactions using only a keyboard; inspect focus, labels, and status announcements. | Interactive controls are reachable, focus is visible, and control purposes and changing states are understandable. | Not Tested |
| COMP-001 | Supported desktop and mobile browsers available | Repeat the main Discover search, map, shortlist, and Decide flows in each target browser. | Routes and core interactions behave consistently in the tested browsers. | Not Tested |

## Navigation and footer

| ID | Prerequisite | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| NAV-001 | Application running | Use the shared navigation links to open Discover and Decide, then use the wordmark to return home. | Each link opens the expected route. | Not Tested |
| NAV-002 | Application running | Use the footer links to open Discover, Decide, Privacy Policy, and Terms of Use. | Each link opens the expected route. | Not Tested |

## Historical cases and documentation audit

No previous manual test case was removed. The previous document's conflicting note about completing shortlist persistence checks was replaced with SHL-007, a specific storage-availability check that has not been tested.

The automated component integration tests cover selected shortlist persistence, add/remove behaviour, handoff payload creation, one-time import consumption, case-insensitive duplicate handling, and coexistence of imported and manual options.

The Playwright suite adds browser-level coverage for Discover, Decide, their integration, usability, and frontend resilience. These automated tests do not replace manual checks for live provider behaviour, full map interaction, keyboard accessibility, or cross-browser compatibility.

The current Privacy Policy says shortlist and decision-flow information is stored in session storage. In the implementation, the Discover shortlist is stored there and the Discover-to-Decide handoff is a one-time payload; Decide's active options and bracket are held in page state and are not restored on reload. Review the policy wording before relying on it as a precise description of Decide persistence.

The **Passed** records in the manual checklist remain historical and should be rerun when a supported test environment and evidence-capture process are available.

**Document reviewed:** 21 December 2026