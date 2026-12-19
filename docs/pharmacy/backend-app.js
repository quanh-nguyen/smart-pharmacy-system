import { installStoreOrders } from './store-orders.js';
import { apiRequest, getSession, signIn, signOut } from '../api-client.js';
import { escapeHtml as esc, installStyles, submitForm } from '../api-ui.js';
import { mountMessaging } from '../messaging.js';
import { installDemoOrderDialog } from './demo-order-dialog.js';
import { syncOrders } from '../care-client.js';
installStyles();
const dialogs = [...document.querySelectorAll('#createDemoOrderDialog, #demoOrderItemTemplate, #ownerCustomerHealthDialog')];
document.body.innerHTML = `<main class="api-page">
<header><div><a href="../index.html">← Tìm nhà thuốc</a><h1>Thông tin nhà thuốc</h1></div><button id="logout" class="hidden">Đăng xuất</button></header>
<p id="status" role="status"></p>
<section id="auth"><h2>Đăng nhập hoặc tạo tài khoản chủ nhà thuốc</h2><form id="ownerAuthForm">
<label>Email<input name="email" type="email" required autocomplete="username"></label>
<label>Mật khẩu<input name="password" type="password" required minlength="8" maxlength="72" autocomplete="current-password"></label>
<label>Thao tác<select name="mode"><option value="login">Đăng nhập</option><option value="register">Tạo tài khoản</option></select></label>
<label class="hidden">Họ tên<input name="name" maxlength="80" disabled></label>
<button type="submit">Tiếp tục</button></form></section>
<div id="workspace" class="hidden"><section><h2>Hồ sơ nhà thuốc</h2><p id="verification" class="notice"></p><button id="reload">Tải lại</button><form id="profileForm">
<label>Tên nhà thuốc<input name="name" required maxlength="150"></label><label>Địa chỉ<input name="address" required maxlength="255"></label>
<label>Quận / huyện<input name="district" maxlength="100"></label><label>Điện thoại liên hệ<input name="phone" type="tel" maxlength="20"></label>
<label>Vĩ độ<input name="lat" type="number" step="any" min="-90" max="90" required></label><label>Kinh độ<input name="lng" type="number" step="any" min="-180" max="180" required></label>
<label>Giờ mở cửa<input name="opening_time" type="time"></label><label>Giờ đóng cửa<input name="closing_time" type="time"></label>
<small class="full">Để trống cả hai giờ nếu mở cửa cả ngày.</small><button type="submit">Gửi hồ sơ</button></form></section>
<section><h2>Tin nhắn khách hàng</h2><div id="inbox"></div></section>
<section id="storeOrders" hidden></section>
<section><h2>Lịch sử bán hàng</h2><button type="button" id="createDemoOrderButton">Tạo đơn hàng</button>
<div id="manualOrderHistory"></div></section>
<section><h2>Gửi phản hồi</h2><form id="feedback"><textarea name="body" maxlength="5000" required></textarea>
<button type="submit">Gửi phản hồi</button></form></section></div></main>`;
document.body.append(...dialogs);
document.querySelector('label[for="demoOrderCustomerEmail"]').textContent = 'Email tài khoản khách hàng';
const $ = selector => document.querySelector(selector); const status = $('#status'); let pharmacy;
const authForm = $('#ownerAuthForm');
function updateRegistrationFields() {
  const name = authForm.elements.name;
  name.disabled = authForm.elements.mode.value !== 'register';
  name.parentElement.classList.toggle('hidden', name.disabled);
}
authForm.elements.mode.addEventListener('change', updateRegistrationFields);
updateRegistrationFields();
authForm.onsubmit = event => submitForm(event, async values => {
 const data = await signIn(values.email, values.password, { register: values.mode === 'register', role: 'PHARMACY', name: values.name });
 if (data.user?.role !== 'PHARMACY') { await signOut(); throw new Error('Hãy dùng tài khoản chủ nhà thuốc.'); }
 event.target.reset(); updateRegistrationFields(); await openWorkspace();
}, status);
const loadStore = installStoreOrders($('#storeOrders'), status);
const historyView = installDemoOrderDialog({
  getOwnerEmail: () => getSession()?.user?.email,
  getPharmacy: () => pharmacy,
  onConfirmed: () => historyView(),
});
let disposeInbox;
async function showHealth(thread) {
  try {
    const { data } = await apiRequest('/api/messaging/threads/' + thread.id + '/health');
    $('#ownerCustomerHealthContent').textContent = 'Tiền sử bệnh: ' + (data.history || 'Chưa nhập') + ' · Dị ứng: ' + (data.allergies || 'Chưa nhập');
    $('#ownerCustomerHealthDialog').showModal();
  } catch (error) { status.textContent = error.message; }
}
$('#reload').onclick = () => reload().catch(error => { status.textContent = error.message; });
$('#profileForm').onsubmit = event => submitForm(event, async values => {
  if (pharmacy) return;
  await apiRequest('/api/pharmacies', { method: 'POST', body: {
    ...values, lat: Number(values.lat), lng: Number(values.lng),
    opening_time: values.opening_time || null, closing_time: values.closing_time || null,
  } });
  await reload();
}, status);
$('#feedback').onsubmit = event => submitForm(event, async values => {
  await apiRequest('/api/care/feedback', { method: 'POST', body: values });
  event.target.reset();
  status.textContent = 'Đã gửi phản hồi.';
}, status);
$('#logout').onclick = async () => { disposeInbox?.(); try { await signOut(); } catch (error) { status.textContent = error.message; } $('#auth').classList.remove('hidden'); $('#workspace').classList.add('hidden'); $('#logout').classList.add('hidden'); };
async function openWorkspace() { await apiRequest('/api/v1/me'); $('#auth').classList.add('hidden'); $('#workspace').classList.remove('hidden'); $('#logout').classList.remove('hidden'); disposeInbox = mountMessaging($('#inbox'), { role: 'pharmacy', onContact: showHealth }); await reload(); }
async function reload() {
 const data = await apiRequest('/api/owner/workspace'); pharmacy = data.pharmacy;
 status.textContent = pharmacy ? `Đang xem hồ sơ ${pharmacy.name}.` : 'Hãy gửi hồ sơ để quản trị viên duyệt.';
 $('#verification').textContent = ({ approved: 'Đã được duyệt', pending: 'Đang chờ duyệt', rejected: 'Hồ sơ bị từ chối; hãy cập nhật và liên hệ quản trị viên.' })[pharmacy?.verification_status] || 'Chưa có hồ sơ';
 await syncOrders();
 await loadStore(pharmacy);
 historyView();
 $('#createDemoOrderButton').disabled = pharmacy?.verification_status !== 'approved';
 const form = $('#profileForm');
 form.querySelector('button').hidden = Boolean(pharmacy);
 for (const field of ['name','address','district','phone','lat','lng','opening_time','closing_time']) {
   const input = form.elements[field]; if (input) { input.value = pharmacy?.[field]?.toString().slice(0, field.includes('_time') ? 5 : undefined) || ''; input.disabled = Boolean(pharmacy); }
 }
}
if (getSession()?.user?.role === 'PHARMACY') openWorkspace().catch(error => { status.textContent = error.message; });
