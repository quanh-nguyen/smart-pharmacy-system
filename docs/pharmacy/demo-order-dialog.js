const storageKey = 'smartPharmacyManualDemoOrders_v1';
const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export function installDemoOrderDialog(getOwnerEmail) {
  const dialog = document.querySelector('#createDemoOrderDialog');
  const form = document.querySelector('#createDemoOrderForm');
  const totalOutput = document.querySelector('#demoOrderTotal');
  const result = document.querySelector('#demoOrderResult');

  function readOrders() {
    const orders = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(orders)) throw new Error('Invalid order storage');
    return orders;
  }

  function updateTotal() {
    const quantity = form.elements.quantity.valueAsNumber;
    const price = form.elements.unitPrice.valueAsNumber;
    totalOutput.textContent = Number.isFinite(quantity * price) ? money.format(quantity * price) : '—';
  }

  document.querySelector('#createDemoOrderButton').onclick = () => {
    const email = getOwnerEmail();
    if (!email || dialog.open) return;
    form.reset();
    updateTotal();
    result.textContent = '';
    try {
      const latest = readOrders().find(order => order.ownerEmail === email);
      if (latest) result.textContent = `Đơn gần nhất: ${latest.id} · ${latest.product} · ${money.format(latest.total)}`;
    } catch {
      result.textContent = 'Chưa đọc được các đơn demo đã lưu.';
    }
    dialog.showModal();
  };

  document.querySelector('#closeDemoOrderButton').onclick = () => dialog.close();
  document.querySelector('#logoutButton').addEventListener('click', () => dialog.close());
  form.addEventListener('input', updateTotal);
  form.onsubmit = event => {
    event.preventDefault();
    const ownerEmail = getOwnerEmail();
    if (!ownerEmail) { dialog.close(); return; }
    const { customer, product, quantity, unitPrice } = Object.fromEntries(new FormData(form));
    if (!product.trim()) {
      result.textContent = 'Hãy nhập tên thuốc hoặc sản phẩm.';
      return;
    }
    const order = {
      id: `DH-DEMO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      ownerEmail,
      customer: customer.trim(),
      product: product.trim(),
      quantity: Number(quantity),
      unitPrice: Number(unitPrice),
      total: Number(quantity) * Number(unitPrice),
      createdAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify([order, ...readOrders()]));
      result.textContent = `Đã lưu ${order.id} · ${money.format(order.total)}`;
      form.reset();
      updateTotal();
    } catch {
      result.textContent = 'Không thể lưu đơn demo trên trình duyệt này.';
    }
  };
}
