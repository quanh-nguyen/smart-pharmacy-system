import { mountMessaging } from '../messaging.js';
import { apiRequest, getSession, signIn, signOut } from '../api-client.js';
import { escapeHtml, installStyles, submitForm } from '../api-ui.js';
import { renderSalesHistory } from './sales-history.js';
import { medicineLabel, readPrescriptionImage } from '../prescription.js';
import { comparePrescriptions } from './prescription-comparison.js';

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
<small class="full">Hai ô giờ để trống nghĩa là nhà thuốc mở cửa cả ngày.</small></form>
<div id="nationalLookup" hidden>
  <h3>Đối chiếu đơn thuốc theo mã</h3>
  <form id="nationalLookupForm">
    <label>Mã đơn thuốc điện tử
      <input name="code" required minlength="14" maxlength="14" pattern="[A-Za-z0-9]{12}-[CcNnHhYy]" autocapitalize="off" autocomplete="off" spellcheck="false">
    </label>
    <label>Ảnh đơn để đọc danh sách thuốc (tùy chọn)
      <input id="nationalLookupImage" type="file" accept="image/*">
    </label>
    <label class="full">Thuốc trên đơn của bạn (mỗi thuốc một dòng, gồm tên và hàm lượng)
      <textarea name="medicines" rows="4" maxlength="4000" required></textarea>
    </label>
    <p id="nationalImageStatus" class="full" role="status"></p>
    <div><button type="submit">So sánh đơn thuốc</button></div>
  </form>
  <p id="nationalLookupStatus" role="status"></p>
  <div id="nationalLookupResult"></div>
