const assert = require('node:assert/strict');
const test = require('node:test');
const { lookupNationalPrescription } = require('../src/national-prescriptions');

test('looks up a prescription using the Decision 808 endpoint and exposes only comparison fields', async t => {
  const nameKey = 'NATIONAL_PRESCRIPTION_APP_NAME';
  const secretKey = 'NATIONAL_PRESCRIPTION_APP_KEY';
  const previousName = process.env[nameKey];
  const previousKey = process.env[secretKey];
  t.after(() => {
    if (previousName === undefined) delete process.env[nameKey];
    else process.env[nameKey] = previousName;
    if (previousKey === undefined) delete process.env[secretKey];
    else process.env[secretKey] = previousKey;
  });

  delete process.env[nameKey];
  delete process.env[secretKey];
  assert.equal(await lookupNationalPrescription('12345abc1234-c'), null);
  await assert.rejects(lookupNationalPrescription('../invalid'), { statusCode: 400 });

  process.env[nameKey] = 'test-app';
  process.env[secretKey] = 'test-key';
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://www.donthuocquocgia.vn/api/v1/thong-tin-don-thuoc/12345abc1234-c');
    assert.equal(options.headers['app-name'], 'test-app');
    assert.equal(options.headers['app-key'], 'test-key');
    assert.equal(options.redirect, 'error');
    return Response.json({
      ma_don_thuoc: '12345abc1234-c',
      ho_ten_benh_nhan: 'Test patient',
      ma_dinh_danh_y_te: 'test-only',
      ten_bac_si: 'Bác sĩ kiểm thử',
      ten_co_so_kham_chua_benh: 'Cơ sở kiểm thử',
      ngay_gio_ke_don: '2026-11-29 10:00',
      thong_tin_don_thuoc: [{ ten_thuoc: 'Thuốc kiểm thử', cach_dung: 'Dữ liệu kiểm thử' }],
    });
  });

  assert.deepEqual(await lookupNationalPrescription('12345abc1234-c'), {
    code: '12345abc1234-c',
    prescriber: 'Bác sĩ kiểm thử',
    facility: 'Cơ sở kiểm thử',
    prescribedAt: '2026-11-29 10:00',
    medicines: ['Thuốc kiểm thử'],
  });
  fetch.mock.mockImplementationOnce(async () => new Response(null, { status: 404 }));
  await assert.rejects(lookupNationalPrescription('12345abc1234-c'), { statusCode: 404 });
  fetch.mock.mockImplementationOnce(async () => Response.json({ ma_don_thuoc: 'another' }));
  await assert.rejects(lookupNationalPrescription('12345abc1234-c'), { statusCode: 502 });
});

test('compares medicines without treating omitted strengths or duplicates as exact matches', async () => {
  const { comparePrescriptions } = await import('../../docs/pharmacy/prescription-comparison.js');
  const rows = comparePrescriptions(
    'Paracetamol 500mg\nLoratadine 5 mg\nCetirizine\nOresol\nParacetamol 500mg',
    ['Paracetamol 500 mg', 'Loratadine 10mg', 'Cetirizine 10mg', 'Vitamin C 500mg'],
  );
  assert.deepEqual(rows.map(row => row.status), [
    'match', 'different-strength', 'unknown-strength', 'local-only', 'local-only', 'national-only',
  ]);
  assert.equal(rows[1].national, 'Loratadine 10mg');
  assert.equal(rows[5].national, 'Vitamin C 500mg');
});
