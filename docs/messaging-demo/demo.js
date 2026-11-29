import { mountMessaging } from '../messaging.js';

const pharmacy = { id: 7, name: 'Nhà thuốc An Tâm (Demo)', address: '12 Đường Mẫu, Hà Nội' };
const thread = { id: 1, pharmacyName: pharmacy.name, pharmacyAddress: pharmacy.address, customerName: 'Khách hàng #MẪU01' };
const messages = [
  { id: 1, sender: 'customer', body: 'Chào nhà thuốc, bên mình còn nước muối sinh lý loại 500 ml không ạ?', sentAt: new Date(Date.now() - 120000).toISOString() },
  { id: 2, sender: 'pharmacy', body: 'Chào bạn! Bên mình còn loại 500 ml. Bạn có thể ghé quầy để hỏi thêm nhé.', sentAt: new Date(Date.now() - 60000).toISOString() },
];

function demoRequest(role) {
  return async (path, options = {}) => {
    const { pathname, searchParams } = new URL(path, location.origin);
    if (pathname.endsWith('/pharmacies')) {
      const query = (searchParams.get('q') || '').toLowerCase();
      const found = `${pharmacy.name} ${pharmacy.address}`.toLowerCase().includes(query);
      return { data: found ? [pharmacy] : [] };
    }
    if (pathname.endsWith('/threads')) {
      if (options.method === 'POST') return { data: { id: thread.id } };
      return { data: [{ ...thread, latestMessage: messages.at(-1)?.body }] };
    }
    if (pathname.endsWith('/threads/1/messages')) {
      if (options.method === 'POST') {
        const message = { id: messages.length + 1, sender: role, body: options.body.body, sentAt: new Date().toISOString() };
        messages.push(message);
        return { data: { id: message.id } };
      }
      const before = Number(searchParams.get('before')) || Infinity;
      const selected = messages.filter(message => message.id < before);
      return { data: selected.slice(-50), more: selected.length > 50 };
    }
    throw new Error('Không tìm thấy mục demo.');
  };
}

mountMessaging(document.querySelector('#customer'), { role: 'customer', request: demoRequest('customer') });
mountMessaging(document.querySelector('#owner'), { role: 'pharmacy', request: demoRequest('pharmacy') });
