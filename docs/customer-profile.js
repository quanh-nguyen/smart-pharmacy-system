import { apiRequest, getSession, signIn, signOut } from './api-client.js';
import { syncOrders } from './care-client.js';

export function customer() {
  const user = getSession()?.user;
  return user?.role === 'CUSTOMER' ? user : null;
}

export function installProfile(onChange) {
  const $ = selector => document.querySelector(selector);
  const dialog = $('[data-profile-dialog]');
  const form = $('[data-profile-form]');
  const button = $('[data-signin]');
  const submit = form.querySelector('[type=submit]');
  const fields = ['name', 'phone', 'address', 'history', 'allergies'];
  let profile = {}, loadingProfile = false;
  form.querySelector('p').remove();
  const notice = form.querySelector('p');
  notice.textContent = 'Nhà thuốc đã duyệt mà bạn gửi tin nhắn có thể xem tiền sử bệnh và dị ứng đã lưu.';
  form.querySelector('h2').textContent = 'Tài khoản khách hàng';
  form.querySelector('.detail-actions').insertAdjacentHTML('beforebegin', `
    <label>Mật khẩu<input name="password" type="password" required minlength="8" autocomplete="current-password"></label>
    <p role="alert"></p>`);
  form.querySelector('h2').insertAdjacentHTML('afterend', `
    <label>Thao tác<select name="mode"><option value="login">Đăng nhập</option>
    <option value="register">Đăng ký</option></select></label>`);
  button.insertAdjacentHTML('afterend', '<button type="button" class="button button-secondary" data-signout>Đăng xuất</button>');
  const logout = $('[data-signout]');
  const { mode, password, email } = form.elements;
  const errorBox = form.querySelector('[role=alert]');
  function modeChanged() {
    const editing = Boolean(customer());
    const login = !editing && mode.value === 'login';
    for (const field of fields) {
      const input = form.elements[field];
      input.disabled = login;
      input.parentElement.hidden = login;
    }
    notice.hidden = login;
    mode.parentElement.hidden = password.parentElement.hidden = editing;
    password.disabled = editing;
    password.autocomplete = login ? 'current-password' : 'new-password';
    email.readOnly = editing;
    submit.textContent = editing ? 'Lưu hồ sơ' : login ? 'Đăng nhập' : 'Đăng ký';
  }
  mode.onchange = modeChanged;
  function render() {
    const account = customer();
    logout.hidden = !account;
    button.disabled = loadingProfile;
    button.textContent = loadingProfile ? 'Đang tải hồ sơ…' : account ? 'Chỉnh sửa hồ sơ' : 'Đăng nhập / Đăng ký';
    $('[data-profile-name]').textContent = account ? profile.name || account.name || account.email : 'Chưa đăng nhập';
    $('[data-profile-role]').textContent = account?.email || 'Đăng nhập để xem hồ sơ của bạn.';
    const summary = $('[data-health-summary]');
    summary.replaceChildren();
    if (!account) return;
    for (const field of fields.slice(1)) {
      const line = document.createElement('p');
      line.textContent = form.elements[field].parentElement.firstChild.textContent + ': ' + (profile[field] || 'Chưa nhập');
      summary.append(line);
    }
  }
  async function load() {
    if (customer()) profile = (await apiRequest('/api/care/profile')).data;
    render();
  }
  button.onclick = () => {
    form.reset();
    errorBox.textContent = '';
    email.value = customer()?.email || '';
    for (const field of fields) form.elements[field].value = profile[field] || '';
    if (!form.elements.name.value) form.elements.name.value = customer()?.name || '';
    modeChanged();
    dialog.showModal();
  };
  $('[data-profile-cancel]').onclick = () => dialog.close();
  dialog.onclose = () => { password.value = ''; };
  logout.onclick = async () => {
    try { await signOut(); } finally { location.reload(); }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    const label = submit.textContent;
    if (!customer() && mode.value === 'login') submit.textContent = 'Đang đăng nhập…';
    try {
      const save = customer() || mode.value === 'register';
      if (!customer()) {
        await signIn(email.value.trim(), password.value, {
          register: mode.value === 'register', name: form.elements.name.value.trim(), role: 'CUSTOMER'
        });
        if (!customer()) { await signOut(); throw new Error('Hãy dùng tài khoản khách hàng.'); }
      }
      if (save) {
        const body = Object.fromEntries(fields.map(key => [key, form.elements[key].value]));
        profile = (await apiRequest('/api/care/profile', { method: 'PUT', body })).data;
      } else loadingProfile = true;
      dialog.close();
      render();
      const details = save ? Promise.resolve() : load().finally(() => {
        loadingProfile = false;
        render();
      });
      Promise.all([details, syncOrders()]).then(() => onChange()).catch(error => {
        $('[data-profile-status]').textContent = error.message;
      });
    } catch (error) {
      modeChanged();
      (dialog.open ? errorBox : $('[data-profile-status]')).textContent = error.message;
    } finally { submit.disabled = false; submit.textContent = label; }
  };
  render();
  load().catch(error => { render(); $('[data-profile-status]').textContent = error.message; });
  return render;
}
