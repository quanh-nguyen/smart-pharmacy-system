const doctorLabel = /^(?:(?:họ\s+(?:và\s+)?tên\s+)?b[aá]c\s+s[iĩ](?:\s+(?:kê\s+đơn|điều\s+trị|khám\s+bệnh))?|b\.?\s*s(?:\.?\s*(?:ck\s*(?:ii|i|2|1)|nt))?)(?=\s|[.:]|$)[.:\s]*/iu;
const directions = /\s*\([^)]*(?:k[yý]|ghi\s+r[oõ]|đ[oó]ng\s+d[aấ]u)[^)]*\)\s*/giu;
const nonName = /\b(?:benh nhan|nguoi benh|ke don|ho ten|ky ten|chu ky|ky va|ghi ro|dong dau|chan doan|loi dan|dien thoai|phong kham|benh vien|don thuoc|thang|chuyen khoa)\b/;
const fold = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');

function nameFromLine(value) {
  const name = String(value || '').replace(directions, '').replace(doctorLabel, '').trim();
  const words = name.split(/\s+/);
  return words.length >= 2 && words.length <= 7 && name.length <= 80 &&
    words.every(word => /^\p{L}[\p{L}\p{M}'’-]*$/u.test(word)) && !nonName.test(fold(name))
    ? words.join(' ') : '';
}

export function findDoctorName(readings) {
  const candidates = new Map();
  for (const reading of readings) {
    const lines = reading.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const seen = new Set();
    for (const [index, line] of lines.entries()) {
      if (!doctorLabel.test(line)) continue;
      const inline = line.replace(doctorLabel, '').replace(directions, '').trim();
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

// Look for connected ink shapes in the lower part of the page. These are
// visual cues for review, including when a stamp or signature is unreadable.
export function inspectPrescriptionMarks({ data, width, height }) {
  const top = Math.floor(height * 0.55);
  const mask = new Uint8Array(width * (height - top));
  for (let i = 0; i < mask.length; i++) {
    const pixel = (top * width + i) * 4;
    const r = data[pixel], g = data[pixel + 1], b = data[pixel + 2];
    if (r >= 85 && r > g + 32 && r > b + 22) mask[i] = 1;
    else if (Math.max(r, g, b) < 105 || (b > r + 22 && r < 125 && g < 155)) mask[i] = 2;
  }

  const minSize = Math.max(8, Math.round(Math.min(width, height) * 0.024));
  const queue = new Int32Array(mask.length);
  let signature = false, redStamp = false;
  for (let i = 0; i < mask.length && !(signature && redStamp); i++) {
    const color = mask[i];
    if (!color || (color === 1 ? redStamp : signature)) continue;
    let left = i % width, right = left, topY = Math.floor(i / width), bottom = topY;
    let count = 1;
    queue[0] = i;
    mask[i] = 0;
    for (let cursor = 0; cursor < count; cursor++) {
      const pixel = queue[cursor];
      const x = pixel % width, y = Math.floor(pixel / width);
      left = Math.min(left, x); right = Math.max(right, x);
      topY = Math.min(topY, y); bottom = Math.max(bottom, y);
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - top - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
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
    if (inkHeight < minSize || density > 0.65) continue;
    if (color === 1 && ratio >= 0.55 && ratio <= 1.8 && density >= 0.035) redStamp = true;
    if (color === 2 && ratio >= 1.2 && inkWidth >= minSize * 3 && inkWidth <= width * 0.55 &&
        density >= 0.025 && density <= 0.35) signature = true;
  }
  return { signature, redStamp };
}
