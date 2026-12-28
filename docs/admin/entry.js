const button = document.querySelector('#loginForm button');
try {
  const { apiEnabled } = await import('../api-client.js');
  if (apiEnabled) await import('./backend-app.js?v=live6-pin10');
  else {
    document.querySelector('#adminEmail').value = 'admin@smartpharmacy.vn';
    document.querySelector('#adminPassword').value = 'admin123';
    document.querySelector('.demo-note').classList.remove('hidden');
    await import('./app.js?v=pin10');
  }
  button.textContent = 'Đăng nhập';
  button.disabled = false;
} catch {
  document.querySelector('#loginError').textContent = 'Không tải được trang quản trị. Nhấn Ctrl + F5 để tải lại.';
  button.textContent = 'Chưa sẵn sàng';
}
