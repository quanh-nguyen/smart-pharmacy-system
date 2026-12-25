import { syncOrders } from './care-client.js';
import { apiEnabled } from './api-client.js';
import { installStyles, escapeHtml as esc, money } from './api-ui.js';
import { invoiceMarkup } from './invoice-markup.js';
import { advanceDemoOrder, invoiceData, listDemoOrders, watchDemoOrders } from './order-service.js';

// The static demo shares orders between customer and pharmacy tabs in this browser.
export function installCustomerOrders(getEmail) {
  const button = document.querySelector('[data-customer-orders]');
  const dialog = document.querySelector('#customerOrdersDialog');
  const list = dialog.querySelector('[data-customer-order-list]');
  const invoice = dialog.querySelector('[data-customer-invoice]');
  const status = dialog.querySelector('[role=status]');
  const seen = new Set();
  const notice = document.createElement('button');
  notice.className = 'button button-primary invoice-alert';
  notice.hidden = true;
  notice.onclick = () => button.click();
  if (apiEnabled) document.body.append(notice);
  const readKey = () => 'pharmalink-invoices:' + getEmail();
  function readInvoices() {
    try { return new Set(JSON.parse(sessionStorage.getItem(readKey()) || '[]')); }
    catch { return new Set(); }
  }
  function updateNotice() {
    const read = readInvoices();
    const count = getEmail() ? listDemoOrders('customer', getEmail())
      .filter(o => o.state === 'issued' && !read.has(o.id)).length : 0;
    notice.hidden = !count || dialog.open;
    notice.textContent = 'Hóa đơn chưa xem (' + count + ') →';
  }
  dialog.addEventListener('close', updateNotice);
  if (apiEnabled) {
    installStyles();
    dialog.querySelector('p').textContent = 'Đơn do nhà thuốc lập';
    invoice.insertAdjacentHTML('afterend', '<section><h3>Đơn tự đặt · <span id="customerHistoryCount"></span></h3><div id="customerOrderHistory"></div></section>');
    const reload = document.createElement('button');
    reload.className = 'button button-secondary';
    reload.textContent = 'Tải lại đơn hàng';
    dialog.querySelector('.create-order-actions').prepend(reload);
    async function reloadOrders() {
      reload.disabled = true;
      status.textContent = 'Đang cập nhật đơn hàng…';
      try { await syncOrders(true); status.textContent = ''; }
      catch (error) { status.textContent = 'Chưa cập nhật được đơn hàng. ' + error.message; }
      finally { reload.disabled = false; }
    }
    reload.onclick = reloadOrders;
    let shopping;
    dialog.addEventListener('load-orders', () => {
      updateNotice();
      reloadOrders();
      shopping ||= import('./customer-api.js').then(api => { api.setupCustomerOrdering(); return api; });
      shopping.then(api => api.renderApiHistory()).catch(error => { status.textContent = error.message; });
    });
  }

  function render() {
    invoice.replaceChildren();
    const read = readInvoices();
    const priority = o => o.state === 'issued' && !read.has(o.id) ? 0 : o.state === 'awaiting_customer' ? 1 : 2;
    const orders = [...listDemoOrders('customer', getEmail())].sort((a,b) => priority(a)-priority(b));
    list.innerHTML = orders.length ? orders.map(order => `<article class="demo-flow-order">
      <h3>${esc(order.pharmacy.name)}</h3><p>${esc(order.id)}</p>
      <p>${order.fulfillment === 'delivery' ? 'Giao tận nơi' : 'Nhận tại nhà thuốc'} · ${esc(order.address || '')}</p>
      <ul>${order.items.map(item => `<li>${esc(item.product)} × ${item.quantity} · ${money(item.unitPrice)}</li>`).join('')}</ul>
      <p>Thuế GTGT: ${money(order.vat || 0)} · Tổng tiền: <strong>${money(order.total)}</strong></p>
      ${order.state === 'awaiting_customer' ? `<button type="button" class="button button-primary" data-confirm-order="${esc(order.id)}">Xác nhận đơn hàng</button>`
        : order.state === 'issued' ? `<button type="button" class="button button-secondary" data-invoice="${esc(order.id)}">${read.has(order.id) ? 'Xem hóa đơn' : 'Xem hóa đơn mới'}</button>`
        : '<p>Đã xác nhận. Chờ nhà thuốc phát hành hóa đơn.</p>'}
    </article>`).join('') : '<p>Chưa có đơn hàng từ nhà thuốc.</p>';
  }

  function refresh(autoOpen = false) {
    try {
      updateNotice();
      const email = getEmail();
      if (!email) { if (dialog.open) dialog.close(); button.textContent = 'Đơn & hóa đơn'; return; }
      const pending = listDemoOrders('customer', email).filter(order => order.state === 'awaiting_customer');
      button.textContent = pending.length ? `Đơn chờ xác nhận (${pending.length})` : 'Đơn & hóa đơn';
      if (dialog.open) {
        render();
        if (list.querySelector('[data-invoice]') && status.textContent.includes('Nhà thuốc có thể')) status.textContent = '';
      }
      if (autoOpen && pending.some(order => !seen.has(order.id)) && !document.querySelector('dialog[open]')) {
        pending.forEach(order => seen.add(order.id)); render();
        status.textContent = 'Nhà thuốc vừa gửi đơn để bạn kiểm tra và xác nhận.';
        dialog.showModal(); dialog.dispatchEvent(new Event('load-orders'));
      }
    } catch { status.textContent = 'Chưa đọc được đơn hàng lưu trên trình duyệt này.'; }
  }

  button.onclick = () => {
    if (!getEmail()) {
      document.querySelector('[data-profile-status]').textContent = apiEnabled
        ? 'Hãy đăng nhập để nhận và xác nhận đơn hàng.'
        : 'Hãy tạo hồ sơ demo có email để nhận và xác nhận đơn hàng.';
      document.querySelector('[data-signin]').click(); return;
    }
    try { render(); status.textContent = ''; dialog.showModal(); dialog.dispatchEvent(new Event('load-orders')); }
    catch { status.textContent = 'Chưa đọc được đơn hàng.'; }
  };
  dialog.querySelector('[data-close-orders]').onclick = () => dialog.close();
  list.onclick = async event => {
    const confirm = event.target.closest('[data-confirm-order]');
    const view = event.target.closest('[data-invoice]');
    try {
      if (confirm) {
        await advanceDemoOrder(confirm.dataset.confirmOrder, 'customer', getEmail());
        render(); refresh(); status.textContent = 'Đã xác nhận. Nhà thuốc có thể phát hành hóa đơn.';
      }
      if (view) {
        const order = listDemoOrders('customer', getEmail()).find(item => item.id === view.dataset.invoice && item.state === 'issued');
        if (!order) return;
        const read = readInvoices();
        read.add(order.id);
        try { sessionStorage.setItem(readKey(), JSON.stringify([...read])); } catch {}
        view.textContent = 'Xem hóa đơn';
        invoice.innerHTML = invoiceMarkup(invoiceData(order)); invoice.scrollIntoView({ block: 'nearest' });
      }
    } catch (error) { status.textContent = error.message; }
  };
  watchDemoOrders(() => refresh(true));
  window.addEventListener('storage', event => {
    if (event.key === 'smart-pharmacy.demo.profile.v1') refresh(true);
  });
  refresh(true);
  return refresh;
}
