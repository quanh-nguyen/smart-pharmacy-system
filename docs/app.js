(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const state = { route: 'home', map: null, markers: new Map(), center: null, radius: 3000, lastQuery: '', circle: null, routeLine: null, routeController: null, routeRequest: 0, pharmacies: [], current: null, conversations: [], conversation: null, attachment: null };
  const STORE = { chats: 'smart-pharmacy.demo.chats.v1', profile: 'smart-pharmacy.demo.profile.v1' };
  const esc = (v = '') => String(v);
  const setStatus = (sel, value, tone = '') => $$(sel).forEach(n => { n.textContent = value; n.dataset.tone = tone; });
  const jsonRead = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const saveChats = () => { try { localStorage.setItem(STORE.chats, JSON.stringify(state.conversations)); return true; } catch { setStatus('[data-chat-status]', 'Không lưu được vào localStorage. Thử xóa bớt hội thoại hoặc ảnh.', 'error'); return false; } };
  const routeLink = (route) => { location.hash = route; };

  function show(route) {
    const known = ['home', 'search', 'detail', 'messages', 'profile'];
    state.route = known.includes(route) ? route : 'home';
    $$('[data-view]').forEach(v => { v.hidden = v.dataset.view !== state.route; });
    $$('[data-route]').forEach(a => a.dataset.route === state.route ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    document.title = ({home:'Smart Pharmacy — Tìm nhà thuốc phù hợp',search:'Tìm nhà thuốc — Smart Pharmacy',detail:'Thông tin nhà thuốc — Smart Pharmacy',messages:'Tin nhắn — Smart Pharmacy',profile:'Hồ sơ — Smart Pharmacy'})[state.route];
    $('.primary-nav').classList.remove('is-open'); $('.menu-toggle').setAttribute('aria-expanded', 'false');
    if (state.route === 'search') { initMap(); requestAnimationFrame(() => state.map?.invalidateSize()); }
    if (state.route === 'messages') renderConversations();
    if (state.route === 'profile') renderProfile();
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

  function initMap() {
    const root = $('#search-map'); if (!root || state.map) return state.map;
    if (!window.L) { $('[data-map-help]').textContent = 'Không tải được Leaflet. Kiểm tra kết nối CDN rồi tải lại trang.'; setStatus('[data-map-status]', 'Thư viện bản đồ chưa tải được.'); return null; }
    state.map = L.map(root, { scrollWheelZoom: false }).setView([16.2, 106.2], 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(state.map);
    state.map.on('click', e => runSearch('', { latitude: e.latlng.lat, longitude: e.latlng.lng }));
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
    if (!point || !Number.isFinite(point.latitude) || point.latitude < -90 || point.latitude > 90 || !Number.isFinite(point.longitude) || point.longitude < -180 || point.longitude > 180) return null;
    const address = [tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'], tags['addr:city'] || tags['addr:province']].filter(Boolean).join(', ');
    const id = `${el.type}/${el.id}`;
    return { id, name: tags.name || tags['name:vi'] || tags.brand || 'Nhà thuốc (chưa cập nhật tên)', address: address || 'Chưa có địa chỉ chi tiết', phone: tags.phone || tags['contact:phone'] || '', hours: tags.opening_hours || '', point, source: 'OpenStreetMap' };
  }
  const geocodeCache = new Map(); let lastGeocodeAt = 0;
  async function geocode(query, signal) {
    const key = query.trim().toLocaleLowerCase('vi'); if (geocodeCache.has(key)) return geocodeCache.get(key);
    const wait = Math.max(0, 1100 - (Date.now() - lastGeocodeAt));
    if (wait) await new Promise((resolve, reject) => { const timer=setTimeout(resolve,wait); signal.addEventListener('abort',()=>{clearTimeout(timer);reject(new DOMException('Aborted','AbortError'));},{once:true}); });
    const url = new URL('https://nominatim.openstreetmap.org/search'); url.search = new URLSearchParams({ q: query, format: 'jsonv2', limit: '1', addressdetails: '1' });
    lastGeocodeAt = Date.now();
    const res = await fetch(url, { signal, headers: { Accept: 'application/json' } }); if (!res.ok) throw new Error(`Nominatim trả HTTP ${res.status}`);
    const data = await res.json(); if (!data.length) { const error=new Error('Không tìm thấy địa chỉ. Hãy thử tên đường, phường hoặc thành phố cụ thể hơn.'); error.code='GEOCODE_NOT_FOUND'; throw error; }
    const point={ latitude: Number(data[0].lat), longitude: Number(data[0].lon), label: data[0].display_name }; geocodeCache.set(key,point); return point;
  }
  const OVERPASS_ENDPOINTS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter'
  ];
  const searchCache = new Map();
  const SEARCH_CACHE_TTL = 3 * 60 * 1000;
  const OVERPASS_TIMEOUT_MS = 30000;
  const OVERPASS_ATTEMPTS_PER_ENDPOINT = 2;
  let localCatalogPromise;
  async function localFallback(point,radius){
    if(!localCatalogPromise)localCatalogPromise=fetch(new URL('data/pharmacies/vietnam.json',document.baseURI),{cache:'force-cache'}).then(async response=>{if(!response.ok)throw new Error(`Danh mục dự phòng trả HTTP ${response.status}`);const data=await response.json();if(!data||!Array.isArray(data.elements))throw new Error('Danh mục dự phòng không có mảng elements hợp lệ');return data.elements;}).catch(error=>{localCatalogPromise=null;throw error});
    const elements=await localCatalogPromise,unique=new Map();
    for(const element of elements){const tags=element?.tags||{},country=String(tags['addr:country']||'').trim().toUpperCase();if(!(tags.amenity==='pharmacy'||tags.healthcare==='pharmacy'||['pharmacy','drugstore'].includes(tags.shop))||(country&&!['VN','VNM'].includes(country)))continue;const item=pharmacyFromOsm(element);if(!item)continue;const distance=haversine(point,item.point);if(distance>radius)continue;if(!unique.has(item.id))unique.set(item.id,{...item,distance,source:'Dữ liệu dự phòng cục bộ OpenStreetMap'});}
    return [...unique.values()].sort((a,b)=>a.distance-b.distance);
  }
  const fallbackEligible=error=>['RATE_LIMIT','TIMEOUT','HTTP_ERROR','NETWORK_ERROR','INVALID_DATA','INVALID_JSON','HTML_RESPONSE','OVERPASS_ERROR'].includes(error?.code);
  const searchCacheKey = (point, radius) => `${point.latitude.toFixed(5)},${point.longitude.toFixed(5)}:${radius}`;
  const waitForRetry = (ms, signal) => new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
  });
  function retryAfterMs(value) {
    if (!value) return null;
    const seconds = Number(value);
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
    const date = Date.parse(value);
    return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
  }
  function classifyOverpassError(status, message, body = '') {
    const text = `${message} ${body}`.toLowerCase();
    const error = new Error(message || 'Overpass API trả lỗi.');
    error.status = status;
    if (status === 429 || /rate.?limit|too many requests/.test(text)) error.code = 'RATE_LIMIT';
    else if (status === 504 || /timed? ?out|timeout|query timed out|runtime error.*timeout/.test(text)) error.code = 'TIMEOUT';
    else if (status) error.code = 'HTTP_ERROR';
    else error.code = 'NETWORK_ERROR';
    return error;
  }
  function normalizeOverpassElements(data, point) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.elements)) {
      const error = new Error('Response Overpass không có mảng elements hợp lệ.'); error.code = 'INVALID_DATA'; throw error;
    }
    const unique = new Map(), seenPlaces = new Set();
    let invalidElements = 0;
    data.elements.forEach(el => {
      if (!el || !['node', 'way', 'relation'].includes(el.type) || el.id == null || !Number.isSafeInteger(Number(el.id)) || !el.tags || typeof el.tags !== 'object') { invalidElements++; return; }
      const pharmacy = pharmacyFromOsm(el);
      if (!pharmacy) { invalidElements++; return; }
      const placeKey = `${pharmacy.name.trim().toLocaleLowerCase('vi')}|${pharmacy.address.trim().toLocaleLowerCase('vi')}|${pharmacy.point.latitude.toFixed(5)},${pharmacy.point.longitude.toFixed(5)}`;
      const hasPlaceIdentity = !pharmacy.name.includes('(chưa có tên') && !pharmacy.address.includes('chưa có địa chỉ');
      if (!unique.has(pharmacy.id) && (!hasPlaceIdentity || !seenPlaces.has(placeKey))) {
        if (hasPlaceIdentity) seenPlaces.add(placeKey);
        unique.set(pharmacy.id, pharmacy);
      }
    });
    if (data.elements.length && !unique.size && invalidElements) { const error = new Error('Overpass trả danh sách elements nhưng không có phần tử OSM hợp lệ.'); error.code = 'INVALID_DATA'; throw error; }
    return [...unique.values()].map(p => ({ ...p, distance: haversine(point, p.point) })).sort((a, b) => a.distance - b.distance);
  }
  async function requestOverpass(endpoint, query, signal, point) {
    const controller = new AbortController();
    const abortFromCaller = () => controller.abort();
    signal.addEventListener('abort', abortFromCaller, { once: true });
    const timeout = setTimeout(() => controller.abort(), OVERPASS_TIMEOUT_MS);
    const started = performance.now();
    let response = null, body = '';
    try {
      response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', Accept: 'application/json' }, body: new URLSearchParams({ data: query }), signal: controller.signal });
      body = await response.text();
      const elapsedMs = Math.round(performance.now() - started);
      const contentType = response.headers.get('Content-Type') || '';
      let data;
      let jsonParseError = null;
      try { data = JSON.parse(body); } catch (error) { jsonParseError = error; }
      console.info('[Smart Pharmacy][Overpass] ' + JSON.stringify({ endpoint, query, status: response.status, contentType, elapsedMs, retryAfter: response.headers.get('Retry-After'), responseBody: body.slice(0, 2000) }));
      if (!response.ok) {
        const error = classifyOverpassError(response.status, `Overpass trả HTTP ${response.status}`, body.slice(0, 500));
        error.retryAfter = retryAfterMs(response.headers.get('Retry-After'));
        throw error;
      }
      const isHtmlBody = /^\s*(?:<!doctype\s+html|<html|<\?xml)/i.test(body);
      const isHtmlResponse = isHtmlBody || (/text\/html|application\/xhtml\+xml/i.test(contentType) && Boolean(jsonParseError));
      if (isHtmlResponse) {
        const serverText = body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
        const error = new Error(`Overpass trả HTTP ${response.status} dạng HTML thay vì JSON${serverText ? `: ${serverText.slice(0, 260)}` : ''}`);
        error.code = 'HTML_RESPONSE'; error.status = response.status; throw error;
      }
      if (jsonParseError) { const error = new Error(`Overpass trả JSON không hợp lệ: ${jsonParseError.message}`); error.code = 'INVALID_JSON'; error.status = response.status; throw error; }
      if (!data || typeof data !== 'object' || Array.isArray(data)) { const error = new Error('Overpass trả JSON nhưng payload không phải object.'); error.code = 'INVALID_DATA'; error.status = response.status; throw error; }
      if (data.remark) {
        const error = classifyOverpassError(0, `Overpass remark: ${String(data.remark).slice(0, 400)}`, String(data.remark));
        if (error.code === 'NETWORK_ERROR') error.code = 'OVERPASS_ERROR';
        throw error;
      }
      return normalizeOverpassElements(data, point);
    } catch (err) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      console.error('[Smart Pharmacy][Overpass] request failed ' + JSON.stringify({ endpoint, query, status: response?.status ?? null, contentType: response?.headers.get('Content-Type') ?? null, retryAfter: response?.headers.get('Retry-After') ?? null, elapsedMs: Math.round(performance.now() - started), responseBody: body ? body.slice(0, 2000) : null, error: err.message }));
      if (controller.signal.aborted) { const error = new Error(`Overpass timeout sau ${OVERPASS_TIMEOUT_MS / 1000} giây`); error.code = 'TIMEOUT'; throw error; }
      if (!err.code) throw classifyOverpassError(0, err.message || 'Không kết nối được Overpass.');
      throw err;
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abortFromCaller);
    }
  }
  async function overpass(point, radius, signal) {
    if (!Number.isFinite(point.latitude) || point.latitude < -90 || point.latitude > 90 || !Number.isFinite(point.longitude) || point.longitude < -180 || point.longitude > 180) { const error = new Error('Tọa độ tìm kiếm không hợp lệ.'); error.code = 'INVALID_COORDINATES'; throw error; }
    if (![1000, 3000, 5000, 10000, 25000].includes(radius)) { const error = new Error('Bán kính tìm kiếm không hợp lệ.'); error.code = 'INVALID_RADIUS'; throw error; }
    const around = `["amenity"="pharmacy"](around:${radius},${point.latitude},${point.longitude})`;
    const query = `[out:json][timeout:25];(node${around};way${around};relation${around};);out center tags;`;
    const key = searchCacheKey(point, radius), cached = searchCache.get(key);
    if (cached && Date.now() - cached.at < SEARCH_CACHE_TTL) { console.info('[Smart Pharmacy][Overpass] cache hit', { key, count: cached.items.length }); return cached.items; }
    let lastError;
    for (const endpoint of OVERPASS_ENDPOINTS) {
      for (let attempt = 1; attempt <= OVERPASS_ATTEMPTS_PER_ENDPOINT; attempt++) {
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
        try {
          const items = await requestOverpass(endpoint, query, signal, point);
          searchCache.set(key, { at: Date.now(), items });
          if (searchCache.size > 40) searchCache.delete(searchCache.keys().next().value);
          return items;
        } catch (error) {
          if (signal.aborted) throw error;
          lastError = error;
          console.warn('[Smart Pharmacy][Overpass] request failed ' + JSON.stringify({ endpoint, attempt, code: error.code, status: error.status, message: error.message }));
          if (['INVALID_DATA', 'INVALID_JSON', 'HTML_RESPONSE', 'OVERPASS_ERROR'].includes(error.code)) break;
          if (attempt < OVERPASS_ATTEMPTS_PER_ENDPOINT) {
            const delay = error.retryAfter ?? (600 * (2 ** (attempt - 1)));
            if (delay <= 30000) await waitForRetry(delay, signal);
            else break;
          }
        }
      }
    }
    throw lastError || new Error('Tất cả endpoint Overpass đều không phản hồi.');
  }
  function drawResults(items, point) {
    clearMarkers(); state.pharmacies = items;
    const root = $('[data-results]'); root.replaceChildren();
    if (!items.length) { const empty = document.createElement('div'); empty.className = 'empty-state'; empty.innerHTML = '<h3>Chưa tìm thấy nhà thuốc phù hợp trong khu vực này</h3><p>Bạn có thể thử tăng bán kính tìm kiếm.</p>'; root.append(empty); }
    items.forEach(p => {
      const card = document.createElement('article'); card.className = 'pharmacy-card'; card.dataset.pharmacyId = p.id;
      const h = document.createElement('h3'), name = document.createElement('button'); name.type='button'; name.className='pharmacy-name'; name.textContent=p.name; name.addEventListener('click',()=>renderDetail(p)); h.append(name); card.append(h);
      const address=document.createElement('p'); address.textContent=p.address; card.append(address);
      const distance=document.createElement('p'); distance.className='pharmacy-distance'; distance.textContent=`Cách điểm tìm kiếm ${distanceLabel(p.distance)}`; card.append(distance);
      if(p.phone){const phone=document.createElement('p');phone.className='pharmacy-phone';phone.textContent=`Điện thoại: ${p.phone}`;card.append(phone);}
      if(p.hours){const hours=document.createElement('p');hours.className='pharmacy-status';hours.textContent=`Giờ hoạt động: ${p.hours}`;card.append(hours);}
      const actions=document.createElement('div');actions.className='pharmacy-card-actions';
      const directions=document.createElement('button');directions.type='button';directions.className='button button-primary';directions.textContent='Chỉ đường';directions.addEventListener('click',()=>getDirections(p));actions.append(directions);
      if(p.phone){const call=document.createElement('a');call.className='button button-secondary';call.href=`tel:${encodeURIComponent(p.phone)}`;call.textContent='Gọi nhà thuốc';actions.append(call);}
      const msg=document.createElement('button');msg.type='button';msg.className='button button-secondary';msg.textContent='Nhắn tin';msg.addEventListener('click',()=>startConversation(p));actions.append(msg); card.append(actions); root.append(card);
      const marker=L.marker([p.point.latitude,p.point.longitude],{title:p.name,alt:p.name}).addTo(state.map).bindPopup(`<strong>${escapeHtml(p.name)}</strong><br>${escapeHtml(p.address)}`);
      marker.on('click',()=>{selectCard(p.id);if(state.routeLine)getDirections(p);}); state.markers.set(p.id,marker);
    });
    $('[data-result-count]').textContent=`${items.length} nhà thuốc`;
    if(items.length){const bounds=L.latLngBounds([[point.latitude,point.longitude],...items.map(p=>[p.point.latitude,p.point.longitude])]);state.map.fitBounds(bounds.pad(.18),{maxZoom:15});}
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function selectCard(id) { $$('.pharmacy-card').forEach(c=>c.classList.toggle('is-selected',c.dataset.pharmacyId===id)); const card=$(`[data-pharmacy-id="${CSS.escape(id)}"]`); card?.scrollIntoView({block:'nearest',behavior:'smooth'}); }
  let searchController, activeSearchKey = '', activeSearchPromise = null;
  function setFallbackNotice(active){const note=$('[data-fallback-note]');if(note)note.hidden=!active;}
  async function runSearch(query, coords = null) {
    state.radius = Number($('#search-radius')?.value || 3000);
    if(!coords&&query.trim()){state.lastQuery=query.trim();state.center=null;}
    if (!coords && !query.trim()) { setStatus('[data-search-status]', 'Nhập địa chỉ hoặc khu vực để tìm kiếm.', 'error'); return; }
    const key = `${coords ? `${coords.latitude.toFixed(5)},${coords.longitude.toFixed(5)}` : query.trim().toLocaleLowerCase('vi')}|${state.radius}`;
    if (key === activeSearchKey && activeSearchPromise) return activeSearchPromise;
    searchController?.abort(); searchController = new AbortController(); const { signal } = searchController;
    activeSearchKey = key;
    const button = $('[data-view="search"] [data-search-form] [type="submit"]'); if (button) button.disabled = true;
    setFallbackNotice(false);
    setStatus('[data-search-status]', 'Đang tìm nhà thuốc phù hợp…');
    $('[data-map-help]').textContent = 'Đang tìm nhà thuốc trong khu vực đã chọn.';
    activeSearchPromise = (async () => {
      let searchPoint=coords||null;
      try {
        const point = coords || await geocode(query.trim(), signal); searchPoint=point; if (signal.aborted) return;
        const items = await overpass(point, state.radius, signal); if (signal.aborted) return;
        setCenter(point); drawResults(items, point);
        setFallbackNotice(false);
        setStatus('[data-search-status]', items.length ? `Tìm thấy ${items.length} nhà thuốc phù hợp trong khu vực này.` : 'Chưa tìm thấy nhà thuốc phù hợp trong khu vực này. Bạn có thể thử tăng bán kính tìm kiếm.', items.length ? 'success' : '');
        $('[data-map-help]').textContent = items.length ? 'Chọn nhà thuốc trên bản đồ hoặc trong danh sách để xem chi tiết.' : 'Bạn có thể thử tăng bán kính tìm kiếm.';
        setStatus('[data-map-status]', items.length ? `${items.length} nhà thuốc được tìm thấy.` : 'Chưa tìm thấy nhà thuốc phù hợp.');
      } catch (err) {
        if (signal.aborted) return;
        if (err.code === 'GEOCODE_NOT_FOUND') {setStatus('[data-search-status]', err.message, 'error');$('[data-map-help]').textContent='Không tìm thấy địa chỉ. Hãy thử thêm tên đường, phường hoặc thành phố.';}
        else {
          if(fallbackEligible(err)){
            try{const point=searchPoint||state.center;if(point){const items=await localFallback(point,state.radius);if(signal.aborted)return;if(items.length){setCenter(point);drawResults(items,point);setFallbackNotice(true);setStatus('[data-search-status]','Đang hiển thị các nhà thuốc phù hợp trong khu vực. Thông tin có thể chưa được cập nhật mới nhất.','warning');$('[data-map-help]').textContent='Chọn nhà thuốc trên bản đồ hoặc trong danh sách để xem chi tiết.';setStatus('[data-map-status]',`${items.length} nhà thuốc được tìm thấy.`);return;}err.localFallbackEmpty=true;}}catch(fallbackError){err.localFallbackError=fallbackError.message;console.error('[Smart Pharmacy][Local fallback] request failed '+JSON.stringify({url:new URL('data/pharmacies/vietnam.json',document.baseURI).href,error:fallbackError.message}));}
          }
          console.error('[Smart Pharmacy][Search] request failed '+JSON.stringify({code:err.code||'UNKNOWN',status:err.status??null,message:err.message,localFallbackEmpty:Boolean(err.localFallbackEmpty),localFallbackError:err.localFallbackError||null}));
          setFallbackNotice(false);
          setStatus('[data-search-status]', 'Hiện chưa thể tải danh sách nhà thuốc. Vui lòng thử lại sau.', 'error');
          $('[data-map-help]').textContent = state.pharmacies.length ? 'Các kết quả đã tải trước đó vẫn đang hiển thị.' : 'Vui lòng thử tìm lại sau.';
        }
      } finally {
        if (activeSearchKey === key) { if (button) button.disabled = false; activeSearchPromise = null; activeSearchKey = ''; }
      }
    })();
    return activeSearchPromise;
  }
  $$('[data-search-form]').forEach(form=>form.addEventListener('submit',e=>{e.preventDefault();const query=form.querySelector('[name=q]').value;$$('[data-search-form] [name=q]').forEach(i=>i.value=query);if(location.hash!=='#search')routeLink('search');setTimeout(()=>runSearch(query),0);}));
  $('#search-radius').addEventListener('change',()=>{state.radius=Number($('#search-radius').value);if(state.center)runSearch('',state.center);else if(state.lastQuery)runSearch(state.lastQuery);});
  document.addEventListener('smartpharmacy:location-found',e=>{if(location.hash!=='#search')routeLink('search');setTimeout(()=>runSearch('',e.detail),0);});

  function renderDetail(p) {
    state.current=p; const root=$('[data-pharmacy-detail]');root.className='detail-content';root.replaceChildren();
    const ey=document.createElement('p');ey.className='eyebrow';ey.textContent='Thông tin nhà thuốc';const title=document.createElement('h1');title.textContent=p.name;
    const grid=document.createElement('div');grid.className='detail-grid';const info=document.createElement('section');info.className='detail-card';const heading=document.createElement('h2');heading.textContent='Thông tin có trên bản đồ';info.append(heading);const dl=document.createElement('dl');dl.className='detail-info';[['Địa chỉ',p.address],['Điện thoại',p.phone],['Giờ hoạt động',p.hours],['Khoảng cách',p.distance!=null?distanceLabel(p.distance):'']].forEach(([k,v])=>{if(v){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;dl.append(dt,dd);}});info.append(dl);
    const about=document.createElement('section');about.className='detail-card';const aboutHeading=document.createElement('h2');aboutHeading.textContent='Lưu ý';const text=document.createElement('p');text.className='detail-intro';text.textContent='Một số thông tin có thể chưa đầy đủ hoặc chưa được cập nhật. Vui lòng liên hệ nhà thuốc để xác nhận.';const actions=document.createElement('div');actions.className='detail-actions';
    if(p.phone){const call=document.createElement('a');call.className='button button-primary';call.href=`tel:${encodeURIComponent(p.phone)}`;call.textContent='Gọi nhà thuốc';actions.append(call);}
    const chat=document.createElement('button');chat.type='button';chat.className='button button-secondary';chat.textContent='Nhắn tin (DEMO)';chat.addEventListener('click',()=>startConversation(p));actions.append(chat);
    const direction=document.createElement('button');direction.type='button';direction.className='button button-secondary';direction.textContent='Tính đường đi';direction.addEventListener('click',()=>getDirections(p));actions.append(direction);
    about.append(aboutHeading,text,actions);grid.append(info,about);root.append(ey,title,grid);if(location.hash!==`#detail/${encodeURIComponent(p.id)}`)routeLink(`detail/${encodeURIComponent(p.id)}`);
  }
  function renderUnavailableDetail(){const root=$('[data-pharmacy-detail]');root.className='detail-empty';root.innerHTML='<p class="eyebrow">Thông tin nhà thuốc</p><h1>Không còn dữ liệu chi tiết</h1><p>Hãy tìm lại nhà thuốc để xem thông tin hiện có.</p><a class="button button-secondary" href="#search">Tìm nhà thuốc</a>';}
  function selectCardById(id){selectCard(id);const marker=state.markers.get(id);marker?.openPopup();}
  async function getDirections(p) {
    if(!state.center){setStatus('[data-search-status]','Hãy chọn điểm tìm kiếm hoặc dùng vị trí hiện tại trước.','error');routeLink('search');return;}
    routeLink('search');
    clearDirections();
    const request=++state.routeRequest, controller=new AbortController(); state.routeController=controller;
    const start=state.center,end=p.point,panel=$('[data-directions-panel]');panel.hidden=false;
    $('[data-directions-title]').textContent=`Đến ${p.name}`;
    $('[data-directions-summary]').textContent='Đang yêu cầu tuyến đường từ OSRM…';
    $('[data-directions-status]').textContent=''; setStatus('[data-search-status]','Đang tính tuyến đường bằng OSRM…');
    const timeout=setTimeout(()=>controller.abort(),20000);
    try {
      const url=`https://router.project-osrm.org/route/v1/driving/${start.longitude},${start.latitude};${end.longitude},${end.latitude}?overview=full&geometries=geojson&steps=true&alternatives=false`;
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

  state.conversations=jsonRead(STORE.chats,[]);if(!Array.isArray(state.conversations))state.conversations=[];
  function conversationName(c){return c.pharmacyName||'Nhà thuốc đã liên hệ';}
  function conversationAddress(c){return c.address||'Hội thoại demo lưu trên thiết bị';}
  function startConversation(p) {
    const customer=jsonRead(STORE.profile,{}),identity={customerName:customer?.name||'Khách hàng',customerEmail:customer?.email||'',customerAvatar:customer?.avatar||''};
    let c=state.conversations.find(x=>x.pharmacyId===p.id);if(!c){c={id:`demo-${p.id}`,pharmacyId:p.id,pharmacyName:p.name,address:p.address,messages:[],updatedAt:new Date().toISOString(),...identity};state.conversations.unshift(c);}else Object.assign(c,identity,{pharmacyName:p.name,address:p.address});saveChats();
    state.conversation=c;routeLink('messages');setTimeout(()=>selectConversation(c),0);
  }
  function renderConversations() {
    const root=$('[data-conversations]');root.replaceChildren();const q=$('.conversation-search input').value.trim().toLocaleLowerCase('vi');
    const matches=state.conversations.filter(c=>`${conversationName(c)} ${conversationAddress(c)} ${c.messages.at(-1)?.text||''}`.toLocaleLowerCase('vi').includes(q));
    if(!matches.length){const box=document.createElement('div');box.className='empty-state compact';const h=document.createElement('h2');h.textContent=q?'Không tìm thấy cuộc trò chuyện':'Chưa có cuộc trò chuyện';const p=document.createElement('p');p.textContent=q?'Thử từ khóa khác.':'Mở một nhà thuốc từ kết quả rồi chọn Nhắn tin. Hội thoại được lưu cục bộ dạng DEMO.';box.append(h,p);root.append(box);}
    matches.forEach(c=>{const b=document.createElement('button');b.type='button';b.className='conversation-item';b.setAttribute('aria-current',String(state.conversation?.id===c.id));const a=document.createElement('span');a.className='avatar';a.textContent='+';a.setAttribute('aria-hidden','true');const copy=document.createElement('span');copy.className='conversation-item-copy';const top=document.createElement('span');top.className='conversation-item-top';const name=document.createElement('strong');name.textContent=conversationName(c);const time=document.createElement('time');time.textContent=new Date(c.updatedAt).toLocaleDateString('vi-VN');top.append(name,time);const last=document.createElement('p');last.textContent=c.messages.at(-1)?.text|| (c.messages.at(-1)?.image?'Đã gửi ảnh':'Bắt đầu trò chuyện');copy.append(top,last);b.append(a,copy);b.addEventListener('click',()=>selectConversation(c));root.append(b);});
    updateAttachmentAvailability();
    $('[data-demo-chip]').hidden=false;setStatus('[data-chat-status]','DEMO · Hội thoại và ảnh chỉ lưu trên thiết bị này; nhà thuốc không nhận được tin nhắn.','warning');
  }
  function selectConversation(c) { state.conversation=c;$('.chat-panel').closest('[data-messenger]').dataset.chatOpen='true';$('[data-chat-title]').textContent=conversationName(c);$('[data-chat-subtitle]').textContent=conversationAddress(c);const link=$('[data-chat-detail]');link.hidden=false;link.onclick=e=>{e.preventDefault();const p=state.pharmacies.find(x=>x.id===c.pharmacyId);if(p)renderDetail(p);else routeLink('search');};$('[data-message-form] textarea').disabled=false;updateAttachmentAvailability();renderMessages();renderConversations(); }
  function renderMessages() {const root=$('[data-messages]');root.replaceChildren();const msgs=state.conversation?.messages||[];if(!msgs.length){const empty=document.createElement('div');empty.className='empty-state';const h=document.createElement('h2');h.textContent='Bắt đầu cuộc trò chuyện';const p=document.createElement('p');p.textContent='Đây là mô phỏng frontend. Tin nhắn sẽ không được gửi tới nhà thuốc.';empty.append(h,p);root.append(empty);return;}msgs.forEach(m=>appendMessage(m));root.scrollTop=root.scrollHeight;}
  function appendMessage(m) {const root=$('[data-messages]'),bubble=document.createElement('article');bubble.className='message'+(m.from==='pharmacy'?'':' is-own');if(m.text){const body=document.createElement('div');body.textContent=m.text;bubble.append(body);}if(m.image){const img=document.createElement('img');img.className='message-image';img.src=m.image;img.alt=m.imageName||'Ảnh demo';img.addEventListener('click',()=>openImage(img.src,img.alt));bubble.append(img);}const time=document.createElement('time');time.textContent=new Date(m.createdAt).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'});bubble.append(time);root.append(bubble);}
  $('.conversation-search input').addEventListener('input',renderConversations);$('[data-refresh-conversations]').addEventListener('click',()=>{state.conversations=jsonRead(STORE.chats,[]);renderConversations();});
  $('[data-back-conversations]').addEventListener('click',()=>{$('[data-messenger]').dataset.chatOpen='false';});
  const imageInput=$('[data-image-input]'), preview=$('[data-attachment-preview]');
  function updateAttachmentAvailability(){const button=$('[data-attach-image]');if(button)button.disabled=!state.conversation;}
  $('[data-attach-image]').addEventListener('click',()=>{if(!state.conversation)return;imageInput.click()});
  function clearAttachment(){if(state.attachment?.url)URL.revokeObjectURL(state.attachment.url);state.attachment=null;imageInput.value='';preview.hidden=true;preview.replaceChildren();updateSend();}
  function updateSend(){const text=$('#message-input').value.trim();$('[data-message-form] [type=submit]').disabled=!state.conversation||(!text&&!state.attachment);}
  imageInput.addEventListener('change',()=>{const file=imageInput.files?.[0];if(!file)return;if(!file.type.startsWith('image/')){setStatus('[data-chat-status]','Chỉ chọn tệp hình ảnh.','error');clearAttachment();return;}if(file.size>2*1024*1024){setStatus('[data-chat-status]','Ảnh demo tối đa 2 MB để phù hợp giới hạn lưu trữ trên trình duyệt.','error');clearAttachment();return;}clearAttachment();state.attachment={file,url:URL.createObjectURL(file)};preview.hidden=false;const row=document.createElement('div');row.className='preview-row';const img=document.createElement('img');img.className='preview-thumb';img.src=state.attachment.url;img.alt='Xem trước ảnh';const meta=document.createElement('div');meta.className='preview-meta';const name=document.createElement('strong');name.textContent=file.name;const size=document.createElement('span');size.textContent=`${(file.size/1024/1024).toFixed(1)} MB · DEMO`;meta.append(name,size);const cancel=document.createElement('button');cancel.type='button';cancel.className='preview-cancel';cancel.textContent='Hủy';cancel.addEventListener('click',clearAttachment);row.append(img,meta,cancel);preview.append(row);setStatus('[data-chat-status]','DEMO · Ảnh chỉ được lưu trên thiết bị này, không được tải lên nhà thuốc.','warning');updateSend();});
  $('#message-input').addEventListener('input',updateSend);
  $('[data-message-form]').addEventListener('submit',e=>{e.preventDefault();if(!state.conversation)return;const text=$('#message-input').value.trim(),file=state.attachment?.file;if(!text&&!file)return;const commit=image=>{state.conversation.messages.push({from:'customer',text,image,imageName:file?.name,createdAt:new Date().toISOString()});state.conversation.updatedAt=new Date().toISOString();state.conversation.unreadForPharmacy=(Number(state.conversation.unreadForPharmacy)||0)+1;state.conversations.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));if(saveChats()){renderMessages();renderConversations();$('#message-input').value='';clearAttachment();setStatus('[data-chat-status]','DEMO · Đã lưu trên thiết bị này; nhà thuốc không nhận được tin nhắn.','warning');}};if(!file){commit(null);return;}const reader=new FileReader();reader.onload=()=>commit(String(reader.result));reader.onerror=()=>setStatus('[data-chat-status]','Không đọc được ảnh đã chọn.','error');reader.readAsDataURL(file);});
  const viewer=$('[data-image-viewer]');function openImage(src,alt){const img=$('img',viewer);img.src=src;img.alt=alt;viewer.showModal();} $('[data-close-viewer]').addEventListener('click',()=>viewer.close());viewer.addEventListener('click',e=>{if(e.target===viewer)viewer.close();});

  function renderProfile(){const profile=jsonRead(STORE.profile,null),button=$('[data-signin]');if(profile){$('[data-profile-name]').textContent=profile.name;$('[data-profile-role]').textContent=`${profile.email||'Thông tin lưu cục bộ'} · Hồ sơ DEMO`;button.textContent='Chỉnh sửa hồ sơ';}else{$('[data-profile-name]').textContent='Chưa tạo hồ sơ demo';$('[data-profile-role]').textContent='Tạo hồ sơ thử nghiệm và lưu trên thiết bị này.';button.textContent='Tạo hồ sơ DEMO';}setStatus('[data-profile-status]',profile?'DEMO · Hồ sơ lưu trên thiết bị này, chưa kết nối tài khoản.':'');}
  $('[data-signin]').addEventListener('click',()=>{const profile=jsonRead(STORE.profile,null),form=$('[data-profile-form]');form.elements.name.value=profile?.name||'';form.elements.email.value=profile?.email||'';$('[data-profile-dialog]').showModal();});
  $('[data-profile-cancel]').addEventListener('click',()=>$('[data-profile-dialog]').close());
  $('[data-profile-form]').addEventListener('submit',e=>{e.preventDefault();const form=e.currentTarget;if(!form.reportValidity())return;try{localStorage.setItem(STORE.profile,JSON.stringify({name:form.elements.name.value.trim(),email:form.elements.email.value.trim()}));$('[data-profile-dialog]').close();renderProfile();setStatus('[data-profile-status]','Đã lưu hồ sơ demo trên thiết bị này.','success');}catch{setStatus('[data-profile-status]','Không thể lưu hồ sơ vào localStorage.','error');}});

  window.addEventListener('storage',e=>{if(e.key===STORE.chats){state.conversations=jsonRead(STORE.chats,[]);if(state.conversation)state.conversation=state.conversations.find(c=>c.id===state.conversation.id)||state.conversation;renderConversations();renderMessages();}});
  parseRoute();
})();
