# Smart Pharmacy

Smart Pharmacy kết nối khách hàng với nhà thuốc. Khách có thể tìm nhà thuốc quanh vị trí hiện tại hoặc một địa chỉ, xem bản đồ, chỉ đường và nhắn tin. Hệ thống có giao diện riêng cho khách hàng, chủ nhà thuốc và quản trị viên.

## Chia sẻ web dùng MySQL qua Cloudflare Quick Tunnel

Dùng dữ liệu kiểm thử và mật khẩu riêng vì bất kỳ ai có link đều có thể mở web. Máy chạy web cần Node.js 22.16+, npm 10, Docker Desktop đang chạy và cloudflared. Dừng bản web đang dùng cổng 3000 trước khi chạy.

Trên Windows, cài bằng `winget install --id Cloudflare.cloudflared`, mở lại PowerShell ở thư mục gốc repo và chạy `.\start-tunnel.cmd`. Lệnh này dùng MySQL của Docker Compose trong backend, tạo .env nếu thiếu và chạy migration. Nếu dùng MySQL riêng đã cấu hình và đã migrate, chỉ chạy `npm run tunnel` trong backend.

Các bước tương đương trên Linux/macOS sau khi cài cloudflared và Docker Compose:

```bash
cd backend
npm ci
test -f .env || npm run init:local
docker compose up -d --wait mysql
npm run migrate
npm run tunnel
```

Gửi link HTTPS in sau dòng **Link công khai**. Trang khách hàng ở `/`, nhà thuốc ở `/pharmacy/`, admin ở `/admin/`. Mở `/api/health` trên cùng link để kiểm tra trạng thái `ready`. Web và API dùng chung địa chỉ, chỉ cổng HTTP được chuyển tiếp. Không công khai cổng MySQL hay gửi file .env. GitHub Pages vẫn chạy riêng.

Giữ máy và terminal hoạt động. Ctrl+C dừng web và tunnel, MySQL vẫn chạy. Link thay đổi sau mỗi lần mở. Nếu không kết nối được, kiểm tra HTTPS đến api.trycloudflare.com và kết nối ra ngoài cổng 7844 (TCP hoặc UDP).

## Mở bản demo

