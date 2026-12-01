(() => {
  const buttons = [...document.querySelectorAll('[data-geolocate]')];
  const statusNodes = [...document.querySelectorAll('[data-search-status]')];
  if (!buttons.length) return;

  function setStatus(message, tone = '') {
    statusNodes.forEach(node => {
      node.textContent = message;
      if (tone) node.dataset.tone = tone;
      else delete node.dataset.tone;
    });
  }

  function setBusy(busy) {
    buttons.forEach(button => {
      button.disabled = busy;
      if (busy) button.setAttribute('aria-busy', 'true');
      else button.removeAttribute('aria-busy');
    });
  }

  function announceLocation(coords) {
    const searchView = document.querySelector('[data-view="search"]');
    const activate = () => requestAnimationFrame(() => {
      if (searchView?.hidden) return;
      window.smartPharmacyMap?.showCurrentLocation(coords);
      document.dispatchEvent(new CustomEvent('smartpharmacy:location-found', { detail: coords }));
    });

    if (!location.hash.startsWith('#search')) {
      window.addEventListener('hashchange', activate, { once: true });
      location.hash = 'search';
      return;
    }
    activate();
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setStatus('Thiết bị này chưa hỗ trợ chia sẻ vị trí. Bạn vẫn có thể nhập địa chỉ hoặc khu vực.', 'error');
      return;
    }

    setBusy(true);
    setStatus('Đang xác định vị trí của bạn…');
    navigator.geolocation.getCurrentPosition(position => {
      const coords = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude
      };
      if (!Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude) ||
          Math.abs(coords.latitude) > 90 || Math.abs(coords.longitude) > 180) {
        setStatus('Không đọc được vị trí hiện tại. Bạn có thể nhập địa chỉ hoặc khu vực.', 'error');
        setBusy(false);
        return;
      }

      document.querySelectorAll('[data-search-form] input[name="q"]').forEach(input => { input.value = ''; });
      announceLocation(coords);
      setBusy(false);
    }, error => {
      const message = error.code === 1
        ? 'Bạn chưa cho phép chia sẻ vị trí. Hãy nhập địa chỉ hoặc khu vực để tìm nhà thuốc.'
        : error.code === 3
          ? 'Không nhận được vị trí kịp thời. Hãy thử lại hoặc nhập địa chỉ.'
          : 'Chưa xác định được vị trí. Hãy kiểm tra cài đặt vị trí hoặc nhập địa chỉ.';
      setStatus(message, 'error');
      setBusy(false);
    }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
  }

  buttons.forEach(button => button.addEventListener('click', useCurrentLocation));
})();
