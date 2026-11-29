import { escapeHtml as esc, money } from '../api-ui.js';
import { invoiceMarkup } from '../invoice-markup.js';

const pharmacy = { name: 'Nhà thuốc An Tâm (Demo)', address: '12 Đường Mẫu, Hà Nội' };
const products = [
  { name: 'Nước muối sinh lý 0,9%', unit: 'Chai 500 ml', price: 18000 },
  { name: 'Khẩu trang y tế', unit: 'Hộp 50 chiếc', price: 32000 },
  { name: 'Băng cá nhân', unit: 'Hộp 20 miếng', price: 22000 },
];
const timestamp = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const $ = selector => document.querySelector(selector);
const orders = [];
const unread = new Set();

function makeOrder(number, quantities, { offset = 0, delivery = false, completed = false } = {}) {
  const items = quantities.flatMap((quantity, index) => {
    const product = products[index];
    return quantity ? [{ ...product, quantity, total: product.price * quantity }] : [];
  });
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const shipping = delivery ? 15000 : 0;
  const createdAt = new Date(Date.now() - offset).toISOString();
  return {
    id: `DH-DEMO-${String(number).padStart(3, '0')}`, createdAt, pharmacy, items, subtotal, shipping,
    total: subtotal + shipping, isDemo: true, customer: 'Nguyễn An (Demo)',
    fulfillment: delivery ? 'delivery' : 'pickup',
    address: delivery ? '25 Đường Minh Họa, Hà Nội' : pharmacy.address,
    status: completed ? 'Đã hoàn tất' : 'Chờ xác nhận',
    paymentStatus: completed ? 'Thanh toán mẫu đã ghi nhận' : 'Chưa thanh toán',
  };
}

orders.push(
  makeOrder(2, [2, 1, 0], { offset: 12 * 60000, delivery: true }),
  makeOrder(1, [0, 1, 2], { offset: 86400000, completed: true }),
);
unread.add(orders[0].id);

function render() {
  $('#customerOrderList').innerHTML = orders.map(order => `
    <article class="demo-order-card">
      <div><strong>${order.id}</strong><span class="demo-order-meta">${order.status}</span></div>
      <p>${order.items.map(item => `${esc(item.name)} × ${item.quantity}`).join(' · ')}</p>
      <div><strong>${money(order.total)}</strong><button class="demo-button" type="button" data-invoice="${order.id}">Xem hóa đơn</button></div>
    </article>`).join('');
  $('#sellerNotifications').innerHTML = unread.size ? `
    <div class="demo-order-notice">
      <strong>${unread.size} đơn mới</strong>
      <div>${[...unread].map(id => `<button class="demo-button demo-secondary" type="button" data-order="${id}">Mở đơn ${id}</button>`).join('')}</div>
    </div>` : '<p class="demo-order-meta">Bạn đã xem hết đơn mới.</p>';
  $('#sellerOrderList').innerHTML = orders.map(order => `
    <article class="demo-order-card">
      <div><strong>${order.id}</strong><span class="demo-order-meta">${timestamp.format(new Date(order.createdAt))}</span></div>
      <div><span>${order.status} · ${money(order.total)}</span>
        <button class="demo-button demo-secondary" type="button" data-order="${order.id}">Chi tiết đơn</button></div>
    </article>`).join('');
}

function showOrder(order) {
  unread.delete(order.id);
  $('#sellerOrderDetail').innerHTML = `
    <p><strong>${order.id}</strong> · ${order.status}</p>
    <p>${esc(order.customer)} · ${order.fulfillment === 'delivery' ? 'Giao tận nơi' : 'Nhận tại nhà thuốc'}</p>
    <ul>${order.items.map(item => `<li>${esc(item.name)} × ${item.quantity}</li>`).join('')}</ul>
    <p><strong>Tổng thanh toán ${money(order.total)}</strong></p>
    <button class="demo-button" type="button" data-invoice="${order.id}">Xem hóa đơn</button>`;
  render();
  $('#sellerOrderDialog').showModal();
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-order], [data-invoice]');
  if (!button) return;
  const order = orders.find(item => item.id === (button.dataset.order || button.dataset.invoice));
  if (!order) return;
  if (button.dataset.order) {
    showOrder(order);
    return;
  }
  $('#demoInvoiceContent').innerHTML = invoiceMarkup(order);
  $('#invoiceDialog').showModal();
});

$('#addDemoOrder').onclick = () => {
  const order = makeOrder(orders.length + 1, [1, 0, 2]);
  orders.unshift(order);
  unread.add(order.id);
  render();
};
$('#printDemoInvoice').onclick = () => window.print();
render();
