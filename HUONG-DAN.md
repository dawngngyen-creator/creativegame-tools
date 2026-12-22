# Creative Tools

Một extension cho team creative. Bấm icon trên thanh Chrome để mở khung bên cạnh, rồi chọn:

- **Research thị trường**: tìm và phân tích creative đối thủ trên SocialPeta (cần tài khoản SocialPeta đang đăng nhập).
- **Chỉ số creative**: đọc impression, CTR trên MGIS và so theo tuần (cần tài khoản MGIS đang đăng nhập).

## Cài lần đầu

1. Giải nén zip vào một chỗ cố định, ví dụ `D:\Tools\creative-tools`. Đừng xoá hay chuyển thư mục này sau khi cài.
2. Mở `chrome://extensions`, bật **Developer mode**. Giữ chế độ này luôn bật, tắt đi thì Chrome tắt extension.
3. Bấm **Load unpacked**, chọn thư mục `extension` bên trong.
4. Nếu đang cài **Creative Research** hoặc **MGIS Creative Report** bản cũ thì gỡ đi, vì các bản này chạy chồng lên nhau.

**Muốn giữ dữ liệu của Creative Research cũ** (creative đã chọn, key AI, cài đặt): đừng gỡ và đừng Load unpacked thư mục mới. Chép mọi thứ trong thư mục `extension` mới đè vào đúng thư mục Creative Research đang cài, rồi bấm nút tải lại ở `chrome://extensions`. Dữ liệu gắn với vị trí thư mục, nên đổi thư mục là bắt đầu lại từ đầu.

## Cập nhật

Khi có bản mới, màn hình chính hiện ô **Có bản mới**. Bấm **Cập nhật**, rồi **Tải và cài**. Lần đầu Chrome hỏi thư mục: chọn thư mục `extension` đã cài và cho phép chỉnh sửa. Extension kiểm tra từng file, ghi đè rồi tự khởi động lại, dữ liệu được giữ nguyên.

Sau khi cập nhật, tải lại các tab SocialPeta và MGIS đang mở.

## Chỉ số creative

1. Bấm **Chỉ số creative**. Trang MGIS mở ra cùng bảng nhỏ ở góc phải, khung Creative Tools tự đóng. Bấm mũi tên trên bảng để quay lại.
2. Chọn game. Ở **Phạm vi**, chọn cả game, hoặc **Creative của tôi** rồi chọn thư mục hay nhập theme.
3. Bấm **Lấy số** và chờ 10–35 giây, đừng bấm vào trang trong lúc chạy.

CTR được so với mức giữa của các file cùng loại. Creative mới chạy ít vẫn có nhận định: **Tiềm năng** là đã cao rõ, **Tạm cao** / **Tạm thấp** là đang nghiêng về đó nhưng còn có thể đổi, **Vừa lên** là dưới 30 impression. Trang MGIS không có install, chi phí hay ROAS, nên CTR cao chưa chắc là file có lãi. Nên chạy cùng một ngày mỗi tuần để có số so sánh.

## Dành cho người ra bản mới

1. Sửa code trong `extension/`. Thêm tính năng: thêm một mục vào `FEATURES` trong `extension/home.js`.
2. Chạy `node build.mjs 2.1.0 "Có gì mới"`.
3. Đưa cả thư mục lên nhánh `main` của repo ghi trong `extension/config.js`. Máy khác thấy bản mới sau vài phút.

Ai ghi được vào repo thì thay được code chạy trên máy mọi người, nên chỉ cấp quyền cho người tin cậy.
