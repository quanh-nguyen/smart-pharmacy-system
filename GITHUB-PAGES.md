# Smart Pharmacy trên GitHub Pages

GitHub Pages xuất bản thư mục `docs` của nhánh `main`. Trang web tiếp tục chạy demo khi `docs/runtime-config.js` đặt `apiBaseUrl: null`. Dữ liệu demo trên trình duyệt không tự chuyển sang MySQL. Chỉ dùng dữ liệu giả cho bản trình diễn.

## Chuẩn bị dịch vụ

1. Tạo MySQL 8 trên Aiven hoặc dịch vụ tương thích. Dùng database riêng còn trống, ví dụ `defaultdb`. Tài khoản cần quyền tạo bảng, chỉ mục, view và trigger. Tải CA của dịch vụ. Chỉ chọn gói miễn phí nếu giao diện xác nhận miễn phí.
2. Trong Render, chọn New → Blueprint, kết nối repo này và chọn nhánh chứa `render.yaml`. Kiểm tra cả web service và Key Value đều có giá 0 trước khi tạo. Nếu thiếu gói miễn phí thì dừng. Render chạy migration khi khởi động. Dùng database thử nghiệm riêng vì migration có thể thay đổi cấu trúc.
3. Trong Render nhập `MYSQL_HOST` (hostname), `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` và `MYSQL_CA_CERT` (toàn bộ PEM của CA). Tạo `MFA_ENCRYPTION_KEY` riêng bằng lệnh dưới đây trên máy cá nhân. Lưu khóa an toàn để giữ khả năng đăng nhập MFA khi triển khai lại. Không gửi khóa trong chat, đưa vào Git hoặc đặt trong docs.

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

4. Kiểm tra `/api/health` trên URL HTTPS của Render trả về `ready`. Để tạo quản trị viên, chạy `npm run create-admin` từ thư mục backend trong terminal tương tác với cấu hình riêng trỏ đúng database cloud, TLS bật và CA đã nhập. Giữ nguyên cấu hình Docker hiện tại. Không dùng thông tin đăng nhập demo.
5. Tại thư mục gốc repo, thay URL ví dụ bằng URL Render thật rồi chạy với Node 22.16 trở lên.

   ```sh
   node scripts/connect-pages.mjs https://your-service.onrender.com
   git diff -- docs/runtime-config.js
   ```

   Script chỉ ghi URL công khai khi health và CORS cho đăng nhập đạt yêu cầu. Đưa thay đổi vào main để Pages xuất bản. Kiểm tra trang khách, /admin/ và /pharmacy/ trong cửa sổ riêng tư. Kiểm tra đăng nhập MFA và dữ liệu từ một trình duyệt khác. Nếu muốn trở lại demo, hoàn tác commit đổi runtime-config.js.

## Giới hạn

Render miễn phí có thể ngủ. Truy cập /api/health để đánh thức trước khi demo. File tải lên trên ổ đĩa tạm có thể mất khi khởi động lại. Email xác minh cần cấu hình gửi mail và worker riêng. Không công khai backup.sql. Bản sao dữ liệu cũ cần được xử lý riêng, kiểm tra quyền, tên database, DEFINER và phiên đăng nhập trước khi nhập. Mọi dự án cùng miền tiencong1103.github.io chia sẻ origin, chỉ lưu mã đáng tin cậy trên miền này.
