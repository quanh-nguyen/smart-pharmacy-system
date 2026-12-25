import { apiRequest } from './api-client.js';

export async function readImage(file) {
  if (!file) return undefined;
  if (file.size > 2 * 1024 * 1024) throw new Error('Ảnh tối đa 2 MB.');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Không thể đọc ảnh.'));
    reader.readAsDataURL(file);
  });
}

export async function loadImage(img, id) {
  try {
    const { data } = await apiRequest('/api/messaging/images/' + id);
    img.src = data;
  } catch { img.alt = 'Không thể tải ảnh.'; }
}
