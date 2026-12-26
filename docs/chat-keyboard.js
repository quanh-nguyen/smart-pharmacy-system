export function installEnterToSend(textarea, form) {
  textarea.title = 'Enter để gửi; Shift + Enter để xuống dòng';
  let composing = false;
  textarea.addEventListener('compositionstart', () => { composing = true; });
  textarea.addEventListener('compositionend', () => { composing = false; });
  textarea.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey ||
        event.isComposing || composing || event.keyCode === 229) return;
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    if (event.repeat || textarea.disabled || textarea.readOnly || submit?.disabled) return;
    if (submit) form.requestSubmit(submit);
    else form.requestSubmit();
  });
}
