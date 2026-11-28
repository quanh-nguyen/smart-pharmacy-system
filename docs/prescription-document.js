const doctorLabel = /^(?:(?:họ\s+(?:và\s+)?tên\s+)?b[aá]c\s+s[iĩ](?:\s+(?:kê\s+đơn|điều\s+trị|khám(?:\s+bệnh)?))?|b\.?\s*s(?:\.?\s*(?:ck\s*(?:ii|i|2|1)|nt))?)(?=\s|[.:]|$)[.:\s]*/iu;
const academicTitle = /^(?:(?:pgs|gs)\s*[.:]?\s*)?(?:ts|ths|bs)(?=[.:\s]|$)[.:\s]*/iu;
const directions = /\s*\([^)]*(?:k[yý]|ghi\s+r[oõ]|đ[oó]ng\s+d[aấ]u)[^)]*\)\s*/giu;
const nonName = /\b(?:benh nhan|nguoi benh|ke don|ho ten|ky ten|chu ky|ky va|ghi ro|dong dau|chan doan|loi dan|dien thoai|phong kham|benh vien|don thuoc|thang|chuyen khoa|trung uong|giao su)\b/;
const fold = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');

function nameFromLine(value) {
  const name = String(value || '').replace(directions, '').replace(academicTitle, '').replace(doctorLabel, '').trim();
  const words = name.split(/\s+/);
  return words.length >= 3 && words.length <= 7 && name.length <= 80 &&
    words.every(word => /^\p{L}[\p{L}\p{M}'’-]*$/u.test(word)) && !nonName.test(fold(name))
    ? words.join(' ') : '';
}

export function findDoctorName(readings) {
  const candidates = new Map();
  for (const reading of readings) {
    const lines = reading.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const seen = new Set();
    for (const [index, line] of lines.entries()) {
      const label = line.match(doctorLabel) || line.match(academicTitle);
      if (!label) continue;
      const inline = line.slice(label[0].length).replace(directions, '').trim();
      const nextLine = lines[index + 1];
      const nextName = nextLine && !nextLine.replace(directions, '').trim() ? lines[index + 2] : nextLine;
      const name = nameFromLine(inline || nextName);
      if (!name) continue;
      const key = fold(name);
      if (seen.has(key)) continue;
      seen.add(key);
      const candidate = candidates.get(key) || { name, votes: 0 };
      candidate.votes++;
      if (/[^\x00-\x7f]/.test(name)) candidate.name = name;
      candidates.set(key, candidate);
    }
  }
  const [first, second] = [...candidates.values()].sort((a, b) => b.votes - a.votes);
  return first && first.votes !== second?.votes ? first.name : '';
}

export function readPrescriberLine(text, confidence) {
  const labeled = findDoctorName([text]);
  if (labeled) return labeled;
  if (!(confidence >= 85) || text.trim().includes('\n')) return '';
  const name = nameFromLine(text);
  return name && name.split(' ').every(word => /^\p{Lu}/u.test(word)) ? name : '';
}

function isBlueInk(r, g, b) {
  return b > r + 17 && b > g + 10 && r < 170 && g < 185;
}

function hasBlueStrokesNearStamp({ data, width, height }, { left, right, top, bottom }, padding) {
  let minX = width, maxX = -1, minY = height, maxY = -1, count = 0;
  for (let y = Math.max(0, top - padding); y <= Math.min(height - 1, bottom + padding); y++) {
    for (let x = Math.max(0, left - padding); x <= Math.min(width - 1, right + padding); x++) {
      const i = (y * width + x) * 4;
      if (!isBlueInk(data[i], data[i + 1], data[i + 2])) continue;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      count++;
    }
  }
  const inkWidth = maxX - minX + 1, inkHeight = maxY - minY + 1;
  return count >= padding * 2 && inkWidth >= padding * 2 && inkHeight >= 5 &&
    inkWidth / inkHeight >= 1.2 && count / (inkWidth * inkHeight) <= 0.45;
}

// Look for connected ink shapes in the lower part of the page. These are
// visual cues for review, including when a stamp or signature is unreadable.
export function inspectPrescriptionMarks(image) {
  const { data, width, height } = image;
  const top = Math.floor(height * 0.55);
  const mask = new Uint8Array(width * (height - top));
  for (let i = 0; i < mask.length; i++) {
    const pixel = (top * width + i) * 4;
    const r = data[pixel], g = data[pixel + 1], b = data[pixel + 2];
    if (r >= 85 && r > g + 32 && r > b + 22) mask[i] = 1;
    else if (isBlueInk(r, g, b)) mask[i] = 3;
    else if (Math.max(r, g, b) < 105) mask[i] = 2;
  }

  const minSize = Math.max(8, Math.round(Math.min(width, height) * 0.024));
  const queue = new Int32Array(mask.length);
  let signature = false, stampBounds = null, stampScore = 0;
  for (let i = 0; i < mask.length; i++) {
    const color = mask[i];
    if (!color || (color !== 1 && signature)) continue;
    let left = i % width, right = left, topY = Math.floor(i / width), bottom = topY;
    let count = 1;
    queue[0] = i;
    mask[i] = 0;
    // Bridge small gaps where the red border covers part of a blue stroke.
    const reach = color === 3 ? Math.max(2, Math.round(width * 0.009)) : 1;
    for (let cursor = 0; cursor < count; cursor++) {
      const pixel = queue[cursor];
      const x = pixel % width, y = Math.floor(pixel / width);
      left = Math.min(left, x); right = Math.max(right, x);
      topY = Math.min(topY, y); bottom = Math.max(bottom, y);
      for (let ny = Math.max(0, y - reach); ny <= Math.min(height - top - 1, y + reach); ny++) {
        for (let nx = Math.max(0, x - reach); nx <= Math.min(width - 1, x + reach); nx++) {
          const neighbour = ny * width + nx;
          if (mask[neighbour] !== color) continue;
          mask[neighbour] = 0;
          queue[count++] = neighbour;
        }
      }
    }

    const inkWidth = right - left + 1, inkHeight = bottom - topY + 1;
    const ratio = inkWidth / inkHeight;
    const density = count / (inkWidth * inkHeight);
    if (density > 0.65 || inkWidth > width * 0.55) continue;
    if (color === 1 && inkHeight >= minSize && ratio >= 0.55 && ratio <= 4.5 && density >= 0.035) {
      const bounds = { left, right, top: top + topY, bottom: top + bottom };
      const blueNearStamp = hasBlueStrokesNearStamp(image, bounds, minSize);
      signature ||= blueNearStamp;
      const score = count * (blueNearStamp ? 3 : 1);
      if (score > stampScore) {
        stampScore = score;
        stampBounds = bounds;
      }
    }
    const blue = color === 3;
    if (color !== 1 && inkHeight >= (blue ? Math.max(5, minSize * 0.4) : minSize) &&
        ratio >= 1.2 && inkWidth >= minSize * (blue ? 2 : 3) &&
        density >= 0.025 && density <= 0.35) signature = true;
  }
  return { signature, redStamp: Boolean(stampBounds), stampBounds };
}
