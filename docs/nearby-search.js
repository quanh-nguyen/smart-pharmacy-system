import { findPharmacyCatalog, getSearchBounds, prefetchPharmacyCatalog } from './pharmacy-catalog.js';

const CACHE_KEY = 'smartPharmacyNearbyCache_v1';
const TTL = 24 * 60 * 60 * 1000;
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

export const prefetchNearbyPharmacies = prefetchPharmacyCatalog;

function readCache() {
  try {
    const entries = JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
    return Array.isArray(entries) ? entries.filter(e => e && typeof e.key === 'string' &&
      Date.now() - e.savedAt < TTL && Date.now() >= e.savedAt && Array.isArray(e.data?.elements)) : [];
  } catch { return []; }
}

async function liveSearch(bounds, signal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, 8000);
  let startFallback;
  const ready = new Promise(resolve => { startFallback = resolve; });
  const hedge = setTimeout(startFallback, 1200);
  const box = bounds.join(',');
  const query = `[out:json][timeout:25];(nwr["amenity"="pharmacy"](${box});nwr["healthcare"="pharmacy"](${box});nwr["shop"~"^(pharmacy|drugstore)$"](${box}););out center tags;`;
  async function request(server) {
    controller.signal.throwIfAborted();
    const response = await fetch(server, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', Accept: 'application/json' },
      body: new URLSearchParams({ data: query }), signal: controller.signal
    });
    if (!response.ok) throw new Error(`Dịch vụ tìm nhà thuốc trả HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.elements) || data.remark) throw new Error('Dịch vụ chưa trả đủ danh sách nhà thuốc.');
    return data;
  }
  try {
    signal.throwIfAborted();
    return await Promise.any([
      request(SERVERS[0]).catch(error => { startFallback(); throw error; }),
      ready.then(() => request(SERVERS[1]))
    ]);
  } finally {
    clearTimeout(timeout); clearTimeout(hedge); startFallback();
    signal.removeEventListener('abort', abort); controller.abort();
  }
}

// Use the same catalog-first approach as the previous interface. Live services
// only start if the catalog is missing or taking more than 1.5 seconds.
export async function findNearbyPharmacies(point, radius, signal) {
  signal.throwIfAborted();
  const bounds = getSearchBounds(point.latitude, point.longitude, radius);
  const key = JSON.stringify(bounds);
  const cached = readCache().find(entry => entry.key === key);
  if (cached) return cached.data;
  const liveController = new AbortController();
  const abort = () => liveController.abort();
  signal.addEventListener('abort', abort, { once: true });
  let startLive;
  const ready = new Promise(resolve => { startLive = resolve; });
  const timer = setTimeout(startLive, 1500);
  const cancelled = new Promise((_, reject) => {
    liveController.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  });
  try {
    const data = await Promise.race([cancelled, Promise.any([
      findPharmacyCatalog(bounds).catch(error => { startLive(); throw error; }),
      ready.then(() => liveSearch(bounds, liveController.signal))
    ])]);
    signal.throwIfAborted();
    try {
      const entries = readCache().filter(entry => entry.key !== key).slice(-19);
      entries.push({ key, savedAt: Date.now(), data });
      localStorage.setItem(CACHE_KEY, JSON.stringify(entries));
    } catch { /* Search still works when browser storage is unavailable. */ }
    return data;
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error('Chưa tải được danh sách nhà thuốc. Vui lòng thử lại hoặc chọn khu vực khác.');
  } finally {
    clearTimeout(timer); signal.removeEventListener('abort', abort);
    liveController.abort(); startLive();
  }
}
