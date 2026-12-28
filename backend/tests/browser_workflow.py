"""Real Chromium + real MySQL smoke test. Start npm start first; uses a local test DB only."""
import base64
import hashlib
import hmac
import json
import os
from pathlib import Path
import struct
import subprocess
import time
import unittest
import uuid
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = os.environ.get('BACKEND_TEST_ORIGIN', 'http://127.0.0.1:3000')

class BackendBrowserWorkflow(unittest.TestCase):
    def test_catalog_search_without_external_map_services(self):
        with sync_playwright() as p:
            executable = os.environ.get('CHROMIUM_PATH') or ('/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else p.chromium.executable_path)
            browser = p.chromium.launch(executable_path=executable, args=['--no-sandbox'])
            page = browser.new_page()
            tiles = []
            def restrict(route):
                if route.request.url.startswith(ORIGIN + '/'):
                    route.continue_()
                else:
                    if route.request.url.startswith('https://tile.openstreetmap.org/'):
                        tiles.append(route.request.headers.get('referer'))
                    route.fulfill(status=403, body='Forbidden')
            page.route('**/*', restrict)
            page.goto(ORIGIN)
            page.locator('#hero-location').fill('Hà Nội')
            page.locator('#hero-location').press('Enter')
            expect(page.locator('.pharmacy-card[data-pharmacy-id^="node/"]').first).to_be_visible(timeout=5000)
            expect(page.locator('[data-map-help]')).to_contain_text('danh sách')
            self.assertIn(ORIGIN + '/', tiles)
            page.locator('#search-location').fill('10.7769,106.7009')
            page.locator('#search-location').press('Enter')
            expect(page.locator('[data-search-status]').first).to_contain_text('10.7769')
            expect(page.locator('.pharmacy-card').first).to_be_visible()
            browser.close()

    def test_owner_admin_customer_order_and_persistent_session(self):
        # Generate a new test-only admin; capture secrets in memory, never in output or a committed fixture.
        seed = r"""
require('./src/bootstrap');
const crypto = require('node:crypto');
const db = require('./auth/src/db/mysql');
const User = require('./auth/src/models/User');
const totp = require('./auth/src/utils/totp');
const { hashPassword } = require('./auth/src/utils/password');
(async () => {
  const password = crypto.randomBytes(18).toString('hex'), secret = totp.newSecret();
  const email = 'browser-admin-' + crypto.randomBytes(6).toString('hex') + '@example.org';
  await User.create({ email, password: await hashPassword(password), role: 'ADMIN', mfaEnabled: true,
    mfaSecretEncrypted: totp.encrypt(secret) });
  process.stdout.write(JSON.stringify({email, password, secret}));
})().catch(() => { process.exitCode = 1; }).finally(() => db.disconnect());
"""
        fixture = json.loads(subprocess.check_output(['node', '-e', seed], cwd=ROOT, env={**os.environ, 'LOG_LEVEL': 'silent'}))
        suffix = uuid.uuid4().hex[:10]
        store_name = f'Browser Pharmacy {suffix}'
        medicine_name = f'Browser Medicine {suffix}'
        errors = []
        with sync_playwright() as p:
            executable = os.environ.get('CHROMIUM_PATH') or ('/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else p.chromium.executable_path)
            browser = p.chromium.launch(executable_path=executable, args=['--no-sandbox'])
            owner = browser.new_page(viewport={'width': 1280, 'height': 900})
            owner.on('pageerror', lambda error: errors.append(str(error)))
            browser_context_timeout = 8000
            owner.set_default_timeout(browser_context_timeout)
            # Exercise coordinate entry without relying on third-party map scripts.
            owner.route('https://unpkg.com/**', lambda route: route.abort())
            owner.goto(f'{ORIGIN}/pharmacy/')
            form = owner.locator('#ownerAuthForm')
            expect(form.locator('[name=name]')).to_be_hidden()
            owner.locator('#registerTab').click()
            form.locator('[name=name]').fill('Browser Owner')
            form.locator('[name=email]').fill(f'owner-{suffix}@example.org')
            form.locator('[name=password]').fill(fixture['password'])
            form.locator('#ownerConfirmPassword').fill(fixture['password'])
            form.locator('button').click()
            expect(owner.locator('#appShell')).to_be_visible()
            owner.locator('[data-view=profile]').click()
            expect(owner.locator('#profileStatus')).to_have_text('Chưa gửi duyệt')
            profile = owner.locator('#profileForm')
            for name, value in {'name': store_name, 'address': '12 Browser Test Street', 'lat': '21.028', 'lng': '105.834'}.items():
                profile.locator(f'[name={name}]').fill(value)
            profile.locator('[type=submit]').click()
            expect(owner.locator('#profileStatus')).to_contain_text('Đang chờ duyệt')

            admin = browser.new_page()
            admin.on('pageerror', lambda error: errors.append(str(error)))
            admin.goto(f'{ORIGIN}/admin/')
            form = admin.locator('#loginForm')
            form.locator('[name=email]').fill(fixture['email'])
            form.locator('[name=password]').fill(fixture['password'])
            counter = struct.pack('>Q', int(time.time() // 30))
            digest = hmac.new(bytes.fromhex(fixture['secret']), counter, hashlib.sha1).digest()
            offset = digest[-1] & 15
            code = str((struct.unpack('>I', digest[offset:offset + 4])[0] & 0x7fffffff) % 1000000).zfill(6)
            form.locator('[name=totp]').fill(code)
            form.locator('button').click()
            expect(admin.locator('#adminApp')).to_be_visible()
            store = admin.locator('#pendingPreview tr').filter(has_text=store_name)
            expect(store).to_be_visible()
            store.locator('[data-verification=approved]').click()
            expect(store).to_have_count(0)
            admin.locator('[data-view=pharmacies]').click()
            approved = admin.locator('#pharmacyRows tr').filter(has_text=store_name)
            expect(approved).to_contain_text('Đã duyệt')
            admin.locator('[data-view=medicines]').click()
            form = admin.locator('#medicineForm')
            form.locator('[name=name]').fill(medicine_name)
            form.locator('[name=unit]').fill('Hộp')
            form.locator('[type=submit]').click()
            expect(admin.locator('#status')).to_have_text('Đã lưu danh mục thuốc.')

            owner.locator('#reload').click()
            expect(owner.locator('#profileStatus')).to_contain_text('Đã duyệt')
            owner.locator('[data-view=history]').click()
            form = owner.locator('#inventoryForm')
            expect(form.locator('option').filter(has_text=medicine_name)).to_have_count(1)
            form.locator('select').select_option(label=medicine_name)
            form.locator('[name=price]').fill('15000')
            form.locator('[name=quantity]').fill('10')
            form.locator('button').click()
            expect(owner.locator('#inventory')).to_contain_text(medicine_name)

            customer = browser.new_page(viewport={'width': 1360, 'height': 900})
            customer.on('pageerror', lambda error: errors.append(str(error)))
            customer.set_default_timeout(browser_context_timeout)
            customer.goto(ORIGIN + '/#profile')
            email = f'customer-{suffix}@example.org'
            customer.locator('[data-signin]').click()
            form = customer.locator('[data-profile-form]')
            form.locator('[name=mode]').select_option('register')
            form.locator('[name=name]').fill('Browser Customer')
            form.locator('[name=email]').fill(email)
            form.locator('[name=password]').fill(fixture['password'])
            form.locator('[name=history]').fill('Test history')
            form.locator('[name=allergies]').fill('Test allergy')
            form.locator('[type=submit]').click()
            expect(customer.locator('[data-profile-name]')).to_have_text('Browser Customer')
            customer.locator('[data-customer-orders]').click()
            customer.locator('#apiStoreSearch input').fill(store_name)
            customer.locator('#apiStoreSearch button').click()
            customer.locator('#apiStoreResults article').filter(has_text=store_name).locator('button').click()
            customer.locator('[data-add-product]').click()
            customer.locator('#apiCartToggle').click()
            customer.locator('[data-qty="1"]').click()
            form = customer.locator('[data-checkout-pharmacy]')
            form.locator('[name=shippingAddress]').fill('20 Customer Test Street')
            form.locator('[name=phone]').fill('0901234567')
            form.locator('[type=submit]').click()
            expect(customer.locator('#customerHistoryCount')).to_have_text('1 đơn')
            expect(customer.locator('#customerOrderHistory')).to_contain_text('30.000')
            customer.locator('[data-track-order]').click()
            expect(customer.locator('#customerOrderHistory')).to_contain_text(medicine_name)
            customer.locator('[data-close-orders]').click()
            customer.reload()
            expect(customer.locator('[data-profile-name]')).to_have_text('Browser Customer')
            expect(customer.locator('[data-health-summary]')).to_contain_text('Test allergy')
            customer.locator('[data-customer-orders]').click()
            expect(customer.locator('#customerHistoryCount')).to_have_text('1 đơn')
            customer.locator('[data-close-orders]').click()
            # API mode must never save passwords in the demo account store.
            self.assertIsNone(customer.evaluate('localStorage.getItem("smartPharmacyAccounts")'))
            owner.locator('[data-view=profile]').click()
            owner.locator('#reload').click()
            owner.locator('[data-view=history]').click()
            order = owner.locator('#orders article').filter(has_text='Browser Customer')
            expect(order).to_have_count(1)
            order.locator('[data-detail]').click()
            expect(order).to_contain_text(medicine_name)
            order.locator('[data-status=confirmed]').click()
            expect(owner.locator('#orders')).to_contain_text('Xác nhận')
            # A separate browser context reads the customer's messages and approved profile.
            customer.evaluate("""() => document.dispatchEvent(new CustomEvent('smartpharmacy:location-found',
                {detail: {latitude:21.028, longitude:105.834}}))""")
            card = customer.locator('.pharmacy-card').filter(has_text=store_name)
            expect(card).to_have_count(1)
            card.get_by_text('Nhắn tin', exact=True).click()
            png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
            customer.locator('[data-image-input]').set_input_files({'name':'smoke.png', 'mimeType':'image/png', 'buffer':png})
            customer.locator('#message-input').fill('Hello pharmacy')
            customer.locator('#message-input').press('Enter')
            expect(customer.locator('[data-messages]')).to_contain_text('Hello pharmacy')
            owner.locator('[data-view=messages]').click()
            owner.locator('[data-refresh]').click()
            owner.locator('[data-thread]').filter(has_text='Hello pharmacy').click()
            expect(owner.locator('[data-messages]')).to_contain_text('Hello pharmacy')
            owner.wait_for_function("document.querySelector('[data-messages] img')?.naturalWidth === 1")
            owner.locator('[data-contact]').click()
            expect(owner.locator('#ownerCustomerHealthDialog')).to_contain_text('Test allergy')
            owner.keyboard.press('Escape')
            owner.locator('[data-compose] textarea').fill('Hello customer')
            owner.locator('[data-compose] button').click()
            expect(owner.locator('[data-messages]')).to_contain_text('Hello customer')
            customer.locator('[data-refresh-conversations]').click()
            expect(customer.locator('[data-messages]')).to_contain_text('Hello customer')

            owner.locator('#createDemoOrderButton').click()
            owner.locator('#demoOrderCustomerEmail').fill(email)
            owner.locator('[name=product]').fill(medicine_name)
            owner.locator('#demoOrderItems [name=unitPrice]').fill('24000')
            owner.locator('#demoOrderItems [name=vatRate]').fill('5')
            owner.locator('#createDemoOrderForm [type=submit]').click()
            expect(owner.locator('#confirmDemoOrderButton')).to_be_disabled()
            expect(owner.locator('#reviewDemoOrder')).to_be_visible()
            customer.goto(ORIGIN + '/#profile')
            customer.reload()
            expect(customer.locator('[data-confirm-order]')).to_be_visible(timeout=12000)
            customer.locator('[data-confirm-order]').click()
            expect(customer.locator('[data-customer-order-list]')).to_contain_text('Đã xác nhận')
            expect(owner.locator('#confirmDemoOrderButton')).to_be_enabled(timeout=12000)
            owner.locator('#confirmDemoOrderButton').click()
            owner.locator('[data-view=history]').click()
            expect(owner.locator('[data-invoice-index]')).to_be_visible()
            owner.locator('[data-invoice-index]').click()
            expect(owner.locator('#demoSavedInvoiceContent')).to_contain_text(medicine_name)
            customer.reload()
            customer.locator('[data-customer-orders]').click()
            customer.locator('[data-invoice]').click()
            expect(customer.locator('[data-customer-invoice]')).to_contain_text('25.200')
            customer.locator('[data-close-orders]').click()

            customer.locator('#profileFeedbackButton').click()
            customer.locator('#customerFeedbackBody').fill('Feedback ' + suffix)
            customer.locator('#customerFeedbackDialog [type=submit]').click()
            expect(customer.locator('#customerFeedbackDialog [role=status]')).to_contain_text('Đã gửi')
            admin.locator('[data-view=feedback]').click()
            feedback = admin.locator('#demoFeedbackList article').filter(has_text=suffix)
            feedback.locator('button').click()
            expect(feedback.locator('[data-resolved=true]')).to_contain_text('Đã xử lý')
            customer.locator('[data-close-feedback]').click()
            customer.locator('[data-signout]').click()
            expect(customer.locator('[data-profile-name]')).to_have_text('Chưa đăng nhập')
            customer.locator('[data-signin]').click()
            form = customer.locator('[data-profile-form]')
            form.locator('[name=email]').fill(email)
            form.locator('[name=password]').fill(fixture['password'])
            form.locator('[type=submit]').click()
            expect(customer.locator('[data-health-summary]')).to_contain_text('Test history')
            self.assertEqual(errors, [])
            browser.close()

if __name__ == '__main__':
    unittest.main(verbosity=2)
