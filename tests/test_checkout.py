"""Owner-created orders in demo mode. Browser workflow with MySQL covers API checkout."""
from playwright.sync_api import expect
from browser_case import BrowserCase


class CheckoutTests(BrowserCase):
    def setUp(self):
        super().setUp()
        self.page.goto(self.base + "/pharmacy/")
        self.page.evaluate("""() => {
            const owner = {name:'Test Owner', email:'owner@example.org'};
            const customer = {name:'Test Customer', email:'customer@example.org'};
            localStorage.setItem('smartPharmacyOwnerAccounts_v1', JSON.stringify([owner]));
            localStorage.setItem('smartPharmacyOwnerSession_v1', JSON.stringify(owner));
            localStorage.setItem('smart-pharmacy.demo.profile.v1', JSON.stringify(customer));
        }""")
        self.page.reload()
        self.page.locator("#createDemoOrderButton").click()
        self.form = self.page.locator("#createDemoOrderForm")
        self.form.locator("#demoOrderCustomerEmail").fill("customer@example.org")
        self.item = self.form.locator(".create-order-item").first
        self.item.locator("[name=product]").fill("Test product")
        self.item.locator("[name=unitPrice]").fill("24000")
        self.item.locator("[name=vatRate]").fill("5")
        self.submit = self.form.locator("[type=submit]")
        self.publish = self.page.locator("#confirmDemoOrderButton")

    def orders(self):
        return self.page.evaluate("""() => Object.keys(localStorage)
            .filter(k => k.startsWith('sp_demo_order_confirmation:'))
            .map(k => JSON.parse(localStorage.getItem(k)))""")

    def test_customer_confirmation_and_invoice_across_tabs(self):
        customer = self.context.new_page()
        customer.on("pageerror", lambda error: self.errors.append(str(error)))
        customer.goto(self.base + "/#profile")
        expect(customer.locator("[data-profile-name]")).to_have_text("Test Customer")
        self.submit.click()
        expect(self.publish).to_be_visible()
        expect(self.publish).to_be_disabled()
        self.assertEqual(self.orders()[0]["state"], "awaiting_customer")
        customer.locator("[data-confirm-order]").click()
        expect(self.publish).to_be_enabled()
        self.assertEqual(self.orders()[0]["state"], "customer_confirmed")
        self.publish.click()
        expect(customer.locator("[data-invoice]")).to_be_visible()
        self.assertEqual([o["state"] for o in self.orders()], ["issued"])
        for reload in (False, True):
            if reload:
                customer.reload()
                customer.locator("[data-customer-orders]").click()
            customer.locator("[data-invoice]").click()
            invoice = customer.locator("[data-customer-invoice]")
            expect(invoice).to_contain_text("25.200")
            expect(invoice).to_contain_text("Test product")

    def test_unknown_customer(self):
        self.form.locator("#demoOrderCustomerEmail").fill("unknown@example.org")
        self.submit.click()
        expect(self.page.locator("#demoOrderResult")).to_contain_text("Chưa thấy khách hàng")
        self.assertEqual(self.orders(), [])

    def test_delivery_requires_address(self):
        self.form.locator("#demoOrderFulfillment").select_option("delivery")
        self.submit.click()
        self.assertEqual(self.orders(), [])
        self.form.locator("#demoOrderAddress").fill("12 Test Street")
        self.submit.click()
        expect(self.publish).to_be_visible()
        self.assertEqual(self.orders()[0]["address"], "12 Test Street")

    def test_invalid_quantity_and_price(self):
        for name, value in [("quantity", "0"), ("unitPrice", "-1"), ("vatRate", "101")]:
            field = self.item.locator(f"[name={name}]")
            previous = field.input_value()
            field.fill(value)
            self.submit.click()
            self.assertEqual(self.orders(), [])
            field.fill(previous)

    def test_multiple_items_and_tax(self):
        self.form.locator("#addDemoOrderItem").click()
        second = self.form.locator(".create-order-item").last
        second.locator("[name=product]").fill("Second product")
        second.locator("[name=quantity]").fill("2")
        second.locator("[name=unitPrice]").fill("5000")
        self.submit.click()
        expect(self.publish).to_be_visible()
        order, = self.orders()
        self.assertEqual(len(order["items"]), 2)
        self.assertEqual(order["total"], 35200)

    def test_mobile_cancel(self):
        self.page.set_viewport_size({"width": 390, "height": 800})
        self.page.keyboard.press("Escape")
        expect(self.form).to_be_hidden()
        self.assertEqual(self.orders(), [])

    def test_storage_failure(self):
        self.page.evaluate("""() => {
            const save = Storage.prototype.setItem;
            Storage.prototype.setItem = function(k,v) {
                if (k.startsWith('sp_demo_order_confirmation:')) throw Error('Storage full');
                return save.call(this,k,v);
            };
        }""")
        self.submit.click()
        expect(self.page.locator("#demoOrderResult")).to_contain_text("Storage full")
        expect(self.submit).to_be_enabled()
        self.assertEqual(self.orders(), [])
