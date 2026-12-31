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

## Chuẩn bị, làm một lần

Ở đầu màn hình chính: bấm **Đăng nhập** để đăng nhập Google (để tự lưu file tuần vào Drive của bạn), rồi bấm **Nhập key** để dán key của cổng AI iKame. Xong cả hai thì hai tính năng mới mở. Khi bạn bấm xuất, extension mở trang Drive của bạn, chỉ tìm hoặc tạo thư mục **Data Research** rồi tải file vào đó. Nó không đọc email hay nội dung file khác, không gửi gì của Drive đi đâu.

## Pet: 4 câu cho tuần này

Pet nằm ở góc màn hình chính. Có 20 bạn, mỗi máy mở lần đầu được random một bạn, muốn bạn khác thì bấm vào pet rồi chọn **Đổi bạn khác**. Bấm vào pet mới hỏi: bạn là ai (Đăng, Hạnh hay Tú), tuần này ưu tiên game nào, thứ tự các game cần làm, bạn pic chính game nào. Bấm chọn rồi **Chốt tuần này**. Riêng thứ 2, nếu chưa trả lời thì pet có chấm đỏ và icon Creative Tools có dấu **?**. Muốn đổi thì bấm lại vào pet, chọn **Sửa**. Sang tuần mới, bấm vào pet là hỏi lại từ đầu.

Pet che mất chỗ nào thì kéo nó đi chỗ khác trên màn hình chính, lần sau mở lại vẫn ở đó.

Chốt xong, Research đưa đối thủ của game đứng trước lên trước (cả chỗ chọn app, bảng tuần và file xuất), còn Creative Order xếp game theo thứ tự này. Tuần nào không dùng pet thì giữ thứ tự mặc định. Nút của tab chỉ chuyển xanh khi đủ các game đã chốt. Game mới mà chưa khai mã file và tên app trên MGIS thì không tính ở bước Báo cáo creative, nhưng Creative Order vẫn lập được từ bảng Research.

## Thêm game mới và đối thủ

Được phân game mới thì bấm vào pet, chọn **Thêm, sửa game và đối thủ** (trong Research cũng có nút này):

1. Bấm **+ Game mới**, nhập tên game và các đối thủ, mỗi dòng một app, gõ tên như trên store.
2. Có mã trong tên file (ví dụ ISB) và tên app trên MGIS thì nhập luôn để lấy được số. Chưa có thì bỏ trống, khai sau cũng được.
3. Bấm **Thêm game**. Game có ngay ở pet, Research và bảng chỉ số (nếu đã khai mã).

Bấm vào một game có sẵn để thêm, bớt đối thủ hoặc xoá game đó. Đối thủ gõ chưa đúng hẳn tên thì khi chọn game, Research đưa ra vài app gần giống để bấm chọn, rồi nhớ luôn tên đúng. App tìm lẻ ở ô **Thêm đối thủ khác** cũng lưu được vào một game bằng một lần bấm.

Danh sách này lưu riêng trên máy của từng người.

## Mỗi tuần ra một file 3 tab

1. **Research Creative**: mở **Research thị trường**, bấm game cần làm, các đối thủ của game đó được tự chọn. Có sẵn Sand Bus, Bus Sand 2 và Tidy Sort, game khác thì tự thêm. Lần đầu extension phải tìm từng app trên SocialPeta nên cần đang đăng nhập, từ lần sau có ngay. Bấm lại vào game để bỏ, hoặc gõ tên để thêm app khác (tối đa 15 app mỗi lượt). Làm nhiều game thì bật hết rồi chạy một lần, vì bảng mới thay bảng cũ. Xong bấm **Làm bảng Research tuần**. Đầu bảng có **Tuần này nên làm gì?**: vài hướng đánh, mẫu để xem và số làm căn cứ. **Có tín hiệu** là mẫu còn chạy và impression mỗi ngày không thua mức giữa của đối thủ đó. Mẫu chỉ đẹp mà số yếu được ghi là tham khảo visual. Mẫu đã lên bảng ở tuần trước được tự bỏ qua. Ngay dưới là **Đối thủ mở đầu video kiểu gì?**: đếm các kiểu 3 giây đầu, kiểu nào nhiều video có tín hiệu thì nên thử trước. Bấm vào mẫu để xem. Bảng làm trước bản 2.6.0 chưa có phần này, làm bảng mới là có.

   Trong file xuất ra, tab này là một trang để quản lý đọc lướt: 4 ô đầu trang ghi tuần này làm bao nhiêu creative, game nào, hướng chính và dự kiến tuần sau. Bên dưới là việc của từng pack, vì sao chọn hướng đó, dự định tuần sau kèm điều kiện để làm, việc cần duyệt, và mỗi đối thủ một dòng. Số lượng lấy từ Creative Order, nên hãy lập Creative Order rồi mới xuất. Số lượng tuần sau là ước theo tuần này cho tới khi bạn lập Creative Order của tuần sau. Bảng số liệu đầy đủ của từng mẫu nằm ở tab **Chi tiết đối thủ** cuối file.
