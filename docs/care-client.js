import { apiRequest, getSession } from './api-client.js';

const ordersPath = '/api/care/orders';
let orders = [];
let revision = 0;
export function currentOrders() { return orders; }

export async function syncOrders() {
  const request = ++revision;
  const session = getSession();
  if (!session) { orders = []; return; }
  const { data } = await apiRequest(ordersPath);
  if (request !== revision || getSession()?.user.id !== session.user.id) return;
  if (JSON.stringify(data) !== JSON.stringify(orders)) {
    orders = data;
    window.dispatchEvent(new Event('orders-updated'));
  }
}

export async function createOrder(body) {
  const { id } = await apiRequest(ordersPath, { method: 'POST', body });
  await syncOrders();
  return orders.find(order => order.id === id);
}
export async function confirmOrder(id) {
  await apiRequest(ordersPath + '/' + encodeURIComponent(id) + '/confirm', { method: 'POST' });
  await syncOrders();
}
export function watchOrders(handler) {
  window.addEventListener('orders-updated', handler);
  const poll = () => {
    if (!document.hidden && ['CUSTOMER','PHARMACY'].includes(getSession()?.user.role)) {
      syncOrders().catch(error => console.warn('Đồng bộ đơn hàng', error.message));
    }
  };
  poll();
  setInterval(poll, 8000);
}
