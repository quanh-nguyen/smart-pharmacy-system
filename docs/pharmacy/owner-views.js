import { apiRequest } from '../api-client.js';

export function installOwnerViews() {
  const $ = selector => document.querySelector(selector);
  const form = $('#profileForm');
  const submit = form.querySelector('button[type=submit]');
  const match = $('#existingPharmacyMatch');
  const note = $('#existingPharmacyMatchNote');
  const lat = $('#profileLat'), lng = $('#profileLng');
  let loaded = false, store, map, pin, timer, generation = 0;
  $('#appShell').classList.add('online-owner');
  $('.demo-badge').lastChild.textContent = 'Trực tuyến';
  $('.topbar').insertAdjacentHTML('afterend', '<p id="ownerStatus" role="status"></p>');
  $('#view-messages').innerHTML = '<div id="inbox" class="content-card"></div>';
  $('#view-history .pm-demo-label').remove();
  $('#salesHistory').previousElementSibling.remove();
  $('#salesHistory').outerHTML = '<div id="storeOrders" hidden></div>';
  $('#view-feedback .pm-demo-label').textContent = 'Phản hồi sẽ được gửi đến quản trị viên.';
  $('#profileStatus').insertAdjacentHTML('afterend','<button id="reload" type="button" class="button button-ghost">Tải lại</button>');
  $('#profileHours').parentElement.outerHTML = `<div class="field"><label for="district">Quận / huyện</label>
    <input id="district" name="district" maxlength="100"></div>
    <div class="field"><label for="opens">Giờ mở cửa</label><input type="time" id="opens" name="opening_time"></div>
    <div class="field"><label for="closes">Giờ đóng cửa</label><input type="time" id="closes" name="closing_time"></div>
    <small class="full">Để trống cả hai giờ nếu mở cửa cả ngày.</small>`;
  for (const key of ['Name','Address','Lat','Lng','Phone']) $('#profile'+key).name = key.toLowerCase();
  $('.existing-pharmacy-match p').textContent = 'Nếu tìm thấy nhà thuốc của bạn, chọn để gửi yêu cầu liên kết cho quản trị viên.';
  $('#profilePhoto').parentElement.querySelector('label span')?.remove();
  $('#profilePhoto').nextElementSibling.textContent = 'Xem trước trên máy, tối đa 2 MB. Ảnh chưa được gửi lên máy chủ.';
  $('#profilePhoto').onchange = event => {
    const img = $('#profilePhotoPreview'), file = event.target.files[0];
    if (img.src) URL.revokeObjectURL(img.src);
    img.style.display = 'none';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 2097152) {
      event.target.value = '';
      $('#profileStatus').textContent = 'Hãy chọn ảnh tối đa 2 MB.';
      return;
    }
    img.src = URL.createObjectURL(file);
    img.style.display = 'block';
  };
  $('#profileDescription').insertAdjacentHTML('afterend','<small>Đoạn giới thiệu chỉ dùng để soạn nháp trong lần mở trang này.</small>');
  function lock() {
    loaded = false;
    submit.disabled = true;
    for (const input of form.querySelectorAll('input,textarea,select')) input.disabled = true;
  }
  lock();
  function navigate(view) {
    for (const section of document.querySelectorAll('.main-area > .view'))
      section.classList.toggle('active',section.id === 'view-'+view);
    for (const button of document.querySelectorAll('.side-nav [data-view]')) {
      const active = button.dataset.view === view;
      button.classList.toggle('active',active);
      if (active) $('#pageTitle').textContent = button.lastChild.textContent.trim();
    }
    window.scrollTo(0,0);
    if (view === 'profile') requestAnimationFrame(showMap);
  }
  for (const button of document.querySelectorAll('.side-nav [data-view], [data-go]'))
    button.onclick = () => navigate(button.dataset.view || button.dataset.go);

  function updateAction() {
    submit.textContent = match.value ? 'Soạn yêu cầu liên kết' : 'Lưu thông tin';
  }
  match.onchange = updateAction;
  function position(y,x) {
    lat.value = Number(y).toFixed(6);
    lng.value = Number(x).toFixed(6);
    $('#profileCoordinates').textContent = 'Đã chọn ' + lat.value + ', ' + lng.value;
    pin?.setLatLng([y,x]);
    if (store || !loaded) return;
    const id = ++generation;
    clearTimeout(timer);
    match.replaceChildren(new Option('Không có / không khớp – gửi hồ sơ nhà thuốc mới',''));
    updateAction();
    note.textContent = 'Đang tìm nhà thuốc trong bán kính 250 m…';
    timer = setTimeout(async () => {
      try {
        const result = await apiRequest('/api/pharmacies/nearby?radius_km=0.25&lat='+lat.value+'&lng='+lng.value,{auth:false});
        if (id !== generation) return;
        for (const item of result.data) match.add(new Option(item.name+' · '+item.address,item.id));
        note.textContent = result.data.length ? 'Chọn đúng tên và địa chỉ nhà thuốc.' : 'Chưa thấy nhà thuốc trong bán kính 250 m.';
      } catch {
        if (id === generation) note.textContent = 'Chưa thể kiểm tra nhà thuốc gần đây.';
      }
    },350);
  }
  function showMap() {
    if (!loaded) return;
    const point = [Number(lat.value || 21.0285),Number(lng.value || 105.8542)];
    if (!window.L) {
      $('#pharmacyLocationMap').hidden = true;
      for (const input of [lat,lng]) {
        input.type = 'number'; input.step = 'any'; input.required = true;
        input.placeholder = input === lat ? 'Vĩ độ' : 'Kinh độ';
        input.onchange = () => { if (lat.value && lng.value) position(lat.value,lng.value); };
      }
      $('#profileCoordinates').textContent = 'Không tải được bản đồ. Nhập vĩ độ và kinh độ.';
      return;
    }
    if (!map) {
      map = L.map('pharmacyLocationMap').setView(point,15);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{
        maxZoom:19, attribution:'© OpenStreetMap'
      }).addTo(map);
      pin = L.marker(point,{draggable:!store}).addTo(map);
      map.on('click',({latlng}) => { if (!store) position(latlng.lat,latlng.lng); });
      pin.on('dragend',() => { if (!store) position(pin.getLatLng().lat,pin.getLatLng().lng); });
    }
    map.invalidateSize();
    if (store) pin.dragging.disable();
    if (!lat.value || !lng.value) position(...point);
  }
  return {
    ready: () => loaded, lock,
    open(user) {
      const name = user.name || user.email?.split('@')[0] || 'chủ nhà thuốc';
      $('#welcomeTitle').textContent = 'Xin chào, '+name;
      $('#userAvatar').textContent = name[0].toUpperCase();
      navigate('overview');
    },
    requestLink() {
      $('#ownerFeedbackBody').value = 'Tôi đề nghị xác minh quyền quản lý nhà thuốc #'+match.value+' – '+match.selectedOptions[0].text+'. Điện thoại liên hệ: '+$('#profilePhone').value;
      navigate('feedback');
      $('#ownerFeedbackBody').focus();
    },
    showProfile(pharmacy) {
      store = pharmacy;
      loaded = true;
      submit.disabled = false;
      submit.hidden = Boolean(store);
      $('.existing-pharmacy-match').hidden = Boolean(store);
      for (const input of form.querySelectorAll('input,textarea,select')) input.disabled = Boolean(store);
      $('#profileStatus').textContent = ({approved:'Đã duyệt',pending:'Đang chờ duyệt',rejected:'Bị từ chối'})[store?.verification_status] || 'Chưa gửi duyệt';
      if (store) {
        for (const input of form.querySelectorAll('input[name]'))
          input.value = String(store[input.name] ?? '').slice(0,input.type === 'time' ? 5 : undefined);
        $('#profileStatus').textContent += ' · Gửi phản hồi để yêu cầu chỉnh sửa.';
        position(store.lat,store.lng);
        map?.setView([store.lat,store.lng],15);
        for (const button of document.querySelectorAll('[data-go="profile"]')) button.textContent = 'Xem hồ sơ nhà thuốc';
      }
      if ($('#view-profile').classList.contains('active')) showMap();
    }
  };
}
