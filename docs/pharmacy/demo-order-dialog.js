const storageKey = 'smartPharmacyManualDemoOrders_v1';
const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export function installDemoOrderDialog(getOwnerEmail) {
  const dialog = document.querySelector('#createDemoOrderDialog');
  const form = document.querySelector('#createDemoOrderForm');
  const itemList = document.querySelector('#demoOrderItems');
  const itemTemplate = document.querySelector('#demoOrderItemTemplate');
  const totalOutput = document.querySelector('#demoOrderTotal');
  const result = document.querySelector('#demoOrderResult');

  function readOrders() {
    const orders = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(orders)) throw new Error('Invalid order storage');
    return orders;
  }

  function readItems() {
    return [...itemList.children].map(row => ({
      product: row.querySelector('[name=product]').value.trim(),
      quantity: row.querySelector('[name=quantity]').valueAsNumber,
      unitPrice: row.querySelector('[name=unitPrice]').valueAsNumber,
    }));
  }

  function orderTotal(items) {
    return items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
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

  function resetForm() {
    form.reset();
    itemList.replaceChildren();
    return addItem();
  }

  document.querySelector('#createDemoOrderButton').onclick = () => {
    const email = getOwnerEmail();
    if (!email || dialog.open) return;
    const firstItem = resetForm();
    result.textContent = '';
    try {
      const latest = readOrders().find(order => order.ownerEmail === email);
      if (latest) {
        const label = Array.isArray(latest.items) ? `${latest.items.length} sản phẩm` : latest.product;
        result.textContent = `Đơn gần nhất: ${latest.id} · ${label} · ${money.format(latest.total)}`;
      }
    } catch {
      result.textContent = 'Chưa đọc được các đơn demo đã lưu.';
    }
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
  document.querySelector('#logoutButton').addEventListener('click', () => dialog.close());
  form.addEventListener('input', updateTotal);
  form.onsubmit = event => {
    event.preventDefault();
    const ownerEmail = getOwnerEmail();
    if (!ownerEmail) { dialog.close(); return; }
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
    const order = {
      id: `DH-DEMO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      ownerEmail,
      customer: form.elements.customer.value.trim(),
      items,
      total,
      createdAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify([order, ...readOrders()]));
      result.textContent = `Đã lưu ${order.id} · ${items.length} sản phẩm · ${money.format(order.total)}`;
      resetForm().focus();
    } catch {
      result.textContent = 'Không thể lưu đơn demo trên trình duyệt này.';
    }
  };
}
