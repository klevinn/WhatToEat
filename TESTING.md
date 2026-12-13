# Testing Documentation

## 1. Overview

This document outlines the testing process for WhatToEat, a restaurant discovery and decision-making application.

Testing focuses on verifying the application's core functionality, user interactions, integration between features, and responsive behaviour.

The primary objective is to ensure that users can discover restaurants, maintain a shortlist, and use the decision-making tools without losing their selections or encountering unexpected behaviour.

## 2. Testing Approach

Testing was primarily conducted through manual functional testing and production build verification.

| Testing Type | Purpose |
|---|---|
| Functional Testing | Verify that individual features work as intended. |
| Integration Testing | Verify that Discover and Decide work together correctly. |
| UI Testing | Check layouts, interactions, and visual consistency. |
| Responsive Testing | Verify usability across desktop and mobile layouts. |
| Build Verification | Ensure the application compiles successfully for production. |

## 3. Functional Testing

### 3.1 Discover

The Discover page allows users to search for restaurants and interact with the results through a map and list interface.

| Test Case | Expected Behaviour | Status |
|---|---|---|
| Search for restaurants | Relevant restaurant results are displayed. | Tested |
| Select a restaurant | The corresponding restaurant is selected on the map/list. | Tested |
| Change search location | New search results are displayed. | Tested |
| Add restaurant to shortlist | Restaurant is added to the shortlist. | Tested |
| Add an already shortlisted restaurant | Existing shortlist entry is not duplicated. | Tested |
| Remove restaurant from shortlist | Selected restaurant is removed. | Tested |

### 3.2 Shortlist Persistence

The shortlist is designed to persist throughout the current browser tab session.

It uses browser `sessionStorage` to maintain selections across page navigation and refreshes.

| Test Case | Expected Behaviour | Status |
|---|---|---|
| Add restaurants to shortlist | Restaurants are stored in the shortlist. | Tested |
| Perform another search | Existing shortlist entries remain. | Pending final QA |
| Navigate away from Discover | Shortlist remains available in the session. | Pending final QA |
| Return to Discover | Previously shortlisted restaurants are restored. | Pending final QA |
| Refresh Discover | Shortlist is restored from session storage. | Pending final QA |
| Remove an older shortlisted restaurant | The selected entry is removed successfully. | Tested |

**Persistence limitation:** Shortlist data is session-based rather than permanent. It is not intended to remain available indefinitely after the browser session ends.

### 3.3 Decide

The Decide page provides two decision-making methods: Quick Pick and Guided Decision.

#### Quick Pick

| Test Case | Expected Behaviour | Status |
|---|---|---|
| Start Quick Pick with one option | A winner is selected. | Tested |
| Start Quick Pick with multiple options | One option is randomly selected. | Tested |
| Pick again | A new random selection is performed. | Tested |

#### Guided Decision

| Test Case | Expected Behaviour | Status |
|---|---|---|
| Start a manual bracket | Matchups are generated. | Tested |
| Select a matchup winner | Selected option advances. | Tested |
| Complete the bracket | A final winner is displayed. | Tested |
| Start a random bracket | Matchups resolve automatically. | Tested |
| Use an odd number of options | Byes are handled correctly. | Tested |
| Undo a previous decision | Previous bracket state is restored. | Tested |
| Replay a random bracket | A new random bracket is generated. | Tested |
| Skip random animations | Remaining matchups resolve without waiting for animations. | Tested |
| Use the bracket on mobile | Matchups are presented in a mobile-friendly layout. | Tested |

## 4. Integration Testing

A key part of WhatToEat is the integration between Discover and Decide.

Users should be able to discover restaurants, shortlist their preferred options, and transfer them into the decision-making interface.

| Test Case | Expected Behaviour | Status |
|---|---|---|
| Send shortlist to Decide | Shortlisted restaurants appear as decision options. | Tested |
| Import multiple restaurants | All valid shortlisted restaurants are imported. | Tested |
| Use imported options in Quick Pick | Imported restaurants can be selected. | Tested |
| Use imported options in Guided Decision | Imported restaurants can enter a bracket. | Tested |
| Add options manually after importing | Additional options can be added. | Tested |
| Remove imported options | Imported options can be removed individually. | Tested |
| Return to Discover | Original shortlist remains available. | Pending final QA |

The integration uses browser session storage to transfer the shortlist between pages.

This keeps the two features loosely coupled while allowing them to share restaurant selections.

## 5. Responsive and UI Testing

The application was reviewed across desktop and mobile layouts.

Areas considered during testing:

- Responsive navigation and page layouts.
- Restaurant map and list presentation.
- Shortlist visibility and interaction.
- Decision bracket layout.
- Mobile matchup navigation.
- Button and input accessibility.
- Visual consistency across Discover and Decide.

**Observed result:** The responsive layouts for the tested Discover and Decide experiences were satisfactory.

## 6. Build Verification

A production build was executed using:

```bash
npm run build
```

**Observed result:** The production build completed successfully during development.

This verifies that the application can compile for production, but does not independently guarantee that every runtime interaction works correctly.

## 7. Known Limitations and Future Testing

The following areas should receive additional attention before considering the application fully production-ready:

- Complete the remaining shortlist persistence checks.
- Verify map lifecycle behaviour when navigating repeatedly between pages.
- Test loading and error states.
- Test malformed or invalid imported session data.
- Review accessibility and keyboard navigation.
- Perform additional browser compatibility testing.
- Verify behaviour in the deployed production environment.

## 8. Conclusion

Testing has verified the main functionality of WhatToEat, including restaurant discovery, shortlist management, decision-making workflows, bracket progression, and the Discover-to-Decide integration.

The application has also passed production build verification.

Further testing will focus on persistence edge cases, map lifecycle behaviour, accessibility, and deployment-specific issues.

This testing process helps ensure that WhatToEat is not only functional in isolation, but also provides a coherent experience across its main features.

---

**Document status:** Development testing documentation  
**Last updated:** 13 December 2026