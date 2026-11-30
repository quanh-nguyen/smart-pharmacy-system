const ApiError = require('../auth/src/utils/ApiError');

const CODE = /^[a-z0-9]{12}-[cnhy]$/i;
const LOOKUP_URL = 'https://www.donthuocquocgia.vn/api/v1/thong-tin-don-thuoc/';
const displayText = value => typeof value === 'string' ? value.trim() : '';

async function lookupNationalPrescription(value) {
  const code = displayText(value);
  if (!CODE.test(code)) throw new ApiError(400, 'Mã đơn thuốc điện tử không đúng định dạng.');

  const appName = process.env.NATIONAL_PRESCRIPTION_APP_NAME?.trim();
  const appKey = process.env.NATIONAL_PRESCRIPTION_APP_KEY?.trim();
  if (!appName || !appKey) return null;

  let result;
  try {
    result = await fetch(LOOKUP_URL + encodeURIComponent(code), {
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'app-name': appName,
        'app-key': appKey,
      },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new ApiError(502, 'Không kết nối được với Cổng Đơn thuốc Quốc gia.');
  }

  if (result.status === 404) throw new ApiError(404, 'Không tìm thấy mã đơn trên Cổng Đơn thuốc Quốc gia.');
  if (!result.ok) throw new ApiError(502, 'Cổng Đơn thuốc Quốc gia chưa trả kết quả.');

  const record = await result.json().catch(() => null);
  const returnedCode = displayText(record?.ma_don_thuoc);
  if (returnedCode.toLowerCase() !== code.toLowerCase()) {
    throw new ApiError(502, 'Cổng Đơn thuốc Quốc gia trả kết quả không hợp lệ.');
  }

  // Return only the fields needed to compare the prescription.
  const medicines = Array.isArray(record.thong_tin_don_thuoc) ? record.thong_tin_don_thuoc : [];
  return {
    code: returnedCode,
    prescriber: displayText(record.ten_bac_si),
    facility: displayText(record.ten_co_so_kham_chua_benh),
    prescribedAt: displayText(record.ngay_gio_ke_don),
    medicines: medicines.map(item => displayText(item?.ten_thuoc) || displayText(item?.biet_duoc)).filter(Boolean),
  };
}

module.exports = { lookupNationalPrescription };
