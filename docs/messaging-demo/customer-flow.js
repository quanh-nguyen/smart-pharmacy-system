import { escapeHtml as esc, money } from '../api-ui.js';
import { invoiceMarkup } from '../invoice-markup.js';
import { installDemoFeedback } from './feedback.js';
import { advanceDemoOrder, customerProfile, invoiceData, listDemoOrders, saveCustomerProfile, watchDemoOrders } from './workflow.js';

export function installCustomerDemoFlow(getEmail) {
  const $ = selector => document.querySelector(selector);
  const profileDialog = $('#demoCustomerProfileDialog');
  const profileForm = profileDialog.querySelector('form');
  const ordersButton = $('#demoCustomerOrdersButton');
  const orderDialog = $('#demoCustomerOrdersDialog');
  const orderList = $('#demoCustomerOrdersList');
  const invoice = $('#demoCustomerInvoice');
  const status = $('#demoCustomerOrderStatus');
  const seen = new Set();

  function renderOrders() {
    invoice.replaceChildren();
    try {
      const orders = listDemoOrders('customer', getEmail());
      orderList.innerHTML = orders.length ? orders.map(order => `
        <article class="demo-flow-order"><h3>${esc(order.pharmacy.name)}</h3>
        <p>${esc(order.id)} · ${order.fulfillment === 'delivery' ? 'Giao tận nơi' : 'Nhận tại nhà thuốc'}</p>
        ${order.address ? `<p>${esc(order.address)}</p>` : ''}
        <ul>${order.items.map(item => `<li>${esc(item.product)} × ${item.quantity} · ${money(item.unitPrice)} / sản phẩm</li>`).join('')}</ul>
        <p>Tiền thuế GTGT ${money(order.vat || 0)} · Tổng tiền <strong>${money(order.total)}</strong></p>
        ${order.state === 'awaiting_customer' ? `<button type="button" class="primary" data-confirm-order="${esc(order.id)}">Xác nhận đơn này</button>`
          : order.state === 'issued' ? `<button type="button" class="secondary-button" data-view-invoice="${esc(order.id)}">Xem hóa đơn</button>`
          : '<p>Đã xác nhận. Đang chờ nhà thuốc phát hành hóa đơn demo.</p>'}</article>`).join('')
        : '<p>Chưa có đơn từ nhà thuốc.</p>';
    } catch {
      orderList.textContent = 'Chưa đọc được đơn hàng trên trình duyệt này.';
    }
  }

  function refreshOrders(autoOpen = false) {
    const email = getEmail();
    if (!email) {
      if (orderDialog.open) orderDialog.close();
      if (profileDialog.open) profileDialog.close();
      orderList.replaceChildren();
      invoice.replaceChildren();
      return;
    }
    let pending = [];
    try { pending = listDemoOrders('customer', email).filter(order => order.state === 'awaiting_customer'); } catch {}
    ordersButton.textContent = pending.length ? `Đơn chờ xác nhận (${pending.length})` : 'Đơn & hóa đơn';
    if (orderDialog.open) renderOrders();
    if (autoOpen && pending.some(order => !seen.has(order.id)) && !document.querySelector('dialog[open], #authModal:not(.hidden)')) {
      pending.forEach(order => seen.add(order.id));
      status.textContent = 'Nhà thuốc vừa gửi đơn để bạn kiểm tra.';
      renderOrders();
      orderDialog.showModal();
    }
  }

  $('#demoCustomerProfileButton').onclick = () => {
    const email = getEmail();
    if (!email) return;
    const profileStatus = $('#demoCustomerProfileStatus');
    profileForm.reset();
    profileStatus.textContent = '';
    try {
      const saved = customerProfile(email);
      for (const key of ['phone', 'address', 'history', 'allergies', 'shareWith']) profileForm.elements[key].value = saved[key] || '';
      profileForm.elements.consent.checked = Boolean(saved.shareWith);
    } catch {
      profileStatus.textContent = 'Không đọc được hồ sơ đã lưu.';
    }
    profileDialog.showModal();
  };

  profileForm.onsubmit = event => {
    event.preventDefault();
    const email = getEmail();
    if (!email) return;
    try {
      saveCustomerProfile(email, Object.fromEntries(new FormData(profileForm)));
      $('#demoCustomerProfileStatus').textContent = 'Đã lưu hồ sơ demo.';
    } catch (error) {
      $('#demoCustomerProfileStatus').textContent = error.message || 'Chưa lưu được hồ sơ.';
    }
  };
  $('#closeDemoCustomerProfile').onclick = () => profileDialog.close();
  $('#closeDemoCustomerOrders').onclick = () => orderDialog.close();
  ordersButton.onclick = () => {
    if (!getEmail()) return;
    status.textContent = '';
    renderOrders();
    orderDialog.showModal();
  };
  document.addEventListener('demo-customer-view-invoice', event => {
    const order = listDemoOrders('customer', getEmail()).find(item => item.id === event.detail && item.state === 'issued');
    if (!order) return;
    renderOrders();
    invoice.innerHTML = invoiceMarkup(invoiceData(order));
    if (!orderDialog.open) orderDialog.showModal();
    invoice.scrollIntoView({ block: 'nearest' });
  });
  orderList.onclick = event => {
    const confirm = event.target.closest('[data-confirm-order]');
    const view = event.target.closest('[data-view-invoice]');
    try {
      if (confirm) {
        advanceDemoOrder(confirm.dataset.confirmOrder, 'customer', getEmail());
        status.textContent = 'Đã gửi xác nhận cho nhà thuốc.';
        refreshOrders();
      }
      if (view) {
        const order = listDemoOrders('customer', getEmail()).find(item => item.id === view.dataset.viewInvoice && item.state === 'issued');
        if (!order) return;
        invoice.innerHTML = invoiceMarkup(invoiceData(order));
        invoice.scrollIntoView({ block: 'nearest' });
      }
    } catch (error) {
      status.textContent = error.message;
    }
  };
  installDemoFeedback($('#demoCustomerFeedbackButton'), $('#demoCustomerFeedbackDialog'), 'customer', getEmail);
  watchDemoOrders(() => refreshOrders(true));
  return refreshOrders;
}
