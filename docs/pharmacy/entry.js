import { apiEnabled } from '../api-client.js';
if (apiEnabled) await import('./backend-app.js?v=owner-orders6');
else {
  document.querySelector('.auth-footnote').classList.remove('hidden');
  await import('../test-accounts.js');
  await import('./app.js?v=pin10');
}
document.querySelector('#ownerAuthSubmit').disabled = false;
