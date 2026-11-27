import { apiRequest, getSession, signIn, signOut } from '../api-client.js';
import { installStyles, submitForm } from '../api-ui.js';
import { renderSalesHistory } from './sales-history.js';

installStyles();
document.body.innerHTML = `<main class="api-page">
<header><div><a href="../index.html">← Tìm nhà thuốc</a><h1>Thông tin nhà thuốc</h1></div><button id="logout" class="hidden">Đăng xuất</button></header>
<p id="status" role="status"></p>
<section id="auth"><h2>Đăng nhập hoặc tạo tài khoản chủ nhà thuốc</h2><form id="ownerAuthForm">
<label>Email<input name="email" type="email" required autocomplete="username"></label>
<label>Mật khẩu<input name="password" type="password" required minlength="8" maxlength="72" autocomplete="current-password"></label>
<label>Thao tác<select name="mode"><option value="login">Đăng nhập</option><option value="register">Tạo tài khoản</option></select></label>
<button type="submit">Tiếp tục</button></form></section>
<div id="workspace" class="hidden"><section><h2>Hồ sơ nhà thuốc</h2><p id="verification" class="notice"></p><p>Liên hệ quản trị viên để liên kết hoặc cập nhật hồ sơ nhà thuốc.</p><form id="profileForm" aria-readonly="true">
<label>Tên nhà thuốc<input name="name" required maxlength="150"></label><label>Địa chỉ<input name="address" required maxlength="255"></label>
<label>Quận / huyện<input name="district" maxlength="100"></label><label>Điện thoại liên hệ<input name="phone" type="tel" maxlength="20" required></label>
<label>Vĩ độ<input name="lat" type="number" step="any" min="-90" max="90" required></label><label>Kinh độ<input name="lng" type="number" step="any" min="-180" max="180" required></label>
<label>Giờ mở cửa<input name="opening_time" type="time"></label><label>Giờ đóng cửa<input name="closing_time" type="time"></label>
<small class="full">Hai ô giờ để trống nghĩa là nhà thuốc mở cửa cả ngày.</small></form></section><section><h2>Lịch sử bán thuốc</h2><div id="salesHistory" aria-live="polite"></div><nav id="salesHistoryNav" class="sales-history-nav" aria-label="Trang lịch sử bán thuốc" hidden>
<button id="salesPrevious" type="button">Trang trước</button><button id="salesNext" type="button">Trang sau</button></nav></section></div></main>`;
const $ = selector => document.querySelector(selector);
const status = $('#status');
let salesPage = 1;
let salesRequest = 0;

$('#salesPrevious').onclick = () => loadSalesHistory(salesPage - 1);
$('#salesNext').onclick = () => loadSalesHistory(salesPage + 1);
$('#ownerAuthForm').onsubmit = event => submitForm(event, async values => {
 const data = await signIn(values.email, values.password, { register: values.mode === 'register', role: 'PHARMACY' });
 if (data.user?.role !== 'PHARMACY') { await signOut(); throw new Error('Hãy dùng tài khoản chủ nhà thuốc.'); }
 event.target.reset(); await openWorkspace();
}, status);
$('#logout').onclick = async () => { salesRequest++; $('#salesHistory').replaceChildren(); $('#salesHistoryNav').hidden = true; try { await signOut(); } catch (error) { status.textContent = error.message; } $('#auth').classList.remove('hidden'); $('#workspace').classList.add('hidden'); $('#logout').classList.add('hidden'); };
async function openWorkspace() { await apiRequest('/api/v1/me'); $('#auth').classList.add('hidden'); $('#workspace').classList.remove('hidden'); $('#logout').classList.remove('hidden'); await reload(); }
async function reload() {
 const { pharmacy } = await apiRequest('/api/owner/workspace');
 status.textContent = pharmacy ? `Đang xem hồ sơ ${pharmacy.name}.` : 'Tài khoản này chưa được liên kết với nhà thuốc.';
 $('#verification').textContent = ({ approved: 'Đã được duyệt', pending: 'Đang chờ duyệt', rejected: 'Hồ sơ bị từ chối; hãy cập nhật và liên hệ quản trị viên.' })[pharmacy?.verification_status] || 'Chưa có hồ sơ';
 const form = $('#profileForm');
 for (const field of ['name','address','district','phone','lat','lng','opening_time','closing_time']) {
   const input = form.elements[field]; if (input) { input.value = pharmacy?.[field]?.toString().slice(0, field.includes('_time') ? 5 : undefined) || ''; input.disabled = true; }
 }
 if (pharmacy) await loadSalesHistory();
 else renderSalesHistory($('#salesHistory'), []);
}

async function loadSalesHistory(page = 1) {
  const request = ++salesRequest;
  const target = $('#salesHistory');
  const navigation = $('#salesHistoryNav');
  const limit = 20;
  target.textContent = 'Đang tải lịch sử bán thuốc…';
  navigation.hidden = true;

  try {
    const { items, total } = await apiRequest(`/api/orders?status=completed&page=${page}&limit=${limit}`);
    if (request !== salesRequest) return;
    renderSalesHistory(target, items.map(order => ({ ...order, customerName: order.customer?.name })));
    salesPage = page;
    $('#salesPrevious').disabled = page === 1;
    $('#salesNext').disabled = page * limit >= total;
    navigation.hidden = page === 1 && total <= limit;
  } catch (error) {
    if (request !== salesRequest) return;
    target.textContent = error.message || 'Không thể tải lịch sử bán thuốc.';
  }
}

if (getSession()?.user?.role === 'PHARMACY') openWorkspace().catch(error => { status.textContent = error.message; });
