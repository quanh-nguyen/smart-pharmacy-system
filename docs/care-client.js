import { apiRequest, getSession } from './api-client.js';

const ordersPath = '/api/care/orders';
let orders = [];
let revision = 0;
let owner, pending;
export function currentOrders() {
  return owner === getSession()?.user.id ? orders : [];
}

export async function syncOrders(force = false) {
  const id = getSession()?.user.id;
  if (owner !== id) {
    owner = id;
    orders = [];
    pending = undefined;
    revision++;
  }
  if (!id) return;
  // Slow reads must be allowed to complete even when the poll interval elapses.
  if (pending && !force) return pending;
  const request = ++revision;
  const read = apiRequest(ordersPath).then(({ data }) => {
    if (request !== revision || getSession()?.user.id !== id) return;
    if (JSON.stringify(data) !== JSON.stringify(orders)) {
      orders = data;
      window.dispatchEvent(new Event('orders-updated'));
    }
  });
  pending = read;
  try { await read; }
  finally { if (pending === read) pending = undefined; }
}

export async function createOrder(body) {
  const seller = getSession()?.user.id;
  const { id, order } = await apiRequest(ordersPath, { method: 'POST', body });
  if (getSession()?.user.id !== seller) throw new Error('Phiên đăng nhập đã thay đổi.');
  // Older launchers return only the id. Never repeat a successful POST.
  if (!order) {
    try { await syncOrders(true); } catch { /* The order is already saved. */ }
    const saved = orders.find(item => item.id === id);
    if (saved) return saved;
    throw Object.assign(new Error('Đã lưu đơn ' + id + '. Mở Lịch sử bán hàng để kiểm tra.'), { saved:true });
  }
  revision++;
  if (owner !== seller) { owner = seller; orders = []; }
  orders = [order, ...orders.filter(item => item.id !== id)];
  window.dispatchEvent(new Event('orders-updated'));
  return order;
}
export async function confirmOrder(id) {
  await apiRequest(ordersPath + '/' + encodeURIComponent(id) + '/confirm', { method: 'POST' });
  await syncOrders(true);
}
export function watchOrders(handler) {
  window.addEventListener('orders-updated', handler);
  const poll = () => {
    if (!document.hidden && ['CUSTOMER','PHARMACY'].includes(getSession()?.user.role)) {
      syncOrders().catch(error => console.warn('Đồng bộ đơn hàng', error.message));
    }
  };
  poll();
  window.addEventListener('focus', poll);
  window.addEventListener('pageshow', poll);
  document.addEventListener('visibilitychange', poll);
  setInterval(poll, 5000);
}
