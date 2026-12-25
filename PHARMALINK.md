# PharmaLink trên Windows

Dùng Node.js 22.16+ và ngrok đã đăng nhập tài khoản sở hữu dev domain của dự án. Chỉ dùng dữ liệu giả khi trình diễn. Không cần Docker, Render hay Aiven Runtime. MySQL và Valkey trên Aiven phải đang chạy. Kiểm tra thời hạn tín dụng trước buổi báo cáo.

1. Giải nén cả thư mục vào một vị trí mới. Giữ nguyên D:\Project\ca.pem hoặc đặt ca.pem của MySQL cạnh start-pharmalink.cmd.
2. Đổi mật khẩu MySQL từng bị lộ. Trong Aiven, mở Overview của pharmalink và pharmalink-redis. Nhấn Copy tại Service URI của từng dịch vụ khi được hỏi. URI cần chứa mật khẩu thật. Không gửi các URI cho người khác.
3. Nếu chưa có Admin, nhấp đúp create-admin.cmd một lần. Chương trình cài thư viện, hỏi URI MySQL rồi URI Valkey (dán bằng Ctrl+Shift+V và Enter, ký tự bị ẩn), sau đó hỏi email mới và mật khẩu Admin ít nhất 12 ký tự. Lệnh này tạo một tài khoản trên defaultdb. Không dùng mật khẩu demo.
4. Nhấp đúp start-pharmalink.cmd. Chờ dòng PharmaLink OK, giữ cửa sổ mở. Dừng bằng Ctrl+C. Đừng chạy hai bản cùng lúc. Chương trình chỉ mở ngrok sau khi kiểm tra API nội bộ. Ở lần đăng nhập quản trị đầu tiên, để trống mã xác thực và làm theo hướng dẫn thiết lập MFA.
5. Mở các liên kết sau trên trình duyệt. Dùng ?pharmalink=0 để quay lại demo trong tab hiện tại.

- https://tiencong1103.github.io/smart-pharmacy-system/?pharmalink=1
- https://tiencong1103.github.io/smart-pharmacy-system/admin/?pharmalink=1
- https://tiencong1103.github.io/smart-pharmacy-system/pharmacy/?pharmalink=1

## Bảo quản cấu hình

Các URI và khóa được mã hóa bằng DPAPI trong %LOCALAPPDATA%\PharmaLink của người dùng Windows hiện tại. Không xóa thư mục này sau khi bật MFA. Nếu thay URI, mở CMD tại thư mục giải nén và chạy start-pharmalink.cmd --reset để nhập lại hai URI mà vẫn giữ khóa. Xóa lịch sử clipboard sau khi dán.

Các liên kết có tham số bật API trong tab hiện tại. Khi máy tính ngủ hoặc ngrok dừng, chức năng cần API sẽ mất kết nối. Không cấp lại tên miền ngrok cho người khác khi trang còn dùng tên miền đó. Nếu MySQL, Valkey hoặc ngrok thông báo hết hạn mức, kiểm tra dịch vụ trước khi chạy lại. Bản này không cấu hình gửi email.
