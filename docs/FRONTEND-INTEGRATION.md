# Frontend integration notes

## What is connected today

This checkout does not include a server, API client, or API schema. No live backend calls can be made from this frontend until the existing application supplies `window.smartPharmacyApi` before `app.js` loads. Authentication is not simulated and no pharmacy, account, conversation, or message data is bundled.

The frontend expects an adapter with these methods. The adapter should translate the existing API's names and payloads to this boundary; this document does not define a new backend contract.

```js
window.smartPharmacyApi = {
  searchPharmacies: async ({ query, location, signal }) => [],
  getPharmacy: async ({ id, signal }) => null,
  startConversation: async ({ pharmacyId }) => null,
  listConversations: async ({ signal }) => [],
  listMessages: async ({ conversationId, signal }) => [],
  uploadAttachment: async (file, { conversationId, signal, onProgress }) => null,
  sendMessage: async ({ conversationId, text, attachments, signal }) => null,
  getProfile: async () => null,
  signIn: async () => {},
  signOut: async () => {}
};
```

Expected pharmacy fields are optional `id`, `name`, `address`, `phone`, `distance`, `status`, `hours`, and `description`; conversation fields are optional `id`, `pharmacyId`, `pharmacyName`, `address`, `updatedAtLabel`, and `lastMessage`; message fields are optional `text`, `sender` or `isOwn`, `createdAt`, and `attachments` containing `url` and optional `alt`. The UI omits absent facts. Use the real API's values; do not fill missing values with examples.

## Attachments

The file picker accepts JPEG, PNG, WebP and GIF, and the frontend caps a selected file at 10 MB. This is a UI-side safeguard only. The backend's accepted types, maximum size, upload URL, response format, and attachment relationship to a message are unknown and must be mapped from its existing contract. Until `uploadAttachment` and `sendMessage` are both connected, the image remains a local preview and the interface states that it cannot be sent. It never adds the image to the conversation before service confirmation.

## Missing implementation evidence

- No API/schema/auth details were available, so the adapter has not been bound to a live service.
- The maps panel is an empty, non-interactive surface. A real map provider, radius-search contract, map-selection UI, and location data were not present in the source. Geolocation is requested only after the user presses its button; permission denial leaves address search available.
- No pharmacy-owner pages, registration/verification workflow, or current Backend URL/configuration were present to inspect. Those flows and settings were left untouched; their prior operation cannot be verified from this checkout.
- Search results and the typed query remain in the page while navigating to a detail screen and returning. There was no prior persistent radius or map selection state to preserve.
- Runtime responsive/browser checks could not start because the bundled headless Chrome exited during the taste skill checker.
