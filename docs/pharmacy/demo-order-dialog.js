import { apiEnabled } from '../api-client.js';
import { escapeHtml as esc } from '../api-ui.js';
import { invoiceMarkup } from '../invoice-markup.js';
import { advanceDemoOrder, invoiceData, listDemoOrders, sendDemoOrder, watchDemoOrders } from '../order-service.js';

const storageKey = 'smartPharmacyManualDemoOrders_v1';
const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export function installDemoOrderDialog({ getOwnerEmail, getPharmacy, onConfirmed }) {
  const dialog = document.querySelector('#createDemoOrderDialog');
  const form = document.querySelector('#createDemoOrderForm');
  const itemList = document.querySelector('#demoOrderItems');
  const itemTemplate = document.querySelector('#demoOrderItemTemplate');
  const totalOutput = document.querySelector('#demoOrderTotal');
  const result = document.querySelector('#demoOrderResult');

  const review = document.querySelector('#reviewDemoOrder');
  const reviewStatus = document.querySelector('#reviewDemoOrderStatus');
  const invoice = document.querySelector('#viewDemoInvoice');
  const history = document.querySelector('#manualOrderHistory');
  const addressField = document.querySelector('#demoOrderAddressField');
  const fulfillmentLabel = method => method === 'delivery' ? 'Giao tận nơi' : 'Nhận tại nhà thuốc';
  let draft = null;
  if (apiEnabled) addressField.insertAdjacentHTML('beforebegin',
    '<div class="field full" hidden><label for="pickupAddress">Địa chỉ khách đến nhận hàng</label><input name="pickupAddress" id="pickupAddress" maxlength="255" placeholder="Nhập địa chỉ khi chưa có hồ sơ nhà thuốc"></div>');
  function syncPickup() {
    if (!apiEnabled) return;
    const input = form.elements.pickupAddress;
    const needed = form.elements.fulfillment.value === 'pickup' && !getPharmacy()?.address;
    input.parentElement.hidden = !needed;
    input.required = needed;
  }
  form.elements.fulfillment.addEventListener('change', syncPickup);
  const publish = document.querySelector('#confirmDemoOrderButton');

  function showStage(stage) {
    form.hidden = stage !== 'edit';
    review.hidden = stage !== 'review';
    invoice.hidden = stage !== 'invoice';
    document.querySelector('#createDemoOrderTitle').textContent = {
      edit: 'Tạo đơn hàng', review: 'Kiểm tra lại đơn hàng', invoice: apiEnabled ? 'Hóa đơn' : 'Hóa đơn demo',
    }[stage];
    document.querySelector('#createDemoOrderHint').textContent = {
      edit: (apiEnabled ? '' : 'Chỉ dùng dữ liệu mẫu. ') + 'Bấm Kiểm tra đơn hàng để gửi bản kiểm tra cho khách.',
      review: apiEnabled ? 'Khách hàng phải xác nhận trước khi nhà thuốc phát hành hóa đơn.' : 'Khách hàng phải xác nhận trước khi nhà thuốc phát hành hóa đơn demo.',
      invoice: apiEnabled ? 'Đơn đã lưu trong lịch sử bán hàng.' : 'Đơn đã lưu trong lịch sử trên trình duyệt này.',
    }[stage];
  }

  function itemsOf(order) {
    return Array.isArray(order.items) ? order.items : [order];
  }

  function showHistory() {
    const ownerEmail = getOwnerEmail();
    try {
      const orders = ownerEmail ? [...listDemoOrders('pharmacy', ownerEmail),
        ...readOrders().filter(order => order.ownerEmail === ownerEmail)] : [];
      history.innerHTML = orders.length ? `<ul class="sales-history">${orders.map((order, index) => `<li>
        <strong>${esc(order.id)}</strong><span>${esc(order.customer || 'Khách lẻ')} · ${itemsOf(order).length} sản phẩm</span>
        <strong>${money.format(order.total)}</strong>
        ${order.state === 'awaiting_customer' ? '<span>Chờ khách xác nhận</span>'
          : order.state === 'customer_confirmed' ? `<button class="button button-primary" type="button" data-publish-index="${index}">Phát hành hóa đơn</button>`
          : `<button class="button button-ghost" type="button" data-invoice-index="${index}">Xem hóa đơn</button>`}
      </li>`).join('')}</ul>` : '<p>Chưa có đơn hàng đã tạo.</p>';
      history.onclick = event => {
        const button = event.target.closest('[data-invoice-index], [data-publish-index]');
        if (!button || getOwnerEmail() !== ownerEmail || dialog.open) return;
        const order = orders[Number(button.dataset.invoiceIndex ?? button.dataset.publishIndex)];
        if (button.hasAttribute('data-publish-index')) {
          draft = order;
          showReview(order);
          dialog.showModal();
          return;
        }
        document.querySelector('#demoSavedInvoiceContent').innerHTML = invoiceMarkup(invoiceData(order));
        showStage('invoice');
        dialog.showModal();
      };
    } catch {
      history.textContent = 'Chưa đọc được lịch sử đơn hàng.';
      history.onclick = null;
    }
  }

  function readOrders() {
    if (apiEnabled) return [];
    const orders = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(orders)) throw new Error('Invalid order storage');
    return orders;
  }

  function readItems() {
    return [...itemList.children].map(row => ({
      product: row.querySelector('[name=product]').value.trim(),
      quantity: row.querySelector('[name=quantity]').valueAsNumber,
      unitPrice: row.querySelector('[name=unitPrice]').valueAsNumber,
      vatRate: row.querySelector('[name=vatRate]').valueAsNumber,
    }));
  }

  function orderTotal(items) {
    return items.reduce((sum, item) => sum + item.quantity * item.unitPrice + Math.round(item.quantity * item.unitPrice * item.vatRate / 100), 0);
  }

  function updateTotal() {
    const total = orderTotal(readItems());
    totalOutput.textContent = Number.isSafeInteger(total) ? money.format(total) : '—';
  }

  function labelRows() {
    const rows = [...itemList.children];
    rows.forEach((row, index) => {
      row.querySelector('legend').textContent = `Sản phẩm ${index + 1}`;
      const remove = row.querySelector('[data-remove-item]');
      remove.hidden = rows.length === 1;
      remove.setAttribute('aria-label', `Xóa sản phẩm ${index + 1}`);
    });
  }

  function addItem() {
    const row = itemTemplate.content.firstElementChild.cloneNode(true);
    itemList.append(row);
    labelRows();
    updateTotal();
    return row.querySelector('[name=product]');
  }

  function updateAddressField() {
    const delivery = form.elements.fulfillment.value === 'delivery';
    addressField.hidden = !delivery;
    form.elements.deliveryAddress.disabled = !delivery;
    form.elements.deliveryAddress.required = delivery;
  }

  function resetForm() {
    form.reset();
    updateAddressField();
    itemList.replaceChildren();
    return addItem();
  }

  document.querySelector('#createDemoOrderButton').onclick = () => {
    const email = getOwnerEmail();
    if (!email || dialog.open) return;
    send.disabled = false;
    send.textContent = 'Kiểm tra đơn hàng';
    const firstItem = resetForm();
    syncPickup();
    result.textContent = '';
    showStage('edit');
    dialog.showModal();
    firstItem.focus();
  };

  document.querySelector('#addDemoOrderItem').onclick = () => addItem().focus();
  itemList.onclick = event => {
    const remove = event.target.closest('[data-remove-item]');
    if (!remove || itemList.children.length === 1) return;
    const row = remove.closest('fieldset');
    const next = row.nextElementSibling || row.previousElementSibling;
    row.remove();
    labelRows();
    updateTotal();
    next.querySelector('[name=product]').focus();
  };

  document.querySelector('#closeDemoOrderButton').onclick = () => dialog.close();
  document.querySelector('#closeSavedInvoiceButton').onclick = () => dialog.close();
  document.querySelector('#logoutButton, #logout').addEventListener('click', () => {
    draft = null;
    history.replaceChildren();
    history.onclick = null;
    document.querySelector('#demoSavedInvoiceContent').replaceChildren();
    dialog.close();
  });
  dialog.addEventListener('close', () => { draft = null; });
  document.querySelector('#editDemoOrderButton').onclick = () => dialog.close();
  publish.onclick = async () => {
    if (!draft) return;
    try {
      await advanceDemoOrder(draft.id, 'pharmacy', getOwnerEmail());
      dialog.close();
      onConfirmed();
    } catch (error) {
      reviewStatus.textContent = error.message;
    }
  };

  function showReview(order) {
    showStage('review');
    document.querySelector('#editDemoOrderButton').textContent = 'Đóng';
    publish.disabled = order.state !== 'customer_confirmed';
    reviewStatus.textContent = publish.disabled ? 'Đã gửi bản kiểm tra. Đang chờ khách xác nhận.' :
      (apiEnabled ? 'Khách đã xác nhận. Bạn có thể phát hành hóa đơn.' : 'Khách đã xác nhận. Bạn có thể phát hành hóa đơn demo.');
    document.querySelector('#reviewDemoOrderContent').innerHTML = `
      <div class="order-review-info"><div><strong>Nhà thuốc</strong><p>${esc(order.pharmacy.name)}</p><p>${esc(order.pharmacy.address)}</p></div>
        <div><strong>Khách hàng</strong><p>${esc(order.customer || 'Khách lẻ')}</p><p>${esc(order.customerEmail)}</p></div>
        <div><strong>Hình thức nhận hàng</strong><p>${fulfillmentLabel(order.fulfillment)}</p>
          ${order.fulfillment === 'delivery' ? `<p>${esc(order.address)}</p>` : ''}</div></div>
      <div class="order-review-table"><table><thead><tr>
        <th scope="col">Sản phẩm</th><th scope="col">SL</th><th scope="col">Đơn giá</th><th scope="col">Thuế GTGT</th><th scope="col">Thành tiền</th>
      </tr></thead><tbody>${order.items.map(item => `<tr>
        <td>${esc(item.product)}</td><td>${item.quantity}</td><td>${money.format(item.unitPrice)}</td>
        <td>${item.vatRate}% · ${money.format(item.vat)}</td>
        <td>${money.format(item.quantity * item.unitPrice + item.vat)}</td>
      </tr>`).join('')}</tbody></table></div>
      <p class="order-review-total">Tổng thanh toán <strong>${money.format(order.total)}</strong></p>`;
  }

  watchDemoOrders(() => {
    const ownerEmail = getOwnerEmail();
    if (!ownerEmail) return;
    showHistory();
    if (dialog.open && draft && !review.hidden) {
      const current = listDemoOrders('pharmacy', ownerEmail).find(order => order.id === draft.id);
      if (current?.state === 'issued') dialog.close();
      else if (current) showReview(current);
    }
  });
  form.addEventListener('input', updateTotal);
  form.elements.fulfillment.addEventListener('change', updateAddressField);
  const send = form.querySelector('button[type=submit]');
  dialog.addEventListener('cancel', event => {
    if (document.querySelector('#closeDemoOrderButton').disabled) event.preventDefault();
  });
  form.addEventListener('invalid', event => {
    result.textContent = 'Kiểm tra lại ' + (event.target.labels?.[0]?.textContent.trim() || 'thông tin đơn hàng') + '.';
  }, true);
  form.onsubmit = async event => {
    event.preventDefault();
    if (send.disabled) return;
    const ownerEmail = getOwnerEmail();
    if (!ownerEmail) { result.textContent = 'Phiên đã hết hạn. Hãy đăng nhập lại.'; return; }
    const items = readItems();
    if (items.some(item => !item.product)) {
      result.textContent = 'Hãy nhập tên cho từng sản phẩm.';
      return;
    }
    const total = orderTotal(items);
    if (!Number.isSafeInteger(total)) {
      result.textContent = 'Tổng tiền vượt mức có thể lưu.';
      return;
    }
    const fulfillment = form.elements.fulfillment.value;
    const deliveryAddress = form.elements.deliveryAddress.value.trim();
    if (fulfillment === 'delivery' && !deliveryAddress) {
      result.textContent = 'Hãy nhập địa chỉ giao hàng.';
      form.elements.deliveryAddress.focus();
      return;
    }
    const profile = getPharmacy() || {};
    const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const order = {
      id: apiEnabled ? null : `DH-DEMO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      ownerEmail,
      customerEmail: form.elements.customerEmail.value,
      ...(apiEnabled ? { pickupAddress: form.elements.pickupAddress.value.trim() } : {}),
      customer: form.elements.customer.value.trim(),
      pharmacy: { name: profile.name || 'Nhà thuốc', address: profile.address || '' },
      fulfillment, address: fulfillment === 'delivery' ? deliveryAddress : profile.address || '',
      items: items.map(item => ({ ...item, vat: Math.round(item.quantity * item.unitPrice * item.vatRate / 100) })),
      subtotal, total, vat: total - subtotal, createdAt: new Date().toISOString(),
      invoiceDetails: {
        sellerTaxId: form.elements.sellerTaxId.value.trim(),
        buyerTaxId: form.elements.buyerTaxId.value.trim(),
        buyerAddress: form.elements.buyerAddress.value.trim(),
      },
    };
    send.disabled = true;
    send.textContent = 'Đang gửi…';
    result.textContent = 'Đang gửi bản kiểm tra cho khách hàng…';
    document.querySelector('#closeDemoOrderButton').disabled = true;
    let saved = false;
    try {
      draft = await sendDemoOrder(order);
      saved = true;
      showReview(draft);
      dialog.scrollTop = 0;
      document.querySelector('#editDemoOrderButton').focus({preventScroll:true});
    } catch (error) {
      saved ||= !!error.saved;
      showStage('edit');
      result.textContent = saved && !error.saved ? 'Đã lưu đơn. Vui lòng xem lịch sử bán hàng.' :
        error.status === 403 && error.message.includes('đã duyệt') ? 'Máy chủ đang chạy bản cũ. Hãy cập nhật PharmaLink rồi thử lại.' :
        error.name === 'TimeoutError' ? 'Chưa nhận được xác nhận. Kiểm tra lịch sử trước khi gửi lại.' :
        error.message || 'Không gửi được đơn hàng.';
      result.scrollIntoView({block:'nearest'});
    } finally {
      send.disabled = saved;
      send.textContent = saved ? 'Đã gửi' : 'Kiểm tra đơn hàng';
      document.querySelector('#closeDemoOrderButton').disabled = false;
    }
  };
  return showHistory;
}
