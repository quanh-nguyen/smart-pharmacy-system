// Keep the static demo usable while the presentation laptop is offline.
// Only a fixed, trusted API origin can receive credentials.
(() => {
  const host = 'https://devouring-tiger-enforcer.ngrok-free.dev';
  const mode = new URLSearchParams(location.search).get('pharmalink');
  const key = 'pharmalink-live-v1';
  let live = mode === '1';
  if (location.origin === 'https://tiencong1103.github.io') {
    try {
      if (mode === '0') sessionStorage.removeItem(key);
      if (live) sessionStorage.setItem(key, '1');
      live = sessionStorage.getItem(key) === '1';
    } catch { /* Storage may be disabled. */ }
  } else live = false;
  if (live && typeof document !== 'undefined') {
    const link = document.createElement('link');
    link.rel = 'preconnect';
    link.href = host;
    link.crossOrigin = 'anonymous';
    document.head.append(link);
  }
  window.SMART_PHARMACY_CONFIG = Object.freeze({ apiBaseUrl: live ? host : null, passwordOnlyLogin: live });
})();
