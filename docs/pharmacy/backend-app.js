import { installStoreOrders } from './store-orders.js';
import { apiRequest, getSession, signIn, signOut } from '../api-client.js';
import { escapeHtml as esc, installStyles, submitForm } from '../api-ui.js';
import { mountMessaging } from '../messaging.js';
import { installDemoOrderDialog } from './demo-order-dialog.js';
import { syncOrders } from '../care-client.js';
installStyles();
const gate = document.querySelector('#authGate');
gate.querySelector('.auth-footnote').remove();
const dialogs = [...document.querySelectorAll('#createDemoOrderDialog, #demoOrderItemTemplate, #ownerCustomerHealthDialog')];
document.body.innerHTML = `<main class="api-page hidden">
<header><div><a href="../index.html">← Tìm nhà thuốc</a><h1>Thông tin nhà thuốc</h1></div><button id="logout" class="hidden">Đăng xuất</button></header>
<p id="status" role="status"></p>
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
document.body.prepend(gate);
document.body.append(...dialogs);
document.querySelector('label[for="demoOrderCustomerEmail"]').textContent = 'Email tài khoản khách hàng';
const $ = selector => document.querySelector(selector); const status = $('#status'); let pharmacy;
const authForm = $('#ownerAuthForm');
const authMessage = $('#authMessage');
const password = $('#ownerPassword');
const confirmPassword = $('#ownerConfirmPassword');
$('#ownerEmail').name = 'email';
$('#ownerName').name = 'name';
$('#ownerName').maxLength = 80;
password.name = 'password';
password.minLength = confirmPassword.minLength = 8;
password.maxLength = confirmPassword.maxLength = 72;
password.placeholder = 'Ít nhất 8 ký tự';
let registering = false;
function setMode(register) {
  registering = register;
  for (const [tab, selected] of [[$('#loginTab'), !register], [$('#registerTab'), register]]) {
    tab.classList.toggle('active', selected);
    tab.setAttribute('aria-selected', String(selected));
  }
  $('#ownerNameField').hidden = $('#ownerConfirmField').hidden = !register;
  $('#ownerName').disabled = confirmPassword.disabled = !register;
  $('#ownerName').required = confirmPassword.required = register;
  password.autocomplete = register ? 'new-password' : 'current-password';
  confirmPassword.value = '';
  $('#authHeading').textContent = register ? 'Tạo tài khoản chủ hiệu thuốc' : 'Đăng nhập quản lý hiệu thuốc';
  $('#ownerAuthSubmit').textContent = register ? 'Tạo tài khoản' : 'Đăng nhập';
  authMessage.textContent = '';
}
$('#loginTab').onclick = () => setMode(false);
$('#registerTab').onclick = () => setMode(true);
setMode(false);
authForm.onsubmit = event => submitForm(event, async values => {
  if (registering && confirmPassword.value !== values.password) throw new Error('Mật khẩu nhập lại không khớp.');
  const data = await signIn(values.email, values.password, { register: registering, role: 'PHARMACY', name: values.name });
  if (data.user?.role !== 'PHARMACY') { await signOut(); throw new Error('Hãy dùng tài khoản chủ nhà thuốc.'); }
  authForm.reset();
  setMode(false);
  await openWorkspace();
}, authMessage);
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
$('#logout').onclick = async () => {
  disposeInbox?.();
  try { await signOut(); } catch (error) { authMessage.textContent = error.message; }
  gate.classList.remove('hidden');
  $('.api-page').classList.add('hidden');
};
async function openWorkspace() {
  await apiRequest('/api/v1/me');
  gate.classList.add('hidden');
  $('.api-page').classList.remove('hidden');
  $('#workspace').classList.remove('hidden');
  $('#logout').classList.remove('hidden');
  disposeInbox = mountMessaging($('#inbox'), { role: 'pharmacy', onContact: showHealth });
  await reload().catch(error => { status.textContent = error.message; });
}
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
if (getSession()?.user?.role === 'PHARMACY') openWorkspace().catch(error => { authMessage.textContent = error.message; });