</div></section><section id="ownerMessagingSection" hidden><h2>Hộp thư nhà thuốc</h2><div id="ownerMessaging"></div></section><section><h2>Lịch sử bán thuốc</h2><div id="salesHistory" aria-live="polite"></div><nav id="salesHistoryNav" class="sales-history-nav" aria-label="Trang lịch sử bán thuốc" hidden>
<button id="salesPrevious" type="button">Trang trước</button><button id="salesNext" type="button">Trang sau</button></nav></section></div></main>`;
const $ = selector => document.querySelector(selector);
const status = $('#status');
let salesPage = 1;
let salesRequest = 0;
let closeOwnerMessages;

let lookupRevision = 0;
let imageReader;

const comparisonLabels = {
  match: 'Khớp tên và hàm lượng',
  'different-strength': 'Khác hàm lượng',
  'unknown-strength': 'Thiếu hàm lượng để so sánh',
  'local-only': 'Chỉ có trong đơn cần đối chiếu',
  'national-only': 'Chỉ có trong đơn quốc gia',
};

function comparisonTable(rows) {
  return `<h4>Đối chiếu danh sách thuốc</h4>
    <p>Đối chiếu theo tên và hàm lượng được ghi. Kiểm tra lại ảnh gốc và dữ liệu đơn khi có sai khác.</p>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">Đơn cần đối chiếu</th><th scope="col">Đơn quốc gia</th><th scope="col">Kết quả</th></tr></thead>
      <tbody>${rows.map(row => `<tr><td>${escapeHtml(row.local || '—')}</td>
        <td>${escapeHtml(row.national || '—')}</td><td>${comparisonLabels[row.status]}</td></tr>`).join('')}</tbody>
    </table></div>`;
}

function invalidateNationalComparison() {
  lookupRevision++;
  $('#nationalLookupStatus').textContent = '';
  $('#nationalLookupResult').replaceChildren();
}

$('#nationalLookupForm').addEventListener('input', invalidateNationalComparison);
$('#nationalLookupForm').elements.medicines.addEventListener('input', () => {
  if (!imageReader) return;
  imageReader.abort();
  imageReader = null;
  $('#nationalImageStatus').textContent = '';
});
$('#nationalLookupImage').addEventListener('change', async event => {
  imageReader?.abort();
  imageReader = null;
  const file = event.target.files[0];
  const imageStatus = $('#nationalImageStatus');
  imageStatus.textContent = '';
  if (!file) return;
  if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
    imageStatus.textContent = 'Hãy chọn ảnh không quá 10 MB.';
    return;
  }

  const controller = new AbortController();
  imageReader = controller;
  imageStatus.textContent = 'Đang đọc danh sách thuốc từ ảnh…';
  try {
    const medicines = await readPrescriptionImage(file, { signal: controller.signal });
    if (controller.signal.aborted) return;
    if (medicines.length) {
      $('#nationalLookupForm').elements.medicines.value = medicines.map(medicineLabel).join('\n');
      invalidateNationalComparison();
    }
    imageStatus.textContent = medicines.length
      ? 'Hãy kiểm tra và chỉnh lại danh sách thuốc trước khi so sánh.'
      : 'Chưa đọc rõ thuốc từ ảnh. Bạn có thể nhập danh sách bằng tay.';
  } catch {
    if (!controller.signal.aborted) imageStatus.textContent = 'Chưa đọc được ảnh. Bạn có thể nhập danh sách bằng tay.';
  } finally {
    if (imageReader === controller) imageReader = null;
  }
});

function clearNationalLookup() {
  $('#nationalLookupForm').reset();
  invalidateNationalComparison();
  imageReader?.abort();
  imageReader = null;
  $('#nationalImageStatus').textContent = '';
  $('#nationalLookup').hidden = true;
}

$('#nationalLookupForm').onsubmit = event => {
  const lookupStatus = $('#nationalLookupStatus');
  const result = $('#nationalLookupResult');
  const ownerId = getSession()?.user?.id;
  const revision = ++lookupRevision;
  const stillCurrent = () => revision === lookupRevision && !$('#nationalLookup').hidden && getSession()?.user?.id === ownerId;
  return submitForm(event, async ({ code, medicines }) => {
    if (!medicines.trim()) {
      lookupStatus.textContent = 'Hãy nhập ít nhất một tên thuốc để so sánh.';
      return;
    }
    lookupStatus.textContent = 'Đang tra cứu…';
    result.replaceChildren();
    try {
      const { data } = await apiRequest('/api/owner/national-prescriptions/lookup', {
        method: 'POST',
        body: { code: code.trim() },
      });
      if (!stillCurrent()) return;
      lookupStatus.textContent = 'Đã đối chiếu với đơn thuốc quốc gia.';
      result.innerHTML = `<dl>
        <dt>Mã đơn</dt><dd>${escapeHtml(data.code)}</dd>
        <dt>Bác sĩ kê đơn</dt><dd>${escapeHtml(data.prescriber || 'Chưa có thông tin')}</dd>
        <dt>Cơ sở khám chữa bệnh</dt><dd>${escapeHtml(data.facility || 'Chưa có thông tin')}</dd>
        <dt>Ngày kê đơn</dt><dd>${escapeHtml(data.prescribedAt || 'Chưa có thông tin')}</dd>
      </dl>${data.medicines.length
        ? comparisonTable(comparePrescriptions(medicines, data.medicines))
        : '<p>Đơn quốc gia chưa có danh sách thuốc để đối chiếu.</p>'}`;
    } catch (error) {
      if (stillCurrent()) lookupStatus.textContent = error.message;
    }
  }, lookupStatus);
};

$('#salesPrevious').onclick = () => loadSalesHistory(salesPage - 1);
$('#salesNext').onclick = () => loadSalesHistory(salesPage + 1);
$('#ownerAuthForm').onsubmit = event => submitForm(event, async values => {
 const data = await signIn(values.email, values.password, { register: values.mode === 'register', role: 'PHARMACY' });
 if (data.user?.role !== 'PHARMACY') { await signOut(); throw new Error('Hãy dùng tài khoản chủ nhà thuốc.'); }
 event.target.reset(); await openWorkspace();
}, status);
$('#logout').onclick = async () => { closeOwnerMessages?.(); closeOwnerMessages = undefined; $('#ownerMessagingSection').hidden = true; clearNationalLookup(); salesRequest++; $('#salesHistory').replaceChildren(); $('#salesHistoryNav').hidden = true; try { await signOut(); } catch (error) { status.textContent = error.message; } $('#auth').classList.remove('hidden'); $('#workspace').classList.add('hidden'); $('#logout').classList.add('hidden'); };
async function openWorkspace() { await apiRequest('/api/v1/me'); $('#auth').classList.add('hidden'); $('#workspace').classList.remove('hidden'); $('#logout').classList.remove('hidden'); await reload(); }
async function reload() {
 const { pharmacy } = await apiRequest('/api/owner/workspace');
 const approved = pharmacy?.verification_status === 'approved';
 $('#nationalLookup').hidden = !approved;
 $('#ownerMessagingSection').hidden = !approved;
 if (approved && !closeOwnerMessages) closeOwnerMessages = mountMessaging($('#ownerMessaging'), { role: 'pharmacy' });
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
