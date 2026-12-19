import { apiRequest, allPages } from '../api-client.js';
import { escapeHtml as esc, money, submitForm } from '../api-ui.js';

const labels = {
  pending: 'Chờ duyệt', confirmed: 'Xác nhận', preparing: 'Chuẩn bị hàng',
  delivering: 'Đang giao', completed: 'Hoàn tất', rejected: 'Từ chối', cancelled: 'Hủy đơn'
};

export function installStoreOrders(container, status) {
  container.innerHTML = `<h2>Kho thuốc</h2><form id="inventoryForm">
    <label>Thuốc<select required name="medicine"></select></label>
    <label>Đơn giá<input type="number" min="1" name="price" required></label>
    <label>Số lượng<input type="number" min="0" name="quantity" required></label>
    <button type="submit">Lưu kho</button></form><div id="inventory"></div>
    <h2>Đơn khách đặt</h2><div id="orders"></div>`;
  const form = container.querySelector('form');
  const orders = container.querySelector('#orders');
  let storeId;
  async function stock() {
    const rows = await allPages('/api/pharmacies/' + storeId + '/inventory');
    container.querySelector('#inventory').innerHTML = rows.map(row =>
      `<p>${esc(row.name)} · ${money(row.price)} · Còn ${row.quantity}</p>`).join('');
  }
  form.onsubmit = event => submitForm(event, async values => {
    await apiRequest('/api/pharmacies/' + storeId + '/inventory/' + values.medicine, {
      method: 'PUT', body: { price: Number(values.price), quantity: Number(values.quantity) }
    });
    await stock();
  }, status);
  async function list(page = 1) {
    const result = await apiRequest('/api/orders?limit=20&page=' + page);
    orders.innerHTML = result.items.map(row => `<article>
      <b>${esc(row.customer?.name)} · ${money(row.totalAmount)}</b> · ${esc(labels[row.status])}
      <button data-detail="${row.id}">Chi tiết đơn #${row.id}</button><div></div></article>`).join('')
      + (page > 1 ? `<button data-page="${page-1}">Trang trước</button>` : '')
      + (result.total > page * 20 ? `<button data-page="${page+1}">Trang sau</button>` : '');
  }
  orders.onclick = async event => {
    const button = event.target.closest('button');
    if (!button) return;
    try {
      if (button.dataset.page) return await list(Number(button.dataset.page));
      const article = button.closest('article');
      const path = '/api/orders/' + article.querySelector('[data-detail]').dataset.detail;
      if (button.dataset.status) {
        await apiRequest(path + '/status', { method: 'PATCH', body: { status: button.dataset.status } });
        await Promise.all([list(), stock()]);
      } else {
        const order = await apiRequest(path);
        article.querySelector('div').innerHTML = `<p>${esc(order.shippingAddress)} · ${esc(order.phone)}</p>`
          + order.items.map(item => `<p>${esc(item.name)} × ${item.quantity}</p>`).join('')
          + order.allowedActions.map(action => `<button data-status="${esc(action)}">${esc(labels[action])}</button>`).join('');
      }
    } catch (error) { status.textContent = error.message; }
  };
  return async pharmacy => {
    container.hidden = pharmacy?.verification_status !== 'approved';
    if (container.hidden) return;
    storeId = pharmacy.id;
    const [medicines] = await Promise.all([allPages('/api/medicines'), stock(), list()]);
    form.elements.medicine.replaceChildren(...medicines.map(m => new Option([m.name, m.strength].filter(Boolean).join(' '), m.id)));
  };
}