2. **Creative Order**: bấm nút **Báo cáo creative**, chọn game, **Lấy số**. Sau đó bấm nút **Creative Order**, chọn game rồi lập. Lặp lại cho từng game, cuối cùng copy một lần nếu cần. AI dùng luôn bảng Research ở bước 1, nên hãy làm Research trước.
3. **Báo cáo creative**: tự có khi **Lấy số** khoảng 7 ngày, gồm ảnh REF, chỉ số, nhận xét và hướng tiếp theo. Mỗi theme một dòng, Playable và Video nằm cạnh nhau, theme nào cũng có ảnh. Thứ tự từ trên xuống: số tốt, đang cao, ngang mức giữa, CTR thấp, mới chạy.

Tên bạn chọn trong bảng của pet được ghi vào tên file, ví dụ `Plan Creative Tuần 4 Tháng 12 - Hạnh`. Xuất lại trong tuần thì extension **ghi đè đúng file của tuần đó**: link và quyền chia sẻ giữ nguyên, kể cả khi bạn đã đổi tên file. Những gì bạn gõ thẳng vào file (tình trạng, ghi chú) sẽ bị bản mới thay, nên hãy sửa trong extension. Cần bản trước thì trên Drive bấm chuột phải vào file, chọn **Thông tin về tệp > Quản lý phiên bản**; Drive giữ bản cũ của file Excel khoảng 30 ngày.
4. Về màn hình chính, xem đủ 3 dấu tích rồi bấm **Xuất file tuần (3 tab)**. Extension mở Drive, tự tạo thư mục **Data Research** trong Drive của chính bạn (lần sau dùng lại) rồi tự lưu file vào đó, không phải kéo thả. Đợi báo **Đã lưu** rồi hãy đóng tab Drive. Phần này bấm nút trên trang Drive thay bạn, nên khi Google đổi giao diện có thể không chạy; lúc đó file được tải về máy.

Xong mỗi bước có nút **Làm tiếp** dẫn thẳng sang việc kế tiếp: Research, rồi lấy số các game còn thiếu, rồi Creative Order, cuối cùng là xuất file tuần. Muốn về màn hình chính thì bấm mũi tên quay lại.

Danh sách model AI chỉ hiện tối đa 5 model đã gọi thử và trả lời được với key của bạn, model nên dùng được chọn sẵn. Model đang chọn về sau bị lỗi thì extension tự đổi sang model khác. Muốn tìm lại thì mở phần AI, bấm **Lưu và kiểm tra**.

Làm sai thì bấm **Xoá** ngay dưới nút **Xuất** của tab đó rồi làm lại. **Xoá hết dữ liệu tuần này** xoá cả ba tab và kế hoạch chốt với pet, phải bấm hai lần. Bấm nhầm thì chọn **Hoàn tác** ở dòng thông báo. Key AI, đăng nhập, danh sách game và dữ liệu các tuần trước vẫn giữ. Riêng bảng Research đang hiện sẽ bị xoá dù làm từ tuần nào. Cập nhật bản mới không tự xoá dữ liệu.

**Tuần cũ tự lưu lên Drive:** khi tuần này đủ cả ba phần, hoặc khi mở Creative Tools ở tuần mới mà tuần trước chưa có trên Drive, extension tự mở trang Drive, lưu file vào thư mục **Data Research** rồi tự đóng và đưa bạn về tab đang xem. Tab đó chỉ hiện trong lúc lưu, đừng đóng giữa chừng. Đang đứng ở SocialPeta hoặc MGIS thì extension chờ bạn xong việc. Chưa lưu được thì dữ liệu vẫn còn trên máy và extension tự thử lại sau 6 tiếng; muốn có ngay thì bấm **Xuất file tuần**.

