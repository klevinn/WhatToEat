# Testing

This document is the manual regression checklist for WhatToEat. The repository has no automated application test suite or `test` npm script. Available checks are `npm run lint` and `npm run build`.

## Status and evidence

The previous version of this document said functional testing was performed and recorded individual cases as **Tested** or **Passed**. Those cases are retained here as **Passed** based on that existing written record. The previous document also recorded a successful production build. These are historical claims: no test logs, screenshots, browser versions, or execution dates were supplied, and this documentation update did not rerun those checks.

Checks without a prior recorded result are **Not Tested**. A **Blocked** status means a required test target or prerequisite is not currently documented or available.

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

No previous test case was removed. The prior document said to “complete the remaining shortlist persistence checks” even though its table recorded navigation and refresh restoration as Passed. That conflicting note is replaced with SHL-007, a specific storage-availability check that has not been tested.

The current Privacy Policy says shortlist and decision-flow information is stored in session storage. In the implementation, the Discover shortlist is stored there and the Discover-to-Decide handoff is a one-time payload; Decide's active options and bracket are held in page state and are not restored on reload. Review the policy wording before relying on it as a precise description of Decide persistence.

No obsolete test cases were identified. The Passed records above remain historical and should be rerun when a supported test environment and evidence-capture process are available.

**Document reviewed:** 15 December 2026
