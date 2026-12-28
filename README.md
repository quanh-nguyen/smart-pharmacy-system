# PharmaLink

PharmaLink giúp khách hàng tìm nhà thuốc gần mình, xem đường đi, hỏi thuốc và xác nhận đơn hàng. Chủ nhà thuốc quản lý hồ sơ, trao đổi với khách và phát hành hóa đơn. Quản trị viên xét duyệt nhà thuốc, quản lý tài khoản và tiếp nhận phản hồi.

## Mở ứng dụng

| Vai trò | Trực tuyến · dùng chung dữ liệu qua API | Demo · lưu trong trình duyệt |
| --- | --- | --- |
| Khách hàng | [Tìm nhà thuốc](https://tiencong1103.github.io/smart-pharmacy-system/?pharmalink=1) | [Demo khách hàng](https://tiencong1103.github.io/smart-pharmacy-system/?pharmalink=0) |
| Chủ nhà thuốc | [Quản lý nhà thuốc](https://tiencong1103.github.io/smart-pharmacy-system/pharmacy/?pharmalink=1) | [Demo chủ nhà thuốc](https://tiencong1103.github.io/smart-pharmacy-system/pharmacy/?pharmalink=0) |
| Quản trị viên | [Trang quản trị](https://tiencong1103.github.io/smart-pharmacy-system/admin/?pharmalink=1) | [Demo quản trị](https://tiencong1103.github.io/smart-pharmacy-system/admin/?pharmalink=0) |

**Khi chia sẻ cho người khác**, gửi liên kết trực tuyến đúng vai trò. GitHub Pages phục vụ giao diện. API chạy trên máy chủ trình diễn và kết nối MySQL qua cấu hình riêng. Nếu máy chủ ngủ hoặc ngrok dừng, giao diện vẫn có thể mở nhưng đăng nhập và đồng bộ sẽ mất kết nối.

**Khi thử một mình**, mở các liên kết demo trong cùng trình duyệt và cùng hồ sơ người dùng. Dùng email mẫu trong hồ sơ khách. Tài khoản demo nhà thuốc là `test@gmail.com` / `test1234`. Trang quản trị demo điền sẵn thông tin đăng nhập. Dữ liệu demo chỉ lưu cục bộ. Chế độ được ghi nhớ theo tab, dùng `?pharmalink=0` để trở về demo và `?pharmalink=1` để kết nối API.

Chỉ sử dụng dữ liệu giả khi trình diễn, đặc biệt với thông tin sức khỏe, ảnh, địa chỉ và hóa đơn. Không dùng mật khẩu cá nhân cho tài khoản thử nghiệm.

## Kịch bản trình diễn

1. **Tạo hồ sơ nhà thuốc.** Chủ nhà thuốc đăng ký, mở **Thông tin hiệu thuốc**, nhập thông tin liên hệ, ghim vị trí, đính kèm ảnh mẫu và gửi hồ sơ. Ghim bản đồ quyết định vị trí tìm kiếm theo bán kính.
2. **Duyệt hồ sơ.** Quản trị viên mở **Tổng quan** hoặc **Quản lý nhà thuốc**, xem chi tiết và duyệt. Kiểm tra lại trạng thái ở trang chủ nhà thuốc.
3. **Tra cứu và nhắn tin.** Khách tìm quanh vị trí hiện tại hoặc khu vực đã nhập, chọn nhà thuốc rồi nhấn **Nhắn tin**. Chủ nhà thuốc trả lời trong **Hộp thư nhà thuốc**. Có thể gửi chữ hoặc ảnh.
4. **Lập đơn và phát hành hóa đơn.** Chủ nhà thuốc mở **Tạo đơn hàng**, nhập email khách, sản phẩm, số lượng, đơn giá, thuế và cách nhận hàng. Nhấn **Kiểm tra đơn hàng**. Khách vào **Hồ sơ → Đơn & hóa đơn** để xác nhận. Sau đó chủ nhà thuốc phát hành hóa đơn và xem lại trong **Lịch sử bán hàng**. Hóa đơn là bản ghi phục vụ trình diễn.
5. **Đặt hàng từ kho khi có API.** Quản trị viên thêm thuốc vào danh mục. Nhà thuốc đã duyệt cập nhật giá và số lượng trong **Lịch sử bán hàng → Kho thuốc**. Khách mở **Đơn & hóa đơn → Cửa hàng nhà thuốc**, chọn thuốc, kiểm tra giỏ hàng và đặt đơn. Nhà thuốc cập nhật trạng thái ở **Đơn khách đặt**.
6. **Gửi góp ý.** Khách dùng **Gửi phản ánh**, chủ nhà thuốc dùng **Gửi phản hồi**. Quản trị viên xem trong **Phản hồi** và có thể đánh dấu đã xử lý ở bản trực tuyến.

Bản trực tuyến cho phép một email đăng ký riêng cho vai trò khách hàng và chủ nhà thuốc. Khi thử nhiều vai trò cùng lúc, nên dùng các hồ sơ trình duyệt riêng. Nhật ký trên giao diện quản trị trực tuyến chỉ phản ánh các thao tác được ghi trong phiên của tab đó.

## Khởi động bản trình diễn trên Windows

Người truy cập bằng liên kết chỉ cần trình duyệt. Người vận hành máy chủ chọn cách chạy phù hợp với bản đang dùng.

- **Gói PharmaLink-Map đã cấu hình** — mở `Chia-se.cmd`, chờ `ONLINE OK` và giữ cửa sổ mở. Gói này dùng ngrok, MySQL và Valkey trên Aiven, không cần bật Docker.
- **Mã nguồn trên GitHub** — làm theo [hướng dẫn cấu hình Windows](PHARMALINK.md), rồi chạy `start-pharmalink.cmd` và chờ `PharmaLink OK`. Dùng `create-admin.cmd` khi cần tạo quản trị viên lần đầu.

Chỉ chạy một bản máy chủ tại một thời điểm. Nhấn `Ctrl+C` để dừng. Không chia sẻ URI dịch vụ, khóa, mật khẩu hay tệp `.env`. Nếu tự triển khai trên tên miền khác, kiểm tra nguồn GitHub Pages và địa chỉ API trong [runtime-config.js](docs/runtime-config.js) cùng cấu hình CORS của backend.

## Phát triển trên máy cá nhân

### Chỉ chạy giao diện

Từ thư mục gốc, chạy lệnh dưới đây rồi mở [localhost:8000](http://localhost:8000/).

```bash
npx --yes http-server docs -p 8000
```

### Chạy API và MySQL cục bộ

Cần Node.js 22.16 trở lên trong nhánh 22, npm 10.9.2 trở lên trong nhánh 10 và Docker Compose cho MySQL 8.4. Chạy từ thư mục gốc. Bỏ qua bước khởi tạo nếu đã có `backend/.env`.

```bash
cd backend
npm ci
npm run init:local
docker compose up -d --wait mysql
npm run migrate
npm start
```

Mở [ứng dụng](http://localhost:3000/) và [kiểm tra API](http://localhost:3000/api/health). Xem [hướng dẫn xác thực](backend/auth/README.md) để cấu hình tài khoản quản trị. Các tài khoản demo trong trình duyệt không tự chuyển vào MySQL.

### Kiểm thử

Trong thư mục `backend`, chạy `npm test` cho các bộ kiểm thử Node.js. Dùng cơ sở dữ liệu thử nghiệm đã chạy migration cho `npm run test:integration`. Khi máy chủ đang chạy, có thể dùng `python3 tests/browser_workflow.py` với Playwright và Chromium để kiểm tra luồng trình duyệt. Kịch bản này tạo dữ liệu thử nghiệm.

Để kiểm tra giao diện demo, chạy từ thư mục gốc trên Linux với Python 3.12 và npm. Các bài kiểm thử dùng Chromium, nạp Leaflet từ gói cục bộ và mô phỏng phản hồi dịch vụ bản đồ. Có thể đặt biến `LEAFLET_TARBALL` nếu lưu gói ở vị trí khác.

```bash
python3 -m pip install playwright
python3 -m playwright install chromium
npm pack leaflet@1.9.4 --pack-destination /tmp
python3 -m unittest discover -s tests -v
```

### Cấu trúc dự án

| Thư mục | Nội dung |
| --- | --- |
| [docs/](docs/) | Giao diện khách hàng và các thành phần dùng chung |
| [docs/pharmacy/](docs/pharmacy/) | Khu vực chủ nhà thuốc |
| [docs/admin/](docs/admin/) | Khu vực quản trị |
| [backend/](backend/) | API Node.js, xác thực, danh mục, nghiệp vụ và kiểm thử |

GitHub Pages dùng nhánh `main`, thư mục `/docs`. Bản đồ sử dụng Leaflet và dữ liệu OpenStreetMap. Tra cứu địa chỉ, tìm địa điểm và chỉ đường phụ thuộc vào kết nối đến Nominatim, Overpass và OSRM.

Smart Pharmacy kết nối khách hàng với nhà thuốc. Khách có thể tìm nhà thuốc quanh vị trí hiện tại hoặc một địa chỉ, xem bản đồ, chỉ đường và nhắn tin. Hệ thống có giao diện riêng cho khách hàng, chủ nhà thuốc và quản trị viên.

### Tùy chọn chia sẻ máy cục bộ qua Cloudflare Quick Tunnel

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