| Trang | Đường dẫn | Tài khoản demo |
| --- | --- | --- |
| Khách hàng | [Trang tìm nhà thuốc](https://tiencong1103.github.io/smart-pharmacy-system/) | Có thể tìm nhà thuốc mà không đăng nhập |
| Chủ nhà thuốc | [Khu vực chủ nhà thuốc](https://tiencong1103.github.io/smart-pharmacy-system/pharmacy/) | `test@gmail.com` / `test1234` |
| Quản trị viên | [Trang Admin](https://tiencong1103.github.io/smart-pharmacy-system/admin/) | `admin@smartpharmacy.vn` / `admin123` |
| Dữ liệu mẫu | [Trang demo tin nhắn, đơn hàng và hóa đơn](https://tiencong1103.github.io/smart-pharmacy-system/messaging-demo/) | Mở trực tiếp |

Nếu GitHub Pages đang dùng nhánh khác, vào **Settings → Pages**, chọn **Deploy from a branch**, chọn nhánh **`main`** và thư mục **`/docs`**, rồi bấm **Save**. Sau khi triển khai xong, bấm **Visit site**.

Để chạy bản tĩnh trên máy, chuyển sang nhánh `main`, rồi chạy lệnh sau trong thư mục gốc của repo. Cần Node.js để chạy `npx`.

```bash
npx --yes http-server docs -p 8000
```

Mở [trang khách hàng](http://localhost:8000/), [trang nhà thuốc](http://localhost:8000/pharmacy/), [trang Admin](http://localhost:8000/admin/) hoặc [trang dữ liệu mẫu](http://localhost:8000/messaging-demo/).

## Các luồng có thể thử

- **Tìm nhà thuốc.** Nhập địa chỉ hoặc dùng vị trí hiện tại, chọn bán kính và tìm nhà thuốc. Giao diện ưu tiên danh mục có sẵn và kết quả đã lưu; dịch vụ trực tiếp được dùng khi cần. Chọn nhà thuốc để xem thông tin, chỉ đường hoặc nhắn tin.
- **Hộp thư nhà thuốc.** Khách tạo hồ sơ demo có email trong **Hồ sơ**, rồi nhắn tới một nhà thuốc từ kết quả tìm kiếm. Chủ nhà thuốc đăng nhập ở `/pharmacy/`, liên kết đúng nhà thuốc có sẵn trên bản đồ trong phần thông tin, rồi mở **Hộp thư nhà thuốc**. Hai tab trên cùng trình duyệt đọc chung hội thoại và có thể gửi, trả lời bằng chữ hoặc ảnh. Trong khung chat, **Enter** gửi tin và **Shift + Enter** xuống dòng. Đây là dữ liệu cục bộ, chưa gửi qua máy chủ hoặc sang thiết bị khác.
- **Tạo đơn và xem hóa đơn.** Mở trang khách và trang nhà thuốc trong hai tab trên cùng trình duyệt. Khách lưu hồ sơ demo có email. Nhà thuốc chọn **Tạo đơn hàng**, nhập email đó, thêm sản phẩm, số lượng, đơn giá, thuế GTGT và hình thức nhận hàng. **Giao tận nơi** yêu cầu địa chỉ. Bấm **Kiểm tra đơn hàng** để gửi cho khách; nhà thuốc chưa thể phát hành hóa đơn lúc này. Khách xác nhận trong thông báo hoặc **Hồ sơ → Đơn & hóa đơn**, sau đó nhà thuốc mới bấm **Xác nhận và phát hành hóa đơn**. Nhà thuốc mở lại hóa đơn tại **Lịch sử bán hàng**, khách xem tại **Đơn & hóa đơn**.
- **Tiền sử bệnh và dị ứng.** Trong **Hồ sơ → Chỉnh sửa hồ sơ**, khách nhập số điện thoại, địa chỉ, tiền sử bệnh và dị ứng. Các nhà thuốc có thể xem tiền sử bệnh và dị ứng mà khách đã lưu: chọn cuộc trò chuyện của khách, bấm **⋯** bên cạnh khung chat. Khách không cần nhập email nhà thuốc hay đánh dấu chia sẻ. Chỉ dùng dữ liệu mẫu trong chế độ demo lưu trên trình duyệt.
- **Phản ánh của khách hàng.** Bấm **Gửi phản ánh** trên thanh điều hướng hoặc trong **Hồ sơ**, nhập nội dung rồi gửi. Admin demo trên cùng trình duyệt đọc được phản ánh kèm email hồ sơ khách (nếu có).
- **Phản hồi của nhà thuốc.** Mở **Gửi phản hồi** trong thanh quản lý, nhập nội dung và gửi. Phản hồi được lưu trên trình duyệt; Admin demo trên cùng trình duyệt có thể đọc trong **Phản hồi demo**.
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

- **Tài khoản và hồ sơ.** Trên trang khách, mở **Hồ sơ → Đăng nhập / Đăng ký**. Bản chạy qua Node lưu hồ sơ vào MySQL. Các tài khoản và dữ liệu demo cũ trên trình duyệt không tự chuyển sang máy chủ. Dùng tài khoản thử nghiệm và dữ liệu giả khi phát triển.
- **Nhà thuốc.** Đăng ký tại `/pharmacy/`, gửi hồ sơ và chờ quản trị viên duyệt tại `/admin/`. Dùng các phiên trình duyệt riêng cho từng vai trò. Sau khi được duyệt, bấm **Tải lại** để quản lý kho, nhận tin nhắn và lập đơn.
- **Bản đồ.** Tìm theo vị trí, tọa độ, tên thành phố, tên nhà thuốc hoặc địa chỉ. Kết quả kết hợp nhà thuốc đã duyệt với danh mục OpenStreetMap có ghi ngày cập nhật. Thư viện Leaflet được phục vụ cùng ứng dụng. Nền bản đồ trực tuyến cần `tile.openstreetmap.org`, tra địa chỉ ngoài danh mục cần `nominatim.openstreetmap.org`, chỉ đường cần `router.project-osrm.org`. Trình duyệt cần gửi nguồn trang khi tải ô bản đồ.
- **Tin nhắn.** Khách có thể gửi văn bản và ảnh tối đa 2 MB cho nhà thuốc đã liên kết và được duyệt. Sau khi khách gửi tin, chủ nhà thuốc đó có thể xem tiền sử bệnh và dị ứng của khách trong hội thoại.
- **Đặt hàng.** Khách có thể tự đặt hàng từ kho ở **Hồ sơ → Đơn & hóa đơn**. Nhà thuốc cũng có thể lập đơn theo email khách. Khách xác nhận trước khi chủ nhà thuốc phát hành hóa đơn. Hóa đơn được lưu dưới dạng đơn đã phát hành với giá và thuế tại thời điểm lập. Đây là bản ghi nội bộ, không thay thế hóa đơn thuế.
- **Phản ánh.** Khách và chủ nhà thuốc gửi phản hồi cho quản trị viên. Quản trị viên xem, đánh dấu đã xử lý hoặc mở lại trên trang quản trị.
- **Kiểm thử trình duyệt.** Trên cơ sở dữ liệu thử nghiệm đã chạy migration, khởi động ứng dụng rồi chạy `python3 tests/browser_workflow.py` từ `backend` với Playwright và Chromium. Bộ này tạo tài khoản, nhà thuốc, đơn và phản hồi thử nghiệm. Khi dùng tên miền xem trước, thêm chính xác nguồn HTTPS của trang vào `CORS_ORIGINS` cùng các nguồn cục bộ trước khi khởi động.
- **Đối chiếu Đơn thuốc Quốc gia.** Nhà thuốc đã được duyệt nhập mã đơn, tải ảnh hoặc nhập danh sách thuốc, rồi bấm **So sánh đơn thuốc**. Web hiển thị thuốc khớp tên và hàm lượng, khác hàm lượng, thiếu thông tin hoặc chỉ có ở một bên. Tra cứu thật cần `NATIONAL_PRESCRIPTION_APP_NAME` và `NATIONAL_PRESCRIPTION_APP_KEY` do đơn vị vận hành cấp. Cấu hình hai giá trị trên máy chủ, theo [tài liệu 808, mục VIII từ trang 20](https://donthuocquocgia.vn/quyet-dinh-808.pdf). Xem tên biến trong [backend/.env.example](backend/.env.example).
- **Kiểm thử.** Trong `backend`, chạy `npm test` cho bộ kiểm thử Node.js. Bộ tích hợp MySQL dùng `npm run test:integration` sau khi chạy migration.

## Các nhánh của dự án

| Nhánh | Dùng khi |
| --- | --- |
| [`prescription-document-ocr`](https://github.com/tiencong1103/a/tree/prescription-document-ocr) | Thử đọc ảnh, kiểm tra mã đơn và đối chiếu trong khu vực nhà thuốc |
| [`pharmacy-messaging`](https://github.com/tiencong1103/a/tree/pharmacy-messaging) | Chạy chat hai chiều với backend và hộp thư nhà thuốc |
| [`pharmacy-messaging-demo`](https://github.com/tiencong1103/a/tree/pharmacy-messaging-demo) | Thử giao diện mới nhất, dữ liệu mẫu, tạo đơn và xem hóa đơn |
