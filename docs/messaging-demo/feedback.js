import { saveFeedback } from '../order-service.js';

export function installDemoFeedback(button, dialog, role, getEmail) {
  const form = dialog.querySelector('form');
  const status = dialog.querySelector('[role="status"]');
  button.onclick = () => {
    form.reset();
    status.textContent = '';
    dialog.showModal();
  };
  dialog.querySelector('[data-close-feedback]').onclick = () => dialog.close();
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector('[type=submit]');
    if (submit.disabled) return;
    submit.disabled = true;
    status.textContent = 'Đang gửi phản hồi…';
    try {
      await saveFeedback(role, getEmail(), form.elements.body.value);
      form.reset();
      status.textContent = 'Đã gửi phản hồi đến quản trị viên.';
    } catch (error) {
      status.textContent = error.message || 'Chưa lưu được phản hồi.';
    } finally { submit.disabled = false; }
  };
}
