import { catalogLocation } from './pharmacy-catalog.js';
import { readImage, loadImage } from './message-image.js';
import { apiEnabled, apiRequest, allPages } from './api-client.js';
import { installProfile, customer } from './customer-profile.js';
import { installEnterToSend } from "./chat-keyboard.js";
import { installDemoFeedback } from "./messaging-demo/feedback.js";
import { customerProfile, saveCustomerProfile } from "./messaging-demo/workflow.js?v=health-all-1";
import { installCustomerOrders } from "./customer-orders.js?v=invoice7";
import { findNearbyPharmacies, prefetchNearbyPharmacies } from "./nearby-search.js";

(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const state = { route: 'home', map: null, markers: new Map(), center: null, radius: 3000, circle: null, routeLine: null, routeController: null, routeRequest: 0, pharmacies: [], current: null, conversations: [], conversation: null, attachment: null };
  const STORE = { chats: 'smart-pharmacy.demo.chats.v1', profile: 'smart-pharmacy.demo.profile.v1' };
  const esc = (v = '') => String(v);
  const setStatus = (sel, value, tone = '') => $$(sel).forEach(n => { n.textContent = value; n.dataset.tone = tone; });
  const jsonRead = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  if (apiEnabled) {
    $('#customerFeedbackDialog .feedback-hint').textContent = 'Phản ánh được gửi đến quản trị viên cùng email tài khoản của bạn.';
  }
  const getEmail = () => apiEnabled ? customer()?.email : jsonRead(STORE.profile, null)?.email;
  installDemoFeedback($('#customerFeedbackButton'), $('#customerFeedbackDialog'), 'customer', getEmail);
  if (apiEnabled) {
    $('#customerFeedbackButton').addEventListener('click', event => {
      if (customer()) return;
      event.stopImmediatePropagation();
      location.hash = 'profile';
      $('[data-signin]').click();
    }, true);
  }
  $('#profileFeedbackButton').onclick = () => $('#customerFeedbackButton').click();
  $('#customerFeedbackButton').addEventListener('click', () => {
    $('.primary-nav').classList.remove('is-open'); $('.menu-toggle').setAttribute('aria-expanded', 'false');
  });
  const refreshCustomerOrders = installCustomerOrders(getEmail);
  const saveChats = () => { try { localStorage.setItem(STORE.chats, JSON.stringify(state.conversations)); return true; } catch { setStatus('[data-chat-status]', 'Không lưu được vào localStorage. Thử xóa bớt hội thoại hoặc ảnh.', 'error'); return false; } };
  const routeLink = (route) => { location.hash = route; };

  function show(route) {
    const known = ['home', 'search', 'detail', 'messages', 'profile'];
    state.route = known.includes(route) ? route : 'home';
    $$('[data-view]').forEach(v => { v.hidden = v.dataset.view !== state.route; });
    $$('[data-route]').forEach(a => a.dataset.route === state.route ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    document.title = ({home:'PharmaLink — Tìm nhà thuốc phù hợp',search:'Tìm nhà thuốc — PharmaLink',detail:'Thông tin nhà thuốc — PharmaLink',messages:'Tin nhắn — PharmaLink',profile:'Hồ sơ — PharmaLink'})[state.route];
    $('.primary-nav').classList.remove('is-open'); $('.menu-toggle').setAttribute('aria-expanded', 'false');
    if (state.route === 'search') { initMap(); requestAnimationFrame(() => state.map?.invalidateSize()); }
    if (state.route === 'messages') { renderConversations(); if (apiEnabled) refreshChat().catch(chatError); }
    if (state.route === 'profile') apiEnabled ? renderAccount() : renderProfile();
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  function parseRoute() {
    const [route, id] = location.hash.slice(1).split('/'); show(route || 'home');
    if (route === 'detail' && id) {
      const pharmacy = state.pharmacies.find(p => p.id === decodeURIComponent(id));
      if (pharmacy) renderDetail(pharmacy); else renderUnavailableDetail();
    }
  }
  window.addEventListener('hashchange', parseRoute);
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const target = a.getAttribute('href').slice(1);
    if (['home','search','messages','profile'].includes(target) || target === 'detail') { e.preventDefault(); if (target === 'detail' && state.current) routeLink(`detail/${encodeURIComponent(state.current.id)}`); else routeLink(target); }
  }));
  $('.menu-toggle').addEventListener('click', e => { const nav = $('.primary-nav'); const open = nav.classList.toggle('is-open'); e.currentTarget.setAttribute('aria-expanded', String(open)); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('.primary-nav').classList.contains('is-open')) { $('.primary-nav').classList.remove('is-open'); $('.menu-toggle').setAttribute('aria-expanded','false'); $('.menu-toggle').focus(); } });
  $('[data-year]').textContent = new Date().getFullYear();

  // Keep the results list usable even if the map library or tiles are unavailable.
  const leafletBase = apiEnabled && !window.SMART_PHARMACY_CONFIG.apiBaseUrl
    ? '/vendor/leaflet' : 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist';
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = leafletBase + '/leaflet.css';
  css.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
  css.crossOrigin = 'anonymous';
  const script = document.createElement('script');
  script.src = leafletBase + '/leaflet.js';
  script.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
  script.crossOrigin = 'anonymous';
  let mapLibraryFailed = false;
  script.onerror = () => {
    mapLibraryFailed = true;
    if (state.route === 'search' && !state.map) initMap();
  };
  script.onload = () => {
    if (state.route !== 'search') return;
    initMap();
    if (state.center) { setCenter(state.center); drawResults(state.pharmacies, state.center); }
  };
  document.head.append(css, script);
  function initMap() {
    const root = $('#search-map'); if (!root || state.map) return state.map;
    if (!window.L) {
      $('[data-map-help]').textContent = mapLibraryFailed
        ? 'Không tải được Leaflet. Kiểm tra kết nối CDN rồi tải lại trang.'
        : 'Đang tải bản đồ. Bạn vẫn có thể tìm nhà thuốc.';
      setStatus('[data-map-status]', 'Thư viện bản đồ chưa tải được.');
      return null;
    }
    state.map = L.map(root, { scrollWheelZoom: false }).setView([16.2, 106.2], 5);
    $('[data-map-help]').textContent = 'Chạm hoặc nhấn vào bản đồ để chọn điểm tìm kiếm.';
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { referrerPolicy: 'strict-origin-when-cross-origin', maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(state.map);
    tiles.on('tileerror', () => {
      state.tileError = true;
      $('[data-map-help]').textContent = 'Không tải được một số ô bản đồ. Bạn vẫn có thể dùng danh sách kết quả.';
    });
    state.map.on('click', e => { setCenter({ latitude: e.latlng.lat, longitude: e.latlng.lng }, true); runSearch('', state.center); });
    return state.map;
  }
  function setCenter(point, zoom = false) {
    state.center = point;
    if (!state.map) return;
    if (state.circle) state.circle.remove();
    state.circle = L.circle([point.latitude, point.longitude], { radius: state.radius, color: '#2470b8', weight: 1, fillColor: '#2470b8', fillOpacity: .07 }).addTo(state.map);
    state.map.setView([point.latitude, point.longitude], zoom ? 14 : state.map.getZoom());
  }
  function clearDirections() {
    state.routeRequest++; state.routeController?.abort(); state.routeController = null;
    if (state.routeLine) { state.routeLine.remove(); state.routeLine = null; }
    const panel=$('[data-directions-panel]'); panel.hidden=true;
    $('[data-directions-summary]').replaceChildren(); $('[data-directions-steps]').replaceChildren();
    $('[data-directions-status]').textContent='';
    $$('.pharmacy-card.is-selected').forEach(card=>card.classList.remove('is-selected'));
  }
  function clearMarkers() { state.markers.forEach(m => m.remove()); state.markers.clear(); clearDirections(); }
  function haversine(a, b) { const rad = n => n * Math.PI / 180; const dLat = rad(b.latitude-a.latitude), dLon = rad(b.longitude-a.longitude); const h = Math.sin(dLat/2)**2 + Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dLon/2)**2; return 6371000 * 2 * Math.asin(Math.sqrt(h)); }
  function distanceLabel(m) { return m < 1000 ? `${Math.round(m)} m` : `${(m/1000).toFixed(1)} km`; }
  function pharmacyFromOsm(el) {
    const tags = el.tags || {}, point = el.lat != null ? { latitude: Number(el.lat), longitude: Number(el.lon) } : el.center ? { latitude: Number(el.center.lat), longitude: Number(el.center.lon) } : null;
    if (!point || !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)) return null;
    const address = [tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'], tags['addr:city'] || tags['addr:province']].filter(Boolean).join(', ');
    const id = `${el.type}/${el.id}`;
    return { id, name: tags.name || tags['name:vi'] || tags.brand || 'Nhà thuốc (chưa có tên trên OpenStreetMap)', address: address || 'OpenStreetMap chưa có địa chỉ chi tiết', phone: tags.phone || tags['contact:phone'] || '', hours: tags.opening_hours || '', point, source: 'OpenStreetMap' };
  }
  prefetchNearbyPharmacies();
  const geocodeCache = new Map(); let lastGeocodeAt = 0;
  async function geocode(query, signal) {
    const key = query.trim().toLocaleLowerCase('vi'); if (geocodeCache.has(key)) return geocodeCache.get(key);
    const cities = {
      'hà nội': [21.0285,105.8542], 'hồ chí minh': [10.7769,106.7009],
      'đà nẵng': [16.0544,108.2022], 'cần thơ': [10.0452,105.7469],
      'hải phòng': [20.8449,106.6881], 'huế': [16.4637,107.5909]
    };
    const cityKey = key.replace(/^thành phố |^tp[. ]+/, '');
    const city = cities[cityKey] || cities[({ 'ha noi': 'hà nội', 'hcm': 'hồ chí minh',
      'ho chi minh': 'hồ chí minh', 'da nang': 'đà nẵng', 'can tho': 'cần thơ',
      'hai phong': 'hải phòng', 'hue': 'huế' })[cityKey]];
    if (Array.isArray(city)) return { latitude: city[0], longitude: city[1], label: query };
    const coords = key.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coords && Math.abs(+coords[1]) <= 90 && Math.abs(+coords[2]) <= 180) {
      return { latitude: +coords[1], longitude: +coords[2], label: query };
    }
    const lookupSignal = AbortSignal.any([signal, AbortSignal.timeout(1000)]);
    const [local, registered] = await Promise.all([
      Promise.race([catalogLocation(key).catch(() => null), new Promise(resolve =>
        lookupSignal.addEventListener('abort', () => resolve(null), { once: true }))]),
      apiEnabled ? apiRequest('/api/pharmacies?limit=2&q=' + encodeURIComponent(query),
        { auth: false, signal: lookupSignal }).catch(() => null) : null
    ]);
    const store = registered?.data?.[0];
    if (registered?.data?.length === 1 && [store.name, store.address].some(value => value.toLocaleLowerCase('vi') === key)) {
      return { latitude: +store.lat, longitude: +store.lng, label: store.name };
    }
    signal.throwIfAborted();
    if (local) return local;
    const wait = Math.max(0, 1100 - (Date.now() - lastGeocodeAt));
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    signal.throwIfAborted();
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.search = new URLSearchParams({ q: query, format: 'jsonv2', limit: '1', countrycodes: 'vn' });
    lastGeocodeAt = Date.now();
    try {
      const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
        headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('Dịch vụ địa chỉ không phản hồi.');
      const [result] = await res.json();
      if (result) {
        const point = { latitude: Number(result.lat), longitude: Number(result.lon), label: result.display_name };
        geocodeCache.set(key, point);
        return point;
      }
    } catch { signal.throwIfAborted(); }
    throw new Error('Chưa xác định được địa chỉ. Hãy chọn điểm trên bản đồ, dùng vị trí hiện tại hoặc nhập vĩ độ, kinh độ.');
  }
  function approvedDemoStores() {
    const rows = jsonRead('sp_pharmacy_submissions_v1', []);
    return Array.isArray(rows) ? rows.filter(p => p?.status === 'approved' && p.id && p.lat && p.lng)
      .map(p => ({id:'demo/'+p.id, name:p.name, address:p.address, phone:p.phone, hours:p.hours,
        point:{latitude:Number(p.lat),longitude:Number(p.lng)},source:'PharmaLink demo'})) : [];
  }
  async function nearby(point, radius, signal) {
    const query = new URLSearchParams({ lat: point.latitude, lng: point.longitude, radius_km: radius / 1000 });
    // Show local results while the other source is still pending on a slow connection.
    const catalog = findNearbyPharmacies(point, radius, signal);
    const registered = apiEnabled ? allPages('/api/pharmacies/nearby?' + query, { signal, auth: false })
      .catch(error => {
        signal.throwIfAborted();
        if (error.status && error.status < 500) throw error;
        // The public list contains only approved active stores. Apply the same GPS radius below.
        return allPages('/api/pharmacies', {signal, auth:false});
      }) : Promise.resolve(approvedDemoStores());
    let partial;
    const showFirst = data => {
      if (!data.items.length || partial || signal.aborted) return;
      partial = setTimeout(() => {
        if (!signal.aborted) drawResults(data.items, point);
      }, 150);
    };
    const [osm, db] = await Promise.allSettled([
      catalog.then(data => { showFirst(merge(data, [])); return data; }),
      registered.then(rows => { showFirst(merge({ elements: [] }, rows)); return rows; })
    ]);
    clearTimeout(partial);
    signal.throwIfAborted();
    if (!osm.value && !db.value?.length) throw osm.reason;
    return { ...merge(osm.value || { elements: [] }, db.value || []), storeError: db.status === "rejected" };
    function merge(data, rows) {
      const stores = !apiEnabled ? rows : rows.map(row => ({
        id: 'db/' + row.id, storeId: row.id, name: row.name, address: row.address,
        phone: row.phone, hours: row.opening_time ? row.opening_time + ' – ' + row.closing_time : '',
        point: { latitude: Number(row.lat), longitude: Number(row.lng) }, source: 'PharmaLink'
      }));
      return { ...data, items: stores.concat(data.elements.map(pharmacyFromOsm).filter(Boolean))
        .map(p => ({ ...p, distance: haversine(point, p.point) }))
        .filter(p => p.distance <= radius).sort((a, b) => a.distance - b.distance) };
    }
  }
  function drawResults(items, point) {
    clearMarkers(); state.pharmacies = items;
    const root = $('[data-results]'); root.replaceChildren();
    if (!items.length) { const empty = document.createElement('div'); empty.className = 'empty-state'; empty.innerHTML = '<h3>Không thấy nhà thuốc trong bán kính này</h3><p>OpenStreetMap không trả kết quả phù hợp quanh điểm đã chọn. Bạn có thể tăng bán kính hoặc thử khu vực khác.</p>'; root.append(empty); }
    items.forEach(p => {
      const card = document.createElement('article'); card.className = 'pharmacy-card'; card.dataset.pharmacyId = p.id;
      const h = document.createElement('h3'), name = document.createElement('button'); name.type='button'; name.className='pharmacy-name'; name.textContent=p.name; name.addEventListener('click',()=>renderDetail(p)); h.append(name); card.append(h);
      const address=document.createElement('p'); address.textContent=p.address; card.append(address);
      const distance=document.createElement('p'); distance.className='pharmacy-distance'; distance.textContent=`${p.storeId ? 'PharmaLink · ' : p.source === 'PharmaLink demo' ? 'Thử nghiệm · ' : ''}Cách điểm tìm kiếm ${distanceLabel(p.distance)}`; card.append(distance);
      if(p.phone){const phone=document.createElement('p');phone.className='pharmacy-phone';phone.textContent=`Điện thoại: ${p.phone}`;card.append(phone);}
      if(p.hours){const hours=document.createElement('p');hours.className='pharmacy-status';hours.textContent=`Giờ hoạt động: ${p.hours}`;card.append(hours);}
      const actions=document.createElement('div');actions.className='pharmacy-card-actions';
      const directions=document.createElement('button');directions.type='button';directions.className='button button-primary';directions.textContent='Chỉ đường';directions.addEventListener('click',()=>getDirections(p));actions.append(directions);
      if(p.phone){const call=document.createElement('a');call.className='button button-secondary';call.href=`tel:${encodeURIComponent(p.phone)}`;call.textContent='Gọi nhà thuốc';actions.append(call);}
      const msg=document.createElement('button');msg.type='button';msg.className='button button-secondary';msg.textContent=apiEnabled && !p.storeId ? 'Chưa nhận tin' : 'Nhắn tin';msg.disabled=apiEnabled && !p.storeId;msg.addEventListener('click',()=>startConversation(p));actions.append(msg); card.append(actions); root.append(card);
      if (!state.map) return;
      const marker=L.marker([p.point.latitude,p.point.longitude],{title:p.name,alt:p.name}).addTo(state.map).bindPopup(`<strong>${escapeHtml(p.name)}</strong><br>${escapeHtml(p.address)}`);
      marker.on('click',()=>{selectCard(p.id);if(state.routeLine)getDirections(p);}); state.markers.set(p.id,marker);
    });
    $('[data-result-count]').textContent=`${items.length} nhà thuốc${apiEnabled ? ' · '+items.filter(p=>p.storeId).length+' PharmaLink' : ' · '+items.filter(p=>p.source==='PharmaLink demo').length+' thử nghiệm'}`;
    if(state.map && items.length){const bounds=L.latLngBounds([[point.latitude,point.longitude],...items.map(p=>[p.point.latitude,p.point.longitude])]);state.map.fitBounds(bounds.pad(.18),{maxZoom:15});}
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function selectCard(id) { $$('.pharmacy-card').forEach(c=>c.classList.toggle('is-selected',c.dataset.pharmacyId===id)); const card=$(`[data-pharmacy-id="${CSS.escape(id)}"]`); card?.scrollIntoView({block:'nearest',behavior:'smooth'}); }
  let searchController;
  async function runSearch(query, coords = null) {
    state.radius = Number($('#search-radius')?.value || 3000); if (!coords && !query.trim()) { setStatus('[data-search-status]','Nhập địa chỉ hoặc khu vực để tìm kiếm.','error'); return; }
    searchController?.abort(); searchController = new AbortController(); const { signal } = searchController;
    const button = $('[data-view="search"] [data-search-form] [type="submit"]'); if(button) button.disabled=true;
    setStatus('[data-search-status]','Đang xác định điểm và tìm dữ liệu OpenStreetMap…'); $('[data-result-count]').textContent='Đang tìm…'; $('[data-map-help]').textContent='Đang tải nhà thuốc từ OpenStreetMap…';
    try {
      const point = coords || await geocode(query.trim(), signal); if(signal.aborted)return;
      setCenter(point); const data = await nearby(point, state.radius, signal); if(signal.aborted)return;
      const items = data.items;
      drawResults(items, point); const where=point.label ? ` gần ${point.label.split(',').slice(0,2).join(',')}` : '';
      setStatus('[data-search-status]',items.length ? `Tìm thấy ${items.length} nhà thuốc${where}. ${data.catalogUpdatedAt ? 'Danh mục OSM ngày ' + new Date(data.catalogUpdatedAt).toLocaleDateString('vi-VN') : ''}` : `Không có nhà thuốc trong bán kính ${distanceLabel(state.radius)}${where}.`,items.length?'success':'');
      if (data.storeError) setStatus('[data-search-status]', 'Chưa tải được nhà thuốc PharmaLink. Kiểm tra kết nối và tìm lại.', 'warning');
      if (state.tileError) $('[data-map-help]').textContent='Nền bản đồ chưa tải được. Bạn vẫn có thể dùng danh sách nhà thuốc.';
      else $('[data-map-help]').textContent='Chọn marker hoặc thẻ kết quả để xem chi tiết.';
      setStatus('[data-map-status]',`${items.length} điểm trên bản đồ.`);
    } catch(err) { if(signal.aborted)return; clearMarkers(); state.pharmacies=[]; $('[data-results]').replaceChildren(); const box=document.createElement('div');box.className='empty-state';const h=document.createElement('h3');h.textContent='Không thể tải kết quả thật';const p=document.createElement('p');p.textContent=`${err.message} Kiểm tra kết nối hoặc thử lại sau.`;box.append(h,p);$('[data-results]').append(box);$('[data-result-count]').textContent='Dịch vụ chưa phản hồi';setStatus('[data-search-status]',`Không tải được dữ liệu dịch vụ bản đồ: ${err.message}`,'error');$('[data-map-help]').textContent='Không có dữ liệu được xác nhận; hãy thử lại sau.';
    } finally { if(button && searchController.signal === signal)button.disabled=false; }
  }
  $$('[data-search-form]').forEach(form=>form.addEventListener('submit',e=>{e.preventDefault();const query=form.querySelector('[name=q]').value;$$('[data-search-form] [name=q]').forEach(i=>i.value=query);if(location.hash!=='#search')routeLink('search');setTimeout(()=>runSearch(query),0);}));
  $('#search-radius').addEventListener('change',()=>{state.radius=Number($('#search-radius').value);if(state.center)runSearch('',state.center);});
  document.addEventListener('smartpharmacy:location-found',e=>{if(location.hash!=='#search')routeLink('search');setTimeout(()=>runSearch('',e.detail),0);});

  function renderDetail(p) {
    state.current=p; const root=$('[data-pharmacy-detail]');root.className='detail-content';root.replaceChildren();
    const ey=document.createElement('p');ey.className='eyebrow';ey.textContent='Thông tin nhà thuốc · OpenStreetMap';const title=document.createElement('h1');title.textContent=p.name;
    const grid=document.createElement('div');grid.className='detail-grid';const info=document.createElement('section');info.className='detail-card';const heading=document.createElement('h2');heading.textContent='Thông tin có trên bản đồ';info.append(heading);const dl=document.createElement('dl');dl.className='detail-info';[['Địa chỉ',p.address],['Điện thoại',p.phone],['Giờ hoạt động',p.hours],['Khoảng cách',p.distance!=null?distanceLabel(p.distance):'']].forEach(([k,v])=>{if(v){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;dl.append(dt,dd);}});info.append(dl);
    const about=document.createElement('section');about.className='detail-card';const aboutHeading=document.createElement('h2');aboutHeading.textContent='Nguồn thông tin';const text=document.createElement('p');text.className='detail-intro';text.textContent='Thông tin do cộng đồng OpenStreetMap cung cấp và có thể thiếu hoặc chưa cập nhật.';const actions=document.createElement('div');actions.className='detail-actions';
    if(p.phone){const call=document.createElement('a');call.className='button button-primary';call.href=`tel:${encodeURIComponent(p.phone)}`;call.textContent='Gọi nhà thuốc';actions.append(call);}
    const chat=document.createElement('button');chat.type='button';chat.className='button button-secondary';chat.textContent=!apiEnabled ? 'Nhắn tin (DEMO)' : p.storeId ? 'Nhắn tin' : 'Chưa nhận tin';chat.disabled=apiEnabled && !p.storeId;chat.addEventListener('click',()=>startConversation(p));actions.append(chat);
    const direction=document.createElement('button');direction.type='button';direction.className='button button-secondary';direction.textContent='Tính đường đi';direction.addEventListener('click',()=>getDirections(p));actions.append(direction);
    about.append(aboutHeading,text,actions);grid.append(info,about);root.append(ey,title,grid);if(location.hash!==`#detail/${encodeURIComponent(p.id)}`)routeLink(`detail/${encodeURIComponent(p.id)}`);
  }
  function renderUnavailableDetail(){const root=$('[data-pharmacy-detail]');root.className='detail-empty';root.innerHTML='<p class="eyebrow">Thông tin nhà thuốc</p><h1>Không còn dữ liệu chi tiết</h1><p>Hãy tìm lại nhà thuốc từ dữ liệu OpenStreetMap đang có.</p><a class="button button-secondary" href="#search">Tìm nhà thuốc</a>';}
  function selectCardById(id){selectCard(id);const marker=state.markers.get(id);marker?.openPopup();}
  async function getDirections(p) {
    if(!state.center || !state.map){setStatus('[data-search-status]','Hãy chọn điểm tìm kiếm hoặc dùng vị trí hiện tại trước.','error');routeLink('search');return;}
    routeLink('search');
    clearDirections();
    const request=++state.routeRequest, controller=new AbortController(); state.routeController=controller;
    const start=state.center,end=p.point,panel=$('[data-directions-panel]');panel.hidden=false;
    $('[data-directions-title]').textContent=`Đến ${p.name}`;
    $('[data-directions-summary]').textContent='Đang yêu cầu tuyến đường từ OSRM…';
    $('[data-directions-status]').textContent=''; setStatus('[data-search-status]','Đang tính tuyến đường bằng OSRM…');
    const url=`https://router.project-osrm.org/route/v1/driving/${start.longitude},${start.latitude};${end.longitude},${end.latitude}?overview=full&geometries=geojson&steps=true&alternatives=false`;
    const timeout=setTimeout(()=>controller.abort(),20000);
    try {
      const res=await fetch(url,{signal:controller.signal});
      if(!res.ok)throw new Error(`OSRM trả HTTP ${res.status}`);
      const data=await res.json();
      if(request!==state.routeRequest)return;
      if(data.code!=='Ok'||!data.routes?.length)throw new Error(data.message||'OSRM không tìm thấy tuyến đường.');
      const route=data.routes[0];
      if(!route.geometry?.coordinates?.length)throw new Error('OSRM không trả hình học tuyến đường.');
      state.routeLine=L.geoJSON(route.geometry,{style:{color:'#2470b8',weight:5,opacity:.86}}).addTo(state.map);
      state.map.fitBounds(state.routeLine.getBounds().pad(.15)); selectCardById(p.id);
      renderRouteSummary(route); renderRouteSteps(route);
      setStatus('[data-search-status]','Đã tải tuyến đường từ OSRM.','success');
    } catch(err) {
      if(request!==state.routeRequest)return;
      $('[data-directions-summary]').textContent=''; $('[data-directions-steps]').replaceChildren();
      $('[data-directions-status]').textContent=`Không thể tải chỉ đường từ OSRM: ${err.message}. Hãy thử lại sau.`;
      setStatus('[data-search-status]',`OSRM chưa trả được tuyến đường: ${err.message}`,'error');
    } finally {
      clearTimeout(timeout);
      if(state.routeController===controller)state.routeController=null;
    }
  }
  function renderRouteSummary(route) {
    const root=$('[data-directions-summary]');root.replaceChildren();
    const distance=document.createElement('strong');distance.textContent=`${(route.distance/1000).toFixed(1)} km`;
    const duration=document.createElement('span');const mins=Math.round(route.duration/60);duration.textContent=mins<60?`Khoảng ${mins} phút`:`Khoảng ${Math.floor(mins/60)} giờ ${mins%60} phút`;
    const mode=document.createElement('span');mode.textContent='Ô tô · OSRM';root.append(distance,duration,mode);
  }
  function renderRouteSteps(route) {
    const root=$('[data-directions-steps]');root.replaceChildren();
    const steps=(route.legs||[]).flatMap(leg=>leg.steps||[]);
    if(!steps.length){$('[data-directions-status]').textContent='OSRM trả tuyến đường nhưng không có hướng dẫn từng chặng.';return;}
    steps.forEach((step,index)=>{
      const item=document.createElement('li'),instruction=document.createElement('strong'),detail=document.createElement('span');
      instruction.textContent=describeManeuver(step);
      const parts=[];if(step.name)parts.push(step.name);if(Number.isFinite(step.distance))parts.push(distanceLabel(step.distance));if(Number.isFinite(step.duration))parts.push(`${Math.max(1,Math.round(step.duration/60))} phút`);detail.textContent=parts.join(' · ');
      item.append(instruction,detail);item.setAttribute('aria-label',`Chặng ${index+1}: ${instruction.textContent}${detail.textContent?`, ${detail.textContent}`:''}`);root.append(item);
    });
    const arrive=document.createElement('li');arrive.className='directions-arrival';arrive.textContent='Đã đến nhà thuốc';root.append(arrive);
  }
  function describeManeuver(step) {
    const m=step.maneuver||{},type=m.type||'continue',mod=m.modifier||'',street=step.name?` vào ${step.name}`:'';
    const turn={left:'trái',right:'phải','slight left':'chéo trái','slight right':'chéo phải','sharp left':'gấp trái','sharp right':'gấp phải',straight:'đi thẳng',uturn:'quay đầu'}[mod]||'';
    if(type==='depart')return `Bắt đầu${street}`;
    if(type==='arrive')return 'Đến nhà thuốc';
    if(type==='turn'||type==='end of road')return `Rẽ ${turn||'theo hướng dẫn'}${street}`;
    if(type==='fork')return `Tại ngã rẽ, đi ${turn||'theo tuyến'}${street}`;
    if(type==='roundabout'||type==='rotary')return `Đi vào vòng xuyến${street}`;
    if(type==='merge')return `Nhập làn${street}`;
    if(type==='on ramp')return `Đi vào đường dẫn${street}`;
    if(type==='off ramp')return `Rẽ khỏi đường dẫn${street}`;
    if(type==='new name')return `Tiếp tục${street}`;
    return `Tiếp tục đi${street}`;
  }
  $('[data-clear-directions]').addEventListener('click',()=>{clearDirections();setStatus('[data-search-status]','Đã thoát chế độ chỉ đường.');});

  state.conversations=apiEnabled ? [] : jsonRead(STORE.chats,[]);if(!Array.isArray(state.conversations))state.conversations=[];
  const chatError = error => setStatus('[data-chat-status]', error.message, 'error');
  let chatRevision = 0;
  async function refreshChat(openId) {
    if (!customer()) return;
    const revision = ++chatRevision;
    const { data } = await apiRequest('/api/messaging/threads');
    if (revision !== chatRevision) return;
    state.conversations = data.map(t => ({
      ...t, pharmacyId: 'db/' + t.pharmacyId, address: t.pharmacyAddress,
      messages: t.latestMessage ? [{ text: t.latestMessage }] : [], updatedAt: t.latestAt || Date.now()
    }));
    renderConversations();
    const selected = state.conversations.find(t => t.id === (openId || state.conversation?.id));
    if (!selected) return;
    const result = await apiRequest('/api/messaging/threads/' + selected.id + '/messages');
    if (revision !== chatRevision) return;
    selected.messages = result.data.map(m => ({ from: m.sender, text: m.body, imageId: m.hasImage ? m.id : null, createdAt: m.sentAt }));
    if (openId) selectConversation(selected);
    else if (state.conversation?.id === selected.id && JSON.stringify(selected.messages) !== JSON.stringify(state.conversation.messages)) {
      state.conversation = selected;
      renderMessages();
    }
  }
  if (apiEnabled) {
    $('#message-input').maxLength = 1000;
    setInterval(() => {
      if (!document.hidden && state.route === 'messages') refreshChat().catch(chatError);
    }, 6000);
  }
  async function startConversation(p) {
    if (apiEnabled) {
      if (!customer()) { routeLink('profile'); $('[data-signin]').click(); return; }
      if (!p.storeId) {
        setStatus('[data-search-status]', 'Nhà thuốc này chưa có tài khoản được duyệt.', 'warning');
        routeLink('search'); return;
      }
      routeLink('messages');
      try {
        const { data } = await apiRequest('/api/messaging/threads', { method: 'POST', body: { pharmacyId: p.storeId } });
        await refreshChat(data.id);
      } catch (error) { chatError(error); }
      return;
    }
    const demoCustomer=jsonRead(STORE.profile,{}),identity={customerName:demoCustomer?.name||'Khách hàng',customerEmail:demoCustomer?.email||'',customerAvatar:demoCustomer?.avatar||''};
    let c=state.conversations.find(x=>x.pharmacyId===p.id);if(!c){c={id:`demo-${p.id}`,pharmacyId:p.id,pharmacyName:p.name,address:p.address,messages:[],updatedAt:new Date().toISOString(),...identity};state.conversations.unshift(c);}else Object.assign(c,identity);saveChats();
    state.conversation=c;routeLink('messages');setTimeout(()=>selectConversation(c),0);
  }
  function renderConversations() {
    const root=$('[data-conversations]');root.replaceChildren();const q=$('.conversation-search input').value.trim().toLocaleLowerCase('vi');
    const matches=state.conversations.filter(c=>`${c.pharmacyName} ${c.address} ${c.messages.at(-1)?.text||''}`.toLocaleLowerCase('vi').includes(q));
    if(!matches.length){const box=document.createElement('div');box.className='empty-state compact';const h=document.createElement('h2');h.textContent=q?'Không tìm thấy cuộc trò chuyện':'Chưa có cuộc trò chuyện';const p=document.createElement('p');p.textContent=q?'Thử từ khóa khác.':'Mở một nhà thuốc từ kết quả rồi chọn Nhắn tin.' + (apiEnabled ? '' : ' Hội thoại được lưu cục bộ dạng DEMO.');box.append(h,p);root.append(box);}
    matches.forEach(c=>{const b=document.createElement('button');b.type='button';b.className='conversation-item';b.setAttribute('aria-current',String(state.conversation?.id===c.id));const a=document.createElement('span');a.className='avatar';a.textContent='+';a.setAttribute('aria-hidden','true');const copy=document.createElement('span');copy.className='conversation-item-copy';const top=document.createElement('span');top.className='conversation-item-top';const name=document.createElement('strong');name.textContent=c.pharmacyName;const time=document.createElement('time');time.textContent=new Date(c.updatedAt).toLocaleDateString('vi-VN');top.append(name,time);const last=document.createElement('p');last.textContent=c.messages.at(-1)?.text|| (c.messages.at(-1)?.image?'Đã gửi ảnh':'Bắt đầu trò chuyện');copy.append(top,last);b.append(a,copy);b.addEventListener('click',()=>apiEnabled ? refreshChat(c.id).catch(chatError) : selectConversation(c));root.append(b);});
    if (apiEnabled) {
      $('[data-demo-chip]').hidden = true;
      setStatus('[data-chat-status]', customer() ? '' : 'Vui lòng đăng nhập để nhắn tin.');
      return;
    }
    $('[data-demo-chip]').hidden=false;setStatus('[data-chat-status]','DEMO · Hội thoại và ảnh chỉ lưu trên thiết bị này; nhà thuốc có thể xem trong Hộp thư trên cùng trình duyệt.','warning');
  }
  function selectConversation(c) { state.conversation=c;$('.chat-panel').closest('[data-messenger]').dataset.chatOpen='true';$('[data-chat-title]').textContent=c.pharmacyName;$('[data-chat-subtitle]').textContent=c.address||'Hội thoại demo lưu trên thiết bị';const link=$('[data-chat-detail]');link.hidden=false;link.onclick=e=>{e.preventDefault();const p=state.pharmacies.find(x=>x.id===c.pharmacyId);if(p)renderDetail(p);else routeLink('search');};$('[data-message-form] textarea').disabled=false;renderMessages();renderConversations(); }
  function renderMessages() {const root=$('[data-messages]');root.replaceChildren();const msgs=state.conversation?.messages||[];if(!msgs.length){const empty=document.createElement('div');empty.className='empty-state';const h=document.createElement('h2');h.textContent='Bắt đầu cuộc trò chuyện';const p=document.createElement('p');p.textContent=apiEnabled?'Gửi tin nhắn đầu tiên cho nhà thuốc.':'Đây là mô phỏng frontend. Nhà thuốc xem tin nhắn trong Hộp thư trên cùng trình duyệt.';empty.append(h,p);root.append(empty);return;}msgs.forEach(m=>appendMessage(m));root.scrollTop=root.scrollHeight;}
  function appendMessage(m) {const root=$('[data-messages]'),bubble=document.createElement('article');bubble.className='message'+(m.from==='pharmacy'?'':' is-own');if(m.text){const body=document.createElement('div');body.textContent=m.text;bubble.append(body);}if(m.image || m.imageId){const img=document.createElement('img');img.className='message-image';if(m.imageId)loadImage(img,m.imageId);else img.src=m.image;img.alt=m.imageName||'Ảnh demo';img.addEventListener('click',()=>openImage(img.src,img.alt));bubble.append(img);}const time=document.createElement('time');time.textContent=new Date(m.createdAt).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'});bubble.append(time);root.append(bubble);}
  $('.conversation-search input').addEventListener('input',renderConversations);$('[data-refresh-conversations]').addEventListener('click',()=>{if(apiEnabled)return refreshChat().catch(chatError);state.conversations=jsonRead(STORE.chats,[]);renderConversations();});
  $('[data-back-conversations]').addEventListener('click',()=>{$('[data-messenger]').dataset.chatOpen='false';});
  const imageInput=$('[data-image-input]'), preview=$('[data-attachment-preview]');
  $('[data-attach-image]').addEventListener('click',()=>imageInput.click());
  function clearAttachment(){if(state.attachment?.url)URL.revokeObjectURL(state.attachment.url);state.attachment=null;imageInput.value='';preview.hidden=true;preview.replaceChildren();updateSend();}
  function updateSend(){const text=$('#message-input').value.trim();$('[data-message-form] [type=submit]').disabled=!state.conversation||(!text&&!state.attachment);}
  imageInput.addEventListener('change',()=>{const file=imageInput.files?.[0];if(!file)return;if(!file.type.startsWith('image/')){setStatus('[data-chat-status]','Chỉ chọn tệp hình ảnh.','error');clearAttachment();return;}if(file.size>2*1024*1024){setStatus('[data-chat-status]','Ảnh tối đa 2 MB.','error');clearAttachment();return;}clearAttachment();state.attachment={file,url:URL.createObjectURL(file)};preview.hidden=false;const row=document.createElement('div');row.className='preview-row';const img=document.createElement('img');img.className='preview-thumb';img.src=state.attachment.url;img.alt='Xem trước ảnh';const meta=document.createElement('div');meta.className='preview-meta';const name=document.createElement('strong');name.textContent=file.name;const size=document.createElement('span');size.textContent=`${(file.size/1024/1024).toFixed(1)} MB · DEMO`;meta.append(name,size);const cancel=document.createElement('button');cancel.type='button';cancel.className='preview-cancel';cancel.textContent='Hủy';cancel.addEventListener('click',clearAttachment);row.append(img,meta,cancel);preview.append(row);setStatus('[data-chat-status]','DEMO · Ảnh chỉ được lưu trên thiết bị này, không được tải lên nhà thuốc.','warning');updateSend();});
  installEnterToSend($('#message-input'), $('[data-message-form]'));
  $('#message-input').addEventListener('input',updateSend);
  $('[data-message-form]').addEventListener('submit',async e=>{e.preventDefault();if(!state.conversation)return;const text=$('#message-input').value.trim(),file=state.attachment?.file;if(!text&&!file)return;if (apiEnabled) {
      try {
        await apiRequest('/api/messaging/threads/' + state.conversation.id + '/messages', { method: 'POST', body: { body: text, image: await readImage(file) } });
        $('#message-input').value = '';
        clearAttachment();
        await refreshChat();
      } catch (error) { chatError(error); }
      return;
    }
    const commit=image=>{state.conversation.messages.push({from:'customer',text,image,imageName:file?.name,createdAt:new Date().toISOString()});state.conversation.updatedAt=new Date().toISOString();state.conversation.unreadForPharmacy=(Number(state.conversation.unreadForPharmacy)||0)+1;state.conversations.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));if(saveChats()){renderMessages();renderConversations();$('#message-input').value='';clearAttachment();setStatus('[data-chat-status]','DEMO · Đã lưu trên thiết bị này; nhà thuốc có thể xem trong Hộp thư trên cùng trình duyệt.','warning');}};if(!file){commit(null);return;}const reader=new FileReader();reader.onload=()=>commit(String(reader.result));reader.onerror=()=>setStatus('[data-chat-status]','Không đọc được ảnh đã chọn.','error');reader.readAsDataURL(file);});
  const viewer=$('[data-image-viewer]');function openImage(src,alt){const img=$('img',viewer);img.src=src;img.alt=alt;viewer.showModal();} $('[data-close-viewer]').addEventListener('click',()=>viewer.close());viewer.addEventListener('click',e=>{if(e.target===viewer)viewer.close();});

  function renderProfile(){const profile=jsonRead(STORE.profile,null),button=$('[data-signin]');if(profile){$('[data-profile-name]').textContent=profile.name;$('[data-profile-role]').textContent=`${profile.email||'Thông tin lưu cục bộ'} · Hồ sơ DEMO`;button.textContent='Chỉnh sửa hồ sơ';}else{$('[data-profile-name]').textContent='Chưa tạo hồ sơ demo';$('[data-profile-role]').textContent='Tạo hồ sơ thử nghiệm và lưu trên thiết bị này.';button.textContent='Tạo hồ sơ DEMO';}renderHealthSummary(profile?.email);setStatus('[data-profile-status]',profile?'DEMO · Hồ sơ lưu trên thiết bị này, chưa kết nối tài khoản.':'');}
  function renderHealthSummary(email) {
    const target = $('[data-health-summary]'); target.replaceChildren();
    if (!email) return;
    try {
      const health = customerProfile(email);
      for (const [label, value] of [['Số điện thoại', health.phone], ['Địa chỉ', health.address], ['Tiền sử bệnh', health.history], ['Dị ứng', health.allergies]]) {
        const line = document.createElement('p'), title = document.createElement('strong');
        title.textContent = label + ': '; line.append(title, document.createTextNode(value || 'Chưa nhập')); target.append(line);
      }
    } catch { target.textContent = 'Chưa đọc được thông tin hồ sơ.'; }
  }
  const renderAccount = apiEnabled ? installProfile(() => refreshCustomerOrders(true)) : null;
  if (!apiEnabled) {
  $('[data-signin]').addEventListener('click',()=>{const profile=jsonRead(STORE.profile,null),form=$('[data-profile-form]');form.elements.name.value=profile?.name||'';form.elements.email.value=profile?.email||'';const saved=customerProfile(profile?.email);for(const key of ['phone','address','history','allergies'])form.elements[key].value=saved[key]||'';const status=form.querySelector('[data-health-status]');if(status)status.textContent='';$('[data-profile-dialog]').showModal();});
  $('[data-profile-cancel]').addEventListener('click',()=>$('[data-profile-dialog]').close());
  $('[data-profile-form]').addEventListener('submit',e=>{e.preventDefault();const form=e.currentTarget;if(!form.reportValidity())return;try{saveCustomerProfile(form.elements.email.value,Object.fromEntries(new FormData(form)));localStorage.setItem(STORE.profile,JSON.stringify({name:form.elements.name.value.trim(),email:form.elements.email.value.trim()}));$('[data-profile-dialog]').close();renderProfile();refreshCustomerOrders(true);setStatus('[data-profile-status]','Đã lưu hồ sơ demo trên thiết bị này.','success');}catch(error){let status=$('[data-profile-form] [data-health-status]');if(!status){status=document.createElement('p');status.dataset.healthStatus='';status.setAttribute('role','status');$('[data-profile-form]').append(status);}status.textContent=error.message||'Không thể lưu hồ sơ.';}});

  window.addEventListener('storage',e=>{if(e.key===STORE.profile||e.key?.startsWith('sp_demo_customer_profile:'))renderProfile();if(e.key===STORE.chats){state.conversations=jsonRead(STORE.chats,[]);if(state.conversation)state.conversation=state.conversations.find(c=>c.id===state.conversation.id)||state.conversation;renderConversations();renderMessages();}});
  }
  parseRoute();
})();
