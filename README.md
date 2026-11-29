# Smart Pharmacy

Smart Pharmacy kết nối khách hàng với nhà thuốc. Khách có thể tìm nhà thuốc quanh vị trí hiện tại hoặc một địa chỉ, xem bản đồ, chỉ đường và nhắn tin. Hệ thống có giao diện riêng cho khách hàng, chủ nhà thuốc và quản trị viên.

## Mở bản demo

| Trang | Đường dẫn | Tài khoản demo |
| --- | --- | --- |
| Khách hàng | [Trang tìm nhà thuốc](https://tiencong1103.github.io/a/) | Có thể tìm nhà thuốc mà không đăng nhập |
| Chủ nhà thuốc | [Khu vực chủ nhà thuốc](https://tiencong1103.github.io/a/pharmacy/) | `test@gmail.com` / `test1234` |
| Quản trị viên | [Trang Admin](https://tiencong1103.github.io/a/admin/) | `admin@smartpharmacy.vn` / `admin123` |
| Dữ liệu mẫu | [Trang demo tin nhắn, đơn hàng và hóa đơn](https://tiencong1103.github.io/a/messaging-demo/) | Mở trực tiếp |

Nếu GitHub Pages đang dùng nhánh khác, vào **Settings → Pages**, chọn **Deploy from a branch**, chọn nhánh **`pharmacy-messaging-demo`** và thư mục **`/docs`**, rồi bấm **Save**. Sau khi triển khai xong, bấm **Visit site**.

Để chạy bản tĩnh trên máy, chuyển sang nhánh `pharmacy-messaging-demo`, rồi chạy lệnh sau trong thư mục gốc của repo. Cần Node.js để chạy `npx`.

```bash
npx --yes http-server docs -p 8000
```

Mở [trang khách hàng](http://localhost:8000/), [trang nhà thuốc](http://localhost:8000/pharmacy/), [trang Admin](http://localhost:8000/admin/) hoặc [trang dữ liệu mẫu](http://localhost:8000/messaging-demo/).

## Các luồng có thể thử

- **Tìm nhà thuốc và đọc ảnh đơn.** Ở trang khách hàng, chọn **Tìm gần nhất** hoặc **Đơn thuốc và nhà thuốc gần đây**. Vị trí và bán kính quyết định kết quả. Bạn có thể tải ảnh để đọc danh sách thuốc và kiểm tra mã đơn điện tử. Nếu OCR không nhận ra mã, web hiện **Không tìm thấy mã đơn thuốc điện tử trong ảnh**.
- **Tin nhắn.** Khách chọn **Nhắn tin** tại một nhà thuốc hoặc mở **Tin nhắn** ở góc dưới. Chủ nhà thuốc mở **Hộp thư nhà thuốc** trong thanh quản lý. Trên bản GitHub Pages, chat khách hàng dùng phản hồi mô phỏng và hộp thư nhà thuốc dùng hội thoại mẫu. Trang dữ liệu mẫu cho phép thử gửi và trả lời giữa hai vai trong cùng một tab.
- **Tạo đơn và xem hóa đơn.** Mở hai tab trên cùng trình duyệt. Đăng nhập tài khoản thử ở trang khách hàng và trang chủ nhà thuốc. Nhà thuốc nhập email tài khoản khách demo, sản phẩm, số lượng, đơn giá, thuế GTGT và hình thức nhận hàng. Bấm **Kiểm tra đơn hàng** để gửi bản kiểm tra. Khách bấm **Xác nhận đơn này** trong thông báo hoặc mở **Đơn & hóa đơn**. Sau đó nhà thuốc bấm **Xác nhận và phát hành hóa đơn**. Khách xem hóa đơn trong **Đơn & hóa đơn**, nhà thuốc xem trong **Lịch sử đơn hàng**.
- **Hồ sơ khách và phản hồi.** Khách có thể dùng **Hồ sơ khách hàng** để nhập dữ liệu mẫu. Để thử chia sẻ tiền sử bệnh và dị ứng, nhập email tài khoản chủ nhà thuốc và đánh dấu đồng ý, rồi chọn hội thoại **Khách hàng #MẪU01** và bấm **⋯** ở hộp thư nhà thuốc. Cả hai vai có mục **Gửi phản hồi**. Admin xem phản hồi trong **Phản hồi demo** trên cùng trình duyệt. Chỉ dùng dữ liệu mẫu cho luồng này.
- **Thông báo đơn mới.** Trên trang dữ liệu mẫu, ở khung **Đơn hàng của nhà thuốc**, bấm **Tạo đơn mới demo**. Mở đơn trong thông báo để xem chi tiết và hóa đơn. Trang này dùng dữ liệu giả và đặt lại khi tải lại.
- **Quản trị.** Trang Admin demo có quản lý tài khoản và duyệt hồ sơ nhà thuốc. Để thử dữ liệu hồ sơ vừa gửi, dùng chung trình duyệt cho trang nhà thuốc và trang Admin.

## Chạy với backend

Cần **Node.js 22** (từ 22.16), **npm 10** (từ 10.9.2) và **Docker Compose** để chạy MySQL 8.4. Từ thư mục gốc của repo, chạy từng lệnh sau. Chỉ chạy `npm run init:local` khi chưa có `backend/.env`.

```bash
cd backend
npm ci
npm run init:local
docker compose up -d --wait mysql
npm run migrate
npm start
```

Mở [ứng dụng](http://localhost:3000/) và [kiểm tra API](http://localhost:3000/api/health). Tài khoản demo ở bảng trên dành cho bản web tĩnh. Backend dùng tài khoản MySQL riêng. Xem [hướng dẫn Auth](backend/auth/README.md) để cấu hình quản trị và xác thực.

- **Chat lưu trên máy chủ.** Khách đăng nhập và chọn một nhà thuốc đã được duyệt, có tài khoản chủ được liên kết. Nhà thuốc nhận và trả lời trong **Hộp thư nhà thuốc**. Tin nhắn được lưu vào MySQL.
- **Đối chiếu Đơn thuốc Quốc gia.** Nhà thuốc đã được duyệt nhập mã đơn, tải ảnh hoặc nhập danh sách thuốc, rồi bấm **So sánh đơn thuốc**. Web hiển thị thuốc khớp tên và hàm lượng, khác hàm lượng, thiếu thông tin hoặc chỉ có ở một bên. Tra cứu thật cần `NATIONAL_PRESCRIPTION_APP_NAME` và `NATIONAL_PRESCRIPTION_APP_KEY` do đơn vị vận hành cấp. Cấu hình hai giá trị trên máy chủ, theo [tài liệu 808, mục VIII từ trang 20](https://donthuocquocgia.vn/quyet-dinh-808.pdf). Xem tên biến trong [backend/.env.example](backend/.env.example).
- **Kiểm thử.** Trong `backend`, chạy `npm test` cho bộ kiểm thử Node.js. Bộ tích hợp MySQL dùng `npm run test:integration` sau khi chạy migration.

## Các nhánh của dự án

| Nhánh | Dùng khi |
| --- | --- |
| [`prescription-document-ocr`](https://github.com/tiencong1103/a/tree/prescription-document-ocr) | Thử đọc ảnh, kiểm tra mã đơn và đối chiếu trong khu vực nhà thuốc |
| [`pharmacy-messaging`](https://github.com/tiencong1103/a/tree/pharmacy-messaging) | Chạy chat hai chiều với backend và hộp thư nhà thuốc |
| [`pharmacy-messaging-demo`](https://github.com/tiencong1103/a/tree/pharmacy-messaging-demo) | Thử giao diện mới nhất, dữ liệu mẫu, tạo đơn và xem hóa đơn |
