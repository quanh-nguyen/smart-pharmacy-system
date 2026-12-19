import { apiEnabled } from '../api-client.js';
if (apiEnabled) await import('./backend-app.js');
else {
  await import('../test-accounts.js');
  await import('./app.js?v=enter-send-1');
}
