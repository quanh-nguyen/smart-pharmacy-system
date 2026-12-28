import { apiRequest, getSession, signIn, signOut, allPages } from '../api-client.js';
import { escapeHtml as esc, submitForm } from '../api-ui.js';
import { openPharmacyDetails } from './pharmacy-details.js?v=pin10';

const loginScreen = document.querySelector('#loginScreen');
const login = loginScreen.querySelector('#loginForm');
loginScreen.querySelector('#adminEmail').name = 'email';
loginScreen.querySelector('#adminPassword').name = 'password';
const passwordOnly = window.SMART_PHARMACY_CONFIG?.passwordOnlyLogin === true;
if (passwordOnly) loginScreen.querySelector('.demo-note')?.remove();
else {
login.querySelector('button').insertAdjacentHTML('beforebegin', `
  <label>Mã xác thực<input name="totp" inputmode="numeric" pattern="[0-9]{6}" maxlength="6"
    placeholder="Mã 6 chữ số" autocomplete="one-time-code" aria-describedby="totpHint"></label>`);
loginScreen.querySelector('.demo-note').outerHTML = `
  <p class="demo-note" id="totpHint">Lần đầu đăng nhập, để trống mã xác thực để thiết lập MFA.</p>
  <form id="mfaForm" class="hidden">
    <h2>Thiết lập ứng dụng xác thực</h2>
    <p class="muted">Thêm tài khoản bằng khóa sau trong ứng dụng Authenticator, rồi nhập mã 6 chữ số.</p>
    <code id="mfaSecret"></code>
    <label>Mã xác thực<input name="code" required pattern="[0-9]{6}" maxlength="6" inputmode="numeric" autocomplete="one-time-code"></label>
    <button class="button primary full" type="submit">Xác nhận MFA</button>
  </form>`;
}

