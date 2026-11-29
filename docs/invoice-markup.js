const money = (value) => `${Number(value).toLocaleString("vi-VN")} ₫`;
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

export function invoiceMarkup(order) {
  const date = new Date(order.createdAt).toLocaleString("vi-VN");
  const confirmed = order.isDemo && Boolean(order.confirmedAt);
  const payment = order.paymentInstruction ?? (order.fulfillment === "delivery"
    ? "Thanh toán trực tiếp khi nhận hàng (COD)" : "Thanh toán trực tiếp tại nhà thuốc");
  return `<article class="invoice-sheet">
    <div class="invoice-top"><div><div class="invoice-brand">✚ Smart Pharmacy</div><h3>${order.isDemo ? "HÓA ĐƠN DEMO" : "HÓA ĐƠN ĐẶT HÀNG"}</h3><p>${escapeHtml(order.pharmacy.name)}</p><p>${escapeHtml(order.pharmacy.address)}</p></div><div><p><strong>${escapeHtml(order.id)}</strong></p><p>${escapeHtml(date)}</p><span class="invoice-status${confirmed ? " is-confirmed" : ""}">${escapeHtml(order.isDemo ? order.status : order.paymentStatus)}</span><p>${escapeHtml(order.isDemo ? order.paymentStatus : order.status)}</p>${confirmed ? `<p>Xác nhận lúc ${escapeHtml(new Date(order.confirmedAt).toLocaleString("vi-VN"))}</p>` : ""}</div></div>
    <div class="invoice-customer"><div><h4>KHÁCH HÀNG</h4><p><strong>${escapeHtml(order.customer)}</strong></p><p>${escapeHtml(order.customerPhone)}</p>${order.customerEmail ? `<p>${escapeHtml(order.customerEmail)}</p>` : ""}</div><div><h4>${order.fulfillment === "delivery" ? "GIAO TẬN NƠI" : "NHẬN TẠI NHÀ THUỐC"}</h4><p>${escapeHtml(order.address)}</p>${payment ? `<p>${escapeHtml(payment)}</p>` : ''}</div></div>
    ${order.deliveryLocation?.precision === 'street' ? '<p>Đường/khu vực đã đối chiếu bản đồ; địa chỉ chi tiết nhập thủ công được khách hàng xác nhận.</p>' : ''}
    ${order.deliveryLocation?.precision === 'position' ? '<p>Vị trí giao hàng lấy từ định vị; thông tin số nhà/tòa/căn hộ được người nhận xác nhận.</p>' : ''}
    <div class="invoice-table-wrap"><table class="invoice-table"><thead><tr><th>Sản phẩm</th><th>SL</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead><tbody>${order.items.map((item) => `<tr><td>${escapeHtml(item.name)}<br><small>${escapeHtml(item.unit)}</small></td><td>${item.quantity}</td><td>${money(item.price)}</td><td>${money(item.total)}</td></tr>`).join("")}</tbody></table></div>
    <div class="invoice-totals"><div><span>Tạm tính</span><strong>${money(order.subtotal)}</strong></div><div><span>Phí giao hàng</span><strong>${money(order.shipping)}</strong></div><div><span>Tổng thanh toán</span><strong>${money(order.total)}</strong></div></div>
    ${order.note ? `<p><strong>Ghi chú:</strong> ${escapeHtml(order.note)}</p>` : ""}
    <p class="invoice-footnote">${order.isDemo ? "Giao dịch demo chỉ lưu trên trình duyệt này, chưa gửi đến nhà thuốc và không thu tiền thật. Hóa đơn minh họa, không phải hóa đơn thuế." : "Bản tóm tắt đơn hàng được lưu trên hệ thống, không phải hóa đơn thuế hay xác nhận thanh toán."}</p>
  </article>`;
}
