import { installStoreOrders } from './store-orders.js';
import { apiRequest, getSession, signIn, signOut } from '../api-client.js';
import { submitForm } from '../api-ui.js';
import { mountMessaging } from '../messaging.js';
import { installDemoOrderDialog } from './demo-order-dialog.js?v=orders6';
import { syncOrders } from '../care-client.js';
import { installOwnerViews } from './owner-views.js?v=orders6';
const $ = selector => document.querySelector(selector);
const gate = $('#authGate');
gate.querySelector('.auth-footnote').remove();
const views = installOwnerViews();
const status = $('#ownerStatus');
let pharmacy;
$('label[for="demoOrderCustomerEmail"]').textContent = 'Email tài khoản khách hàng';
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
  authMessage.textContent = registering ? 'Đang đăng ký…' : 'Đang đăng nhập…';
  const data = await signIn(values.email, values.password, { register: registering, role: 'PHARMACY', name: values.name });
  if (data.user?.role !== 'PHARMACY') { await signOut(); throw new Error('Hãy dùng tài khoản chủ nhà thuốc.'); }
  authForm.reset();
  setMode(false);
  await openWorkspace(data.user);
}, authMessage);
const loadStore = installStoreOrders($('#storeOrders'), status);
const historyView = installDemoOrderDialog({
  getOwnerEmail: () => getSession()?.user?.email,
  getPharmacy: () => pharmacy || {},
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
  if (pharmacy || !views.ready()) return;
  if ($('#existingPharmacyMatch').value) {
    views.requestLink();
    return;
  }
  if (!values.lat || !values.lng) throw new Error('Hãy chọn vị trí trên bản đồ.');
  if (Boolean(values.opening_time) !== Boolean(values.closing_time))
    throw new Error('Hãy nhập đủ giờ mở và đóng cửa hoặc để trống cả hai.');
  await apiRequest('/api/pharmacies', { method: 'POST', body: {
    ...values, lat: Number(values.lat), lng: Number(values.lng),
    opening_time: values.opening_time || null, closing_time: values.closing_time || null,
  } });
  views.lock();
  await reload();
}, $('#profileStatus'));
$('#ownerFeedbackForm').onsubmit = event => submitForm(event, async values => {
  $('#ownerFeedbackStatus').textContent = 'Đang gửi phản hồi…';
  await apiRequest('/api/care/feedback', { method: 'POST', body: values });
  event.target.reset();
  $('#ownerFeedbackStatus').textContent = 'Đã gửi phản hồi.';
}, $('#ownerFeedbackStatus'));
$('#logoutButton').onclick = async () => {
  disposeInbox?.();
  try { await signOut(); } catch (error) { authMessage.textContent = error.message; }
  location.reload();
};
async function openWorkspace(user) {
  if (!user) user = (await apiRequest('/api/v1/me')).data.user;
  if (user?.role !== 'PHARMACY') throw new Error('Hãy dùng tài khoản chủ nhà thuốc.');
  status.textContent = 'Đang tải hồ sơ nhà thuốc…';
  gate.classList.add('hidden');
  $('#appShell').classList.remove('hidden');
  views.open(user);
  $('#logoutButton').classList.remove('hidden');
  disposeInbox = mountMessaging($('#inbox'), { role: 'pharmacy', onContact: showHealth });
  await reload().catch(error => { status.textContent = error.message; });
}
async function reload() {
  const data = await apiRequest('/api/owner/workspace');
  pharmacy = data.pharmacy;
  views.showProfile(pharmacy);
  status.textContent = '';
  const blocked = pharmacy?.verification_status === 'rejected';
  $('#createDemoOrderButton').disabled = blocked;
  $('#createDemoOrderButton').title = blocked ? 'Hồ sơ đã bị từ chối' : '';
  Promise.all([syncOrders().then(() => historyView()), loadStore(pharmacy)])
    .catch(error => { status.textContent = 'Chưa tải được đơn hoặc kho. ' + error.message; });
}
async function checkApproval() {
  if (document.hidden || !pharmacy || pharmacy.verification_status !== 'pending' || getSession()?.user?.role !== 'PHARMACY') return;
  try {
    const data = await apiRequest('/api/owner/workspace');
    if (data.pharmacy && data.pharmacy.verification_status !== pharmacy.verification_status) await reload();
  } catch (error) { status.textContent = error.message; }
}
window.addEventListener('focus',checkApproval);
setInterval(checkApproval,20000);
if (getSession()?.user?.role === 'PHARMACY') openWorkspace().catch(error => { authMessage.textContent = error.message; });