document.querySelector('.main').insertAdjacentHTML('beforeend', `<section id="view-medicines" class="view"><div class="panel catalog"><h2>Danh mục thuốc dùng chung</h2><form id="medicineForm">
<input name="id" type="hidden"><label>Tên thuốc<input name="name" maxlength="200" required></label>
<label>Hoạt chất<input name="active_ingredient" maxlength="200"></label><label>Hàm lượng<input name="strength" maxlength="50"></label>
<label>Dạng bào chế<input name="dosage_form" maxlength="50"></label><label>Nhóm thuốc<input name="category" maxlength="80"></label>
<label>Đơn vị<input name="unit" maxlength="30"></label><label>Loại thuốc<select name="is_prescription"><option value="0">Không kê đơn</option><option value="1">Kê đơn</option></select></label>
<button type="submit">Lưu thuốc</button><button type="reset">Hủy chỉnh sửa</button></form><div id="medicines"></div></div></section>
`);
document.querySelector('.topbar').insertAdjacentHTML('afterend','<p id="status" role="status"></p>');
const message = loginScreen.querySelector("#loginError");
const $ = selector => document.querySelector(selector), status = $('#status');
let enrollmentToken, medicines = [], pharmacies = [];
$('#loginForm').onsubmit = event => submitForm(event, async values => {
  message.textContent = "Đang kiểm tra tài khoản…";
  const data = await signIn(values.email, values.password, { role: 'ADMIN', totp: values.totp });
  if (data.mfaEnrollmentRequired) {
    if (passwordOnly) throw new Error('Hãy khởi động lại PharmaLink bằng bản mới.');
    enrollmentToken = data.enrollmentToken;
    const setup = await apiRequest('/api/v1/admin/mfa/setup', { method: 'POST', token: enrollmentToken, body: { currentPassword: values.password } });
    $('#mfaSecret').textContent = new URL(setup.data.uri).searchParams.get('secret');
    login.classList.add('hidden'); $('#totpHint').classList.add('hidden');
    $('#mfaForm').classList.remove('hidden'); message.textContent = 'Hãy xác nhận mã từ ứng dụng xác thực.';
    $('#loginForm').reset(); return;
  }
  if (data.user?.role !== 'ADMIN') { await signOut(); throw new Error('Hãy dùng tài khoản quản trị.'); }
  if (!data.accessToken) throw new Error('Chưa nhận được phiên đăng nhập. Hãy thử lại.');
  await openWorkspace(data.user);
  login.reset();
}, message);
if (!passwordOnly) $('#mfaForm').onsubmit = event => submitForm(event, async values => {
  await apiRequest('/api/v1/admin/mfa/confirm', { method: 'POST', token: enrollmentToken, body: { code: values.code } });
  enrollmentToken = null; $('#mfaSecret').textContent = ''; login.classList.remove('hidden'); $('#totpHint').classList.remove('hidden'); $('#mfaForm').classList.add('hidden'); event.target.reset();
  message.textContent = 'Đã bật MFA. Chờ mã mới xuất hiện trong ứng dụng rồi đăng nhập lại bằng email, mật khẩu và mã mới.';
}, message);
async function openWorkspace(user) {
  if (!user) {
    message.textContent = 'Đang kiểm tra phiên đăng nhập…';
    user = (await apiRequest('/api/v1/me')).data.user;
  }
  if (user.role !== 'ADMIN') throw new Error('Tài khoản không có quyền quản trị.');

  message.textContent = '';
  loginScreen.classList.add('hidden');
  $('#adminApp').classList.remove('hidden');
  $('.user-area small').textContent = user.email;
  activityKey = 'pharmalink.admin.' + user.id;
  try { events = JSON.parse(sessionStorage.getItem(activityKey) || '[]'); } catch { events = []; }
  record('Đã mở trang quản trị.');
  refresh();
}
async function loadMedicines() {
  medicines = await allPages('/api/medicines');
  $('#medicines').innerHTML = medicines.map(medicine => `<article><b>${esc(medicine.name)}</b> · ${esc(medicine.strength)} · ${medicine.is_prescription ? 'Kê đơn' : 'Không kê đơn'}
    <button data-edit="${medicine.id}">Sửa</button><button data-remove="${medicine.id}">Ngừng sử dụng</button></article>`).join('') || '<p>Chưa có thuốc. Hãy thêm thuốc để chủ nhà thuốc có thể nhập kho.</p>';
}
$('#medicineForm').onsubmit = event => submitForm(event, async values => {
  const { id, ...body } = values;
  await apiRequest(id ? `/api/medicines/${id}` : '/api/medicines', { method: id ? 'PUT' : 'POST', body });
  event.target.reset(); await loadMedicines(); status.textContent = 'Đã lưu danh mục thuốc.';
}, status);
$('#medicines').onclick = async event => {
  const edit = event.target.closest('[data-edit]'), remove = event.target.closest('[data-remove]');
  if (edit) {
    const medicine = medicines.find(item => String(item.id) === edit.dataset.edit), form = $('#medicineForm');
    for (const field of ['id', 'name', 'active_ingredient', 'strength', 'dosage_form', 'category', 'unit', 'is_prescription']) form.elements[field].value = medicine[field] ?? '';
    form.scrollIntoView({ behavior: 'smooth' });
  }
  if (remove && confirm('Ngừng sử dụng thuốc này trong danh mục?')) {
    try { await apiRequest(`/api/medicines/${remove.dataset.remove}`, { method: 'DELETE' }); await loadMedicines(); }
    catch (error) { status.textContent = error.message; }
  }
};

