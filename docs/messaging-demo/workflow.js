const profilePrefix = 'sp_demo_customer_profile:';
const orderPrefix = 'sp_demo_order_confirmation:';
const feedbackKey = 'sp_demo_feedback_v1';

export const accountKey = value => String(value || '').trim().toLowerCase();

function read(key) {
  const value = localStorage.getItem(key);
  return value === null ? null : JSON.parse(value);
}

export function customerProfile(email) {
  return read(profilePrefix + accountKey(email)) || {};
}

export function saveCustomerProfile(email, values) {
  const { phone, address, history, allergies, shareWith, consent } = values;
  const recipient = consent ? accountKey(shareWith) : '';
  if (consent && !recipient) throw new Error('Hãy nhập email nhà thuốc được phép xem thông tin.');
  localStorage.setItem(profilePrefix + accountKey(email), JSON.stringify({
    phone: phone.trim(), address: address.trim(), history: history.trim(), allergies: allergies.trim(),
    shareWith: recipient,
  }));
}

export function sharedHealth(customerEmail, ownerEmail) {
  if (!customerEmail || !ownerEmail) return null;
  const profile = customerProfile(customerEmail);
  if (profile.shareWith !== accountKey(ownerEmail)) return null;
  return { history: profile.history, allergies: profile.allergies };
}

export function saveFeedback(role, email, body) {
  const text = body.trim();
  if (!text) throw new Error('Hãy nhập nội dung phản hồi.');
  const previous = listFeedback();
  localStorage.setItem(feedbackKey, JSON.stringify([
    { role, email: accountKey(email), body: text, createdAt: new Date().toISOString() }, ...previous,
  ]));
}

export function listFeedback() {
  return read(feedbackKey) || [];
}

export function listDemoOrders(role, email) {
  const identity = accountKey(email);
  if (!identity) return [];
  return Object.keys(localStorage).filter(key => key.startsWith(orderPrefix))
    .map(read).filter(order => order && order[role === 'customer' ? 'customerEmail' : 'ownerEmail'] === identity)
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt));
}

function recipientExists(email) {
  return (read('smartPharmacyAccounts') || []).some(account =>
    account.role === 'customer' && accountKey(account.email) === accountKey(email));
}

export function sendDemoOrder(draft) {
  const customerEmail = accountKey(draft.customerEmail);
  if (!recipientExists(customerEmail)) {
    throw new Error('Chưa thấy tài khoản khách hàng này. Hãy mở tài khoản khách demo trên cùng trình duyệt.');
  }
  const key = orderPrefix + draft.id;
  if (read(key)) throw new Error('Đơn này đã được gửi.');
  const order = { ...draft, ownerEmail: accountKey(draft.ownerEmail), customerEmail, state: 'awaiting_customer' };
  localStorage.setItem(key, JSON.stringify(order));
  return order;
}

export function advanceDemoOrder(id, role, email) {
  const key = orderPrefix + id;
  const order = read(key);
  const customer = role === 'customer';
  const expected = customer ? 'awaiting_customer' : 'customer_confirmed';
  const participant = customer ? 'customerEmail' : 'ownerEmail';
  if (!order || order[participant] !== accountKey(email) || order.state !== expected) {
    throw new Error('Đơn chưa sẵn sàng cho bước xác nhận này.');
  }
  const now = new Date().toISOString();
  const next = customer
    ? { ...order, state: 'customer_confirmed', customerConfirmedAt: now }
    : { ...order, state: 'issued', confirmedAt: now };
  localStorage.setItem(key, JSON.stringify(next));
  return next;
}

export function watchDemoOrders(handler) {
  window.addEventListener('storage', event => {
    if (event.key?.startsWith(orderPrefix)) handler();
  });
}

export function invoiceData(order) {
  const pharmacy = order.pharmacy || { name: 'Nhà thuốc', address: '' };
  const fulfillment = order.fulfillment === 'delivery' ? 'delivery' : 'pickup';
  const items = Array.isArray(order.items) ? order.items : [order];
  return {
    ...order, pharmacy, customer: order.customer || 'Khách lẻ', fulfillment,
    address: fulfillment === 'delivery' ? order.address : pharmacy.address,
    isDemo: true, status: 'Đã xác nhận · Demo', paymentStatus: 'Chưa thanh toán', paymentInstruction: '',
    items: items.map(item => ({
      name: item.product, quantity: item.quantity, price: item.unitPrice,
      total: item.quantity * item.unitPrice + (item.vat || 0), vatRate: item.vatRate, vat: item.vat,
    })),
    subtotal: order.subtotal ?? order.total, vat: order.vat, shipping: 0,
  };
}
