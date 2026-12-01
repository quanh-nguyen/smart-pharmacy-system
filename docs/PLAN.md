# Smart Pharmacy frontend audit and implementation plan

## Audit

- The checkout contains only the standalone frontend scaffold (`index.html`, `app.js`, `styles.css`) from the prior turn, plus design/integration notes. There is no package manifest, original application source, API client, backend, database schema, or pharmacy-owner UI to inspect. The repository has no commits or configured product code to compare against.
- Consequently no pre-existing component usage, search-radius/map-selection flow, authentication flow, owner registration/verification flow, conversation schema, or upload endpoint can be verified. Backend URL and API contract are outside this checkout and will not be changed or guessed.
- There is no symptom-to-medicine feature in the supplied source. The redesign will not add it; the phrase and route will be checked after implementation.
- A front-end only, dependency-free implementation is the safest concrete deliverable for this empty workspace. It renders honest disconnected/empty states and accepts a documented frontend adapter so real services can be connected without embedding invented response behavior.

## Product and design plan

Software platform connecting people with nearby pharmacies. Audience: customers looking for a pharmacy and pharmacy owners who need a direct contact channel. Main action: find a pharmacy. Locale: Vietnamese. Signature: a simple address search, an equally clear current-location action, and a list-first result view with contact actions on each pharmacy card.

Palette: frost white `#f7f9fa`, slate surface `#ecf0f2`, deep slate ink `#1f3038`, muted slate `#4c5c62`, pharmacy teal `#0d7480`, white. Typography: Be Vietnam Pro at weights 400, 500, 600, and 700, with system sans fallback. Layout: mobile-first, single-column search with labelled fields and 48px actions; pharmacy results before the secondary map surface on phones; side-by-side results and map area on wider screens. Teal is reserved for primary actions and focus. No stock pharmacy claims, fabricated locations, reviews, availability or contacts.

```text
┌ brand + nav ───────────────────────────────────────────────┐
│ Find nearby pharmacies                                      │
│ Address field · use current location · Find                 │
├────────────────────────────────────────────────────────────┤
│ Search  →  Choose  →  Message   (one connected workflow)   │
├────────────────────────────────────────────────────────────┤
│ platform limits + help links                                │
└────────────────────────────────────────────────────────────┘
```

## Page map

- Landing: pharmacy search is the primary feature; remove symptom search entirely.
- Search: address/area query, optional browser geolocation, results/map/detail/contact actions only when a real adapter returns data.
- Pharmacy detail: address, phone, hours, introduction, directions, call and message only when supplied by the backend.
- Messenger: conversation list and chat pane on desktop; conversation list and chat views with back action on mobile. Text send and image send require adapter methods.
- Account: customer/pharmacy owner profile shell; no inventory, prescriptions, orders or sales management.

## Implementation and verification

1. Establish design tokens and navigation, then implement the responsive landing and product views.
2. Implement search, geolocation, details, account, chat, file selection/validation/preview/lightbox, busy and failure states behind a frontend adapter boundary.
3. Run the taste skill copy/layout/gate checks and the premium static audit. Check the 1440, 1024, 768 and 390 layouts where browser tooling is available. Report any blocked runtime checks and every missing backend capability.

## Mobile-first follow-up audit

- Raised interface copy and pharmacy names, made all result-card contact actions prominent, and made the map secondary to the results list on phones.
- Preserved the current typed query and result DOM while moving between search results and a pharmacy detail route.
- Added an explicit DEMO state when the Messenger service methods are unavailable; no outgoing message is presented as synchronized without service confirmation.
- No owner pages, radius-search contract, map provider/selection, registration/verification flow, or Backend URL existed in this workspace. These cannot be confirmed or restored without the original frontend and its API wiring.