**Không trùng giữa các tuần:** extension nhớ mẫu đã lên bảng của 30 tuần gần nhất và tự bỏ qua ở tuần sau. Mỗi file xuất ra còn có một tab ẩn chứa phần nhớ này, nên mỗi lần xuất là trên Drive có một bản lưu. Riêng mẫu cũ vẫn chạy rất mạnh (còn chạy và mỗi ngày gấp đôi mức giữa của đối thủ đó) thì mỗi đối thủ giữ lại một mẫu, ghi rõ **mẫu tuần trước, vẫn chạy mạnh**, và AI phải tìm cách khai thác khác các lần trước. Khi lập Creative Order, AI đọc kế hoạch 8 tuần gần nhất của game đó, ghi **Khác tuần trước** ở từng pack; pack nào trùng thì extension bắt AI làm lại một lần, vẫn trùng thì báo tên pack để bạn đổi. Khi đổi máy hoặc cài lại, tải file tuần mới nhất từ Drive về (**Tệp > Tải xuống > Microsoft Excel**), rồi bấm **Khôi phục từ file tuần** ở màn hình chính. File lấy lại mẫu đã dùng, hướng đánh và Creative Order; không có key AI. Lịch sử số MGIS để so với tuần trước không nằm trong file.

Không cần đợi đủ cả ba: bước nào có dữ liệu thì có nút **Xuất** riêng. Ví dụ đầu tuần chỉ cần **Lấy số** rồi bấm **Xuất Báo cáo creative** ngay trong bảng Chỉ số.

## Chỉ số creative

1. Bấm nút **Báo cáo creative** (xanh lá là đã xong, vàng là việc nên làm tiếp). Trang MGIS mở ra cùng bảng nhỏ ở góc phải, khung Creative Tools tự đóng. Bấm mũi tên trên bảng để quay lại.
2. Ở **Phạm vi**, chọn cả một game, hoặc **Creative của tôi** rồi chọn thư mục hay nhập theme. Với creative của tôi thì không cần chọn game: extension đọc mã trong tên file (ISB là Sand Bus, ITS là Tidy Sort) rồi chỉ quét game đó. Chỉ nhập theme, không có mã, thì tìm ở mọi game trong **Sửa game**. Mỗi game một nút để xem riêng. Theme của game chưa có trong **Sửa game** nằm ở nhóm **Game khác**, có số nhưng không có mức so sánh.
3. Bấm **Lấy số**. Nhiều theme thì chạy lâu hơn. Đừng bấm vào trang MGIS trong lúc chạy, nhưng cứ chuyển sang tab khác làm việc: nó vẫn chạy và lưu dần. Lỡ đóng tab hay bấm **Dừng** thì mở lại, bấm **Lấy số tiếp** để làm tiếp chỗ dở (giữ trong 12 giờ).

CTR được so với mức giữa của các file cùng loại. Creative mới chạy ít vẫn có nhận định: **Tiềm năng** là đã cao rõ, **Tạm cao** / **Tạm thấp** là đang nghiêng về đó nhưng còn có thể đổi, **Vừa lên** là dưới 30 impression. Trang MGIS không có install, chi phí hay ROAS, nên CTR cao chưa chắc là file có lãi. Nên chạy cùng một ngày mỗi tuần để có số so sánh.

### Sau khi lấy số

- **Copy bảng**: mỗi creative một dòng kèm ảnh REF, tối đa 40 ảnh. Nơi dán không nhận ảnh thì dùng file tuần.
- **Gợi ý hướng tiếp theo**: AI đề xuất hướng làm tiếp từ creative có tín hiệu, và việc nên research thêm.
- Nút **Creative Order**: chọn game (game mới chưa có số thì AI dựa vào đối thủ của game đó trong bảng Research), nhập số video, số PLA và mục tiêu (nếu có), chọn model, bấm **Lập Creative Order**. Mỗi game một dòng, copy ra đúng 11 cột của tab Creative Order, mỗi pack có danh sách creative cụ thể, hook và căn cứ. **Người làm** và **Deadline** điền trước khi lập, lần sau tự nhớ người làm của từng game; lập xong vẫn sửa được hai ô này và tình trạng ngay trên thẻ. Game của tuần chưa lập vẫn có một dòng trống trong file.

Hai phần AI dùng key của cổng AI iKame, bấm **Nhập key** ở màn hình chính rồi dán một lần là nhớ. Số liệu, ảnh creative và creative đối thủ đã lưu được gửi tới cổng này.

## Dành cho người ra bản mới

1. Sửa code trong `extension/`. Ba nút của màn hình chính nằm ở `checklist()` trong `extension/week-file.js` và `OPEN` trong `extension/home.js`.
2. Chạy `node build.mjs 2.1.0 "Có gì mới"`.
3. Đưa cả thư mục lên nhánh `main` của repo ghi trong `extension/config.js`. Máy khác thấy bản mới sau vài phút.

Ai ghi được vào repo thì thay được code chạy trên máy mọi người, nên chỉ cấp quyền cho người tin cậy.
