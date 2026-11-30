import { escapeHtml } from '../api-ui.js';

const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
const currencyFormat = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export function renderSalesHistory(target, sales) {
  if (!sales.length) {
    target.innerHTML = '<p>Chưa có đơn bán thuốc đã hoàn tất.</p>';
    return;
  }

  target.innerHTML = `<ul class="sales-history">${sales.map(sale => {
    const date = new Date(sale.createdAt);
    return `<li>
      <strong>Đơn #${escapeHtml(sale.id)}</strong>
      <span>${escapeHtml(sale.customerName || 'Khách hàng')}</span>
      <span>${Number.isFinite(date.getTime()) ? dateFormat.format(date) : 'Chưa có ngày đặt'}</span>
      <strong>${currencyFormat.format(Number(sale.totalAmount))}</strong>
    </li>`;
  }).join('')}</ul>`;
}
