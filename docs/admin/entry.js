import { apiEnabled } from '../api-client.js';
if (apiEnabled) await import('./backend-app.js?v=admin-card');
else {
  document.querySelector('#adminEmail').value = 'admin@smartpharmacy.vn';
  document.querySelector('#adminPassword').value = 'admin123';
  document.querySelector('.demo-note').classList.remove('hidden');
  await import('./app.js');
}