let accounts = [], events = [], activityKey, view = 'overview';
const titles = {overview:'Tổng quan hệ thống',accounts:'Quản lý tài khoản',pharmacies:'Quản lý nhà thuốc',activity:'Nhật ký hoạt động',feedback:'Phản hồi',medicines:'Danh mục thuốc'};
const roles = {CUSTOMER:'Khách hàng',PHARMACY:'Chủ nhà thuốc',ADMIN:'Quản trị viên'};
const labels = {pending:'Chờ duyệt',approved:'Đã duyệt',rejected:'Từ chối'};
const active = value => [1,'1',true,'true'].includes(value);
const matches = (id, value) => $(id).value === 'all' || $(id).value === value;
const contains = (id, ...values) => values.join(' ').toLowerCase().includes($(id).value.trim().toLowerCase());
const update = (id, value) => { $(id).textContent = value; };
const app = $('#adminApp');
app.classList.add('live');
$('.sidebar nav').insertAdjacentHTML('beforeend','<button class="nav-item" data-view="medicines"><span>✚</span>Danh mục thuốc</button>');
$('.sidebar-foot').innerHTML = '<span class="online-dot"></span>PharmaLink';
$('.user-area').insertAdjacentHTML('afterbegin','<button class="button light" id="reload">Tải lại</button>');
$('.disclaimer').remove();
$('#view-feedback .demo-note').remove();
update('[data-view=feedback]','✎　Phản hồi');
update('#view-feedback h2','Phản hồi');
update('#view-feedback .section-heading p','Ý kiến từ khách hàng và chủ nhà thuốc.');
update('#view-accounts .section-heading p','Tìm kiếm, lọc và quản lý trạng thái tài khoản.');
update('#view-activity .section-heading p','Thao tác quản trị trong tab này.');
function record(message) {
  if (message) events.unshift({message, time:new Date().toLocaleString('vi-VN')});
  events = events.slice(0,100);
  try { sessionStorage.setItem(activityKey,JSON.stringify(events)); } catch {}
  $('#activityRows').innerHTML = events.map(e=>`<div class="activity-row"><span class="activity-dot"></span><div><p>${esc(e.message)}</p><small>${esc(e.time)}</small></div></div>`).join('');
  $('#activityEmpty').classList.toggle('hidden',!!events.length);
}
$('#clearActivityButton').onclick = () => {
  if (confirm('Xóa nhật ký trong tab này?')) { events=[]; record(); }
};
function renderAccounts() {
  const rows = accounts.filter(a=>contains('#accountSearch',a.name,a.email) && matches('#roleFilter',a.kind) && matches('#accountStatusFilter',a.state));
  $('#accountRows').innerHTML = rows.map(a=>`<tr><td><div class="person"><span class="person-avatar">${esc((a.name||a.email).slice(0,2).toUpperCase())}</span>
    <div><b>${esc(a.name)}</b><small>${esc(a.email)}</small></div></div></td><td><span class="role-pill ${a.kind}">${esc(roles[a.role])}</span></td>
    <td>${esc(String(a.created_at||'').slice(0,10))}</td><td><span class="status-pill ${a.state}">${a.state==='active'?'Hoạt động':'Đã khóa'}</span></td>
    <td>${a.role==='ADMIN'?'—':`<button class="small-button ${a.state==='active'?'danger':''}" data-account="${esc(a.id)}" data-active="${a.state==='locked'}">${a.state==='active'?'Khóa tài khoản':'Mở khóa'}</button>`}</td></tr>`).join('');
  $('#accountEmpty').classList.toggle('hidden',!!rows.length);
}
function row(p,overview=false) {
  const id=esc(String(p.id)), state=p.verification_status;
  return `<tr><td><b>${esc(p.name)}</b><br><small>#${id}</small></td><td>${esc(p.owner_name || p.owner_email || 'Xem chi tiết')}</td><td>${esc(p.address)}</td>
    ${overview?'':`<td><span class="status-pill ${esc(state)}">${esc(labels[state])}</span></td>`}
    <td><div class="actions"><button class="small-button" data-store-details="${id}">Xem chi tiết</button>
    ${state==='approved'?'':`<button class="small-button" data-store="${id}" data-verification="approved">Duyệt</button>`}
    ${state==='rejected'?'':`<button class="small-button danger" data-store="${id}" data-verification="rejected">Từ chối</button>`}</div></td></tr>`;
}
function renderStores() {
  const pending=pharmacies.filter(p=>p.verification_status==='pending');
  update('#statPending',pending.length);
  update('#statPharmacies',pharmacies.length);
  $('#pendingPreview').innerHTML=pending.length?`<div class="table-wrap"><table><thead><tr><th>NHÀ THUỐC</th><th>CHỦ SỞ HỮU</th><th>ĐỊA CHỈ</th><th>THAO TÁC</th></tr></thead><tbody>${pending.slice(0,5).map(p=>row(p,true)).join('')}</tbody></table></div>`:'<div class="empty">Không có nhà thuốc chờ duyệt.</div>';
  const filtered=pharmacies.filter(p=>contains('#pharmacySearch',p.name,p.address,p.owner_name,p.owner_email) && matches('#pharmacyStatusFilter',p.verification_status));
  $('#pharmacyRows').innerHTML=filtered.map(p=>row(p)).join('');
  $('#pharmacyEmpty').classList.toggle('hidden',!!filtered.length);
}
$('#view-accounts .filters').oninput=renderAccounts;
$('#view-pharmacies .filters').oninput=renderStores;
const loaders = {
  async accounts() {
    const data=await allPages('/api/admin/accounts');
    accounts=data.map(a=>({...a,kind:({PHARMACY:'owner',ADMIN:'admin',CUSTOMER:'customer'})[a.role],state:active(a.is_active)?'active':'locked'}));
    update('#statAccounts',accounts.length);
    update('#statActive',accounts.filter(a=>a.state==='active').length);
    renderAccounts();
  },
  async pharmacies() {
    pharmacies=await allPages('/api/admin/pharmacies?status=all');
    pharmacies.sort((a,b)=>Number(b.verification_status==='pending')-Number(a.verification_status==='pending') || b.id-a.id);
    renderStores();
  },
  async feedback() {
    const {data}=await apiRequest('/api/care/feedback');
    $('#demoFeedbackList').innerHTML=data.map(f=>`<article class="feedback-item"><b>${esc(roles[f.role] || f.role)} · ${esc(f.email)}</b>
      <small>${esc(new Date(f.created_at).toLocaleString('vi-VN'))}</small><p>${esc(f.body)}</p>
      <button class="small-button" data-feedback="${esc(String(f.id))}" data-resolved="${active(f.resolved)}">${active(f.resolved)?'Đã xử lý · Mở lại':'Đánh dấu đã xử lý'}</button></article>`).join('') || '<div class="feedback-empty"><span aria-hidden="true">✎</span><h3>Chưa có phản hồi</h3><p>Phản hồi từ khách hàng và chủ nhà thuốc sẽ xuất hiện tại đây.</p></div>';
    update('[data-view=feedback]', '✎　Phản hồi ('+data.filter(f=>!active(f.resolved)).length+')');
  },
  medicines:loadMedicines
};
const running = new Map();
function load(key) {
  if (!running.has(key)) running.set(key,loaders[key]().finally(()=>running.delete(key)));
  return running.get(key);
}
async function refresh(silent=false) {
  const keys=view==='overview'?['pharmacies','accounts','feedback']:[view].filter(k=>loaders[k]);
  if (!silent) update('#status',keys.length?'Đang tải…':'');
  const current=view;
  const results=await Promise.allSettled(keys.map(load));
  if (current!==view) return;
  const errors=results.flatMap((r,i)=>r.status==='rejected'?[titles[keys[i]]+' — '+r.reason.message]:[]);
  if (errors.length || !silent) update('#status',errors.join(' · '));
}
function navigate(key) {
  view=key;
  update('#pageTitle',titles[key]);
  for (const el of app.querySelectorAll('.view')) el.classList.toggle('active',el.id==='view-'+key);
  for (const el of app.querySelectorAll('.nav-item')) el.classList.toggle('active',el.dataset.view===key);
  window.scrollTo(0,0);
  refresh();
}
$('#reload').onclick=()=>refresh();
const autoRefresh=()=>{
  if (!document.hidden && !app.classList.contains('hidden') && ['overview','pharmacies','feedback'].includes(view)) refresh(true);
};
setInterval(autoRefresh,20000);
window.addEventListener('focus',autoRefresh);
const savingStores = new Set();
async function verifyStore(id, verification) {
  if (savingStores.has(id)) throw new Error('Hồ sơ đang được xử lý.');
  savingStores.add(id);
  const path = '/api/admin/pharmacies/' + id;
  try {
    update('#status','Đang cập nhật nhà thuốc #' + id + '…');
    let result;
    try {
      result = await apiRequest(path+'/verification',{method:'PATCH',body:{status:verification}});
    } catch (error) {
      if (error.status && error.status < 500) throw error;
      // A response may be lost after the transaction commits. Read before retrying.
      result = await apiRequest(path).catch(() => null);
      if (result?.data?.verification_status !== verification) throw error;
    }
    if (result?.data?.verification_status !== verification || String(result.data.id) !== id)
      throw new Error('Máy chủ chưa xác nhận thay đổi. Bấm Tải lại để kiểm tra.');
    await running.get('pharmacies')?.catch(()=>{});
    const store = pharmacies.find(p => String(p.id) === id);
    if (store) Object.assign(store,result.data);
    renderStores();
    const action = labels[verification]+' nhà thuốc '+result.data.name+' (#'+id+')';
    update('#status',action);
    record(action);
  } catch (error) {
    update('#status','Nhà thuốc #'+id+' — '+error.message);
    throw error;
  } finally { savingStores.delete(id); }
}
app.addEventListener('click',async event=>{
  const nav=event.target.closest('[data-view],[data-go]');
  if (nav) return navigate(nav.dataset.view || nav.dataset.go);
  const detailsButton = event.target.closest('[data-store-details]');
  if (detailsButton) {
    const pharmacy = pharmacies.find(store => String(store.id) === detailsButton.dataset.storeDetails);
    if (pharmacy) openPharmacyDetails(pharmacy, { approve: () => verifyStore(String(pharmacy.id),'approved'), loadDetails: async () => {
      const result = await apiRequest(`/api/admin/pharmacies/${pharmacy.id}`);
      return result.data;
    } });
    return;
  }
  const button=event.target.closest('[data-account],[data-store],[data-feedback]');
  if (!button || button.disabled) return;
  const {account,store,verification,feedback,resolved}=button.dataset;
  const key=account?'accounts':store?'pharmacies':'feedback';
  button.disabled=true;
  try {
    update('#status','Đang lưu…');
    let action;
    if (store) {
      button.textContent='Đang lưu…';
      try { await verifyStore(store,verification); }
      catch (error) {
        button.textContent=verification==='approved'?'Duyệt':'Từ chối';
        const cell=button.closest('td');
        let notice=cell.querySelector('[role=alert]');
        if (!notice) { notice=document.createElement('p'); notice.role='alert'; cell.append(notice); }
        notice.textContent=error.message;
      }
      return;
    } else if (account) {
      const enable=button.dataset.active==='true';
      await apiRequest('/api/v1/admin/users/'+account+'/active',{method:'PATCH',headers:{'Idempotency-Key':crypto.randomUUID()},body:{isActive:enable}});
      action=(enable?'Mở khóa':'Khóa')+' tài khoản '+account;
    } else {
      await apiRequest('/api/care/feedback/'+feedback,{method:'PATCH',body:{resolved:resolved!=='true'}});
      action=(resolved==='true'?'Mở lại':'Đã xử lý')+' phản hồi #'+feedback;
    }
    record(action);
    await running.get(key)?.catch(()=>{});
    await load(key);
    update('#status',action);
  } catch(error) { update('#status',error.message); }
  finally {button.disabled=false;}
});
$('#addAccountButton').onclick=()=>{
  const dialog=document.createElement('dialog');
  dialog.className='new-account';
  dialog.innerHTML=`<form><h2>Thêm tài khoản</h2><label>Họ tên<input required name="name" maxlength="80"></label>
    <label>Email<input type="email" required name="email"></label><label>Mật khẩu<input type="password" required minlength="8" name="password" autocomplete="new-password"></label>
    <label>Vai trò<select name="role"><option value="CUSTOMER">Khách hàng</option><option value="PHARMACY">Chủ nhà thuốc</option></select></label>
    <p role="alert"></p><button class="button light" type="button">Hủy</button> <button class="button primary" type="submit">Tạo tài khoản</button></form>`;
  document.body.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.querySelector('form').onsubmit=e=>submitForm(e,async body=>{
    await apiRequest('/api/v1/auth/register',{method:'POST',auth:false,body});
    dialog.close();
    record('Đã tạo tài khoản '+body.email);
    refresh();
  },dialog.querySelector('p'));
  dialog.showModal();
};
$('#logoutButton').onclick=async()=>{
  try { await signOut(); } finally { location.reload(); }
};
if (getSession()?.user?.role==='ADMIN') openWorkspace().catch(error=>{message.textContent=error.message;});
