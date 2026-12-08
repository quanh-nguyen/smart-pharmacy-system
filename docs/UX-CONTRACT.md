# UX Contract

## Canonical owners

This workspace began without application source or shared components. The initial vanilla frontend owns these shared behaviors in `app.js` and `styles.css`; when the real application is restored, migrate these behaviors into its established owners before replacing its API or authentication flows.

| Capability | Owner | Contract |
| --- | --- | --- |
| App navigation | `app.js` route state | Named links; mobile menu exposes expanded state; browser back/forward updates screen. |
| Pharmacy search | `window.smartPharmacyApi.searchPharmacies` | Debounced/cancelable service search; show no-results, disconnected, and error states distinctly. |
| Location | Browser Geolocation API | Ask only after explicit user action; preserve manual search if denied or unavailable. |
| Pharmacy details | Search result / `getPharmacy` adapter | Render only fields supplied by the service. |
| Authentication/profile | `getProfile`, `signIn`, `signOut` adapter | No local authentication or fake profile. |
| Conversations | `listConversations`, `listMessages`, `sendMessage` adapter | Preserve service IDs and data; do not claim sent until the service confirms. |
| Image upload | `uploadAttachment` plus `sendMessage` adapter | Validate client-side, preview before send, show progress/error/cancel; success only after service confirmation. |
| Forms and feedback | Shared inline status/error helpers in `app.js` | Keep user input on failure; associate messages with fields and announce status. |

## API boundary

No API contract is present in this repository. The window adapter is an explicit frontend seam, not an assumed REST schema. A real backend integration must map its existing API to these named methods without changing backend or authentication behavior. Until then, service-backed controls report that data is unavailable and attachment sending is not connected.
