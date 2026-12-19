import { readImage, loadImage } from './message-image.js';
import { installEnterToSend } from "./chat-keyboard.js";
import { apiRequest } from './api-client.js';
import { escapeHtml as esc } from './api-ui.js';

const stylesheet = document.createElement('link');
stylesheet.rel = 'stylesheet';
stylesheet.href = new URL('./messaging.css', import.meta.url);
document.head.append(stylesheet);

const date = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });

export function mountMessaging(root, { role, request = apiRequest, search = '', draft = '', onContact }) {
  const customer = role === 'customer';
  root.classList.add('pharmacy-messaging');
  root.innerHTML = `<div class="pm-toolbar">
    ${customer ? '<h2>Tin nhắn nhà thuốc</h2>' : ''}
    <button type="button" data-refresh>Làm mới</button></div>
    ${customer ? `<form data-find>
      <label>Nhà thuốc nhận tin<input name="query" maxlength="120" placeholder="Tên hoặc địa chỉ nhà thuốc" autocomplete="off"></label>
      <button type="submit">Tìm nhà thuốc</button>
    </form><div data-stores></div>` : ''}
    <p data-status role="status"></p>
    <div class="pm-layout">
      <div class="pm-conversations" data-threads aria-label="Hội thoại"></div>
      <div class="pm-thread">
        <div class="pm-thread-heading"><h3 data-peer>Chọn một hội thoại</h3>
          ${onContact ? '<button type="button" data-contact aria-label="Xem thông tin khách hàng" hidden>⋯</button>' : ''}
        </div>
        <button type="button" data-older hidden>Xem tin cũ hơn</button>
        <div class="pm-messages" data-messages aria-label="Nội dung hội thoại"></div>
        <form data-compose hidden>
          <label>Nội dung tin nhắn<textarea name="body" maxlength="1000" rows="2"></textarea></label>
          <label>Đính kèm ảnh<input type="file" name="image" accept="image/png,image/jpeg,image/webp,image/gif"></label>
          <button type="submit">Gửi tin nhắn</button>
        </form>
      </div>
    </div>`;
  const $ = selector => root.querySelector(selector);
  const api = (path, options) => request('/api/messaging' + path, options);
  const status = $('[data-status]');
  const compose = $('[data-compose]');
  installEnterToSend(compose.elements.body, compose);
  let active = null, threads = [], messages = [], more = false, disposed = false, draftText = draft;
  let generation = 0, refreshRequest = 0;
  const peer = thread => customer ? thread.pharmacyName : thread.customerName;
  function confirmCurrent(revision) { return !disposed && revision === generation; }

  function listThreads() {
    $('[data-threads]').innerHTML = threads.length ? threads.map(thread => `
      <button type="button" class="pm-contact" data-thread="${thread.id}" aria-pressed="${thread.id === active}">
        <strong>${esc(peer(thread))}</strong><small>${esc(thread.latestMessage || 'Chưa có tin nhắn')}</small>
      </button>`).join('') : '<p>Chưa có hội thoại.</p>';
  }

  function showMessages(scrollToLatest = true) {
    const target = $('[data-messages]');
    target.innerHTML = messages.length ? messages.map(message => `
      <div class="pm-message ${message.sender === role ? 'pm-own' : ''}">
        <span>${esc(message.body)}</span>
        ${message.hasImage ? `<img width="180" alt="Ảnh đính kèm" data-image="${message.id}">` : ''}<time>${date.format(new Date(message.sentAt))}</time>
      </div>`).join('') : '<p>Chưa có tin nhắn.</p>';
    target.querySelectorAll('img[data-image]').forEach(img => loadImage(img, img.dataset.image));
    $('[data-older]').hidden = !more;
    if (scrollToLatest) target.scrollTop = target.scrollHeight;
  }

  async function refresh({ reset = false } = {}) {
    const id = active;
    const revision = generation;
    const requestId = ++refreshRequest;
    const [inbox, thread] = await Promise.all([
      api('/threads'),
      id ? api(`/threads/${id}/messages`) : null,
    ]);
    if (!confirmCurrent(revision) || requestId !== refreshRequest) return;
    threads = inbox.data;
    listThreads();
    if (!thread) return;
    const selected = threads.find(item => item.id === id);
    if (selected) $('[data-peer]').textContent = peer(selected);
    const next = reset || !messages.length
      ? thread.data : [...messages.filter(message => message.id < (thread.data[0]?.id ?? Infinity)), ...thread.data];
    const changed = next.length !== messages.length || next.at(-1)?.id !== messages.at(-1)?.id;
    if (reset || !messages.length) more = thread.more;
    messages = next;
    if (reset || changed) showMessages();
  }

  async function openThread(id) {
    generation++;
    active = id;
    messages = [];
    more = false;
    compose.reset();
    const selected = threads.find(thread => thread.id === id);
    $('[data-peer]').textContent = selected ? peer(selected) : 'Hội thoại';
    compose.hidden = false;
    const contact = $('[data-contact]');
    if (contact) contact.hidden = !selected;
    if (draftText) {
      compose.elements.body.value = draftText.slice(0, 1000);
      draftText = '';
    }
    showMessages();
    await refresh({ reset: true });
  }

  function run(task, button) {
    const revision = generation;
    if (button) button.disabled = true;
    status.textContent = '';
    return task().catch(error => {
      if (!disposed && generation >= revision) status.textContent = error.message;
    }).finally(() => { if (button?.isConnected) button.disabled = false; });
  }

  root.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    if ('thread' in button.dataset) void run(() => openThread(Number(button.dataset.thread)), button);
    if ('store' in button.dataset) void run(async () => {
      const revision = ++generation;
      const { data } = await api('/threads', { method: 'POST', body: { pharmacyId: Number(button.dataset.store) } });
      if (confirmCurrent(revision)) await openThread(data.id);
    }, button);
    if ('contact' in button.dataset) {
      const selected = threads.find(thread => thread.id === active);
      if (selected) onContact?.(selected);
    }
    if ('refresh' in button.dataset) void run(() => refresh(), button);
    if ('older' in button.dataset && messages.length) void run(async () => {
      const revision = generation;
      const { data, more: hasMore } = await api(`/threads/${active}/messages?before=${messages[0].id}`);
      if (!confirmCurrent(revision)) return;
      messages = [...data, ...messages];
      more = hasMore;
      showMessages(false);
    }, button);
  };

  compose.onsubmit = event => {
    event.preventDefault();
    const text = compose.elements.body.value.trim();
    const file = compose.elements.image.files[0];
    if ((!text && !file) || !active) return;
    const revision = generation;
    void run(async () => {
      await api(`/threads/${active}/messages`, { method: 'POST', body: { body: text, image: await readImage(file) } });
      if (!confirmCurrent(revision)) return;
      if (compose.elements.body.value.trim() === text) compose.reset();
      await refresh();
    }, compose.querySelector('button'));
  };

  if (customer) {
    const find = $('[data-find]');
    find.elements.query.value = search;
    find.onsubmit = event => {
      event.preventDefault();
      void run(async () => {
        const { data } = await api(`/pharmacies?q=${encodeURIComponent(find.elements.query.value.trim())}`);
        if (disposed) return;
        $('[data-stores]').innerHTML = data.length ? data.map(store => `
          <button type="button" class="pm-contact" data-store="${store.id}">
            <strong>${esc(store.name)}</strong><small>${esc(store.address)}</small>
          </button>`).join('') : '<p>Không tìm thấy nhà thuốc đã đăng ký nhận tin nhắn.</p>';
      }, find.querySelector('button'));
    };
    if (search) find.requestSubmit();
  }

  void run(() => refresh());
  const timer = setInterval(() => {
    if (!document.hidden && root.getClientRects().length) void refresh().catch(() => {});
  }, 6000);
  return () => {
    disposed = true;
    clearInterval(timer);
    root.onclick = null;
    root.replaceChildren();
  };
}
