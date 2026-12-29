# SPEC — Đưa THU CHI lên Ganjing Mini App

Ngày: 29/12/2026. Trạng thái: sẵn sàng giao AI agent thực hiện.
Tài liệu nền: https://www.ganjingworld.com/mini-app/docs (đọc 29/12/2026).
Nền hiện tại: Next.js trên Vercel, Postgres, đăng nhập PIN theo nhà, beta code khi tạo nhà, app miễn phí, không trang quản trị xem ví.

## 1. Mục tiêu

Người dùng Ganjing mở THU CHI ngay trong Ganjing, tạo nhà bằng mã mời beta hoặc đăng nhập nhà đã có bằng PIN, dùng các chức năng lõi: tổng quan dự báo, nhập thu chi, chuyển tiền giữa các ví, khoản định kỳ, sổ giao dịch. Dữ liệu vẫn nằm trên backend hiện tại, dùng chung một tài khoản nhà với bản web.

Không viết lại backend. Không tách dữ liệu thành hai hệ thống.

## 2. Ràng buộc từ tài liệu Ganjing

- Mini App là app HTML5 tĩnh đóng gói ZIP, chạy trong khung sandbox riêng của Ganjing. Không nhúng iframe trang Vercel.
- Gói ZIP tối đa 10 MB, tối đa 100 file, tối đa 50 MB sau giải nén, sâu tối đa 4 thư mục. File bắt buộc ở thư mục gốc: `index.html`, `manifest.json`. `app.png` tùy chọn, nếu có phải là PNG thật 512×512, tối đa 1 MB.
- Chỉ `index.html` nhận SDK `window.GJW` do nền tảng chèn trước script của app. Không tự cài, không thay thế SDK. App một trang, chuyển màn hình bằng JavaScript.
- Mọi liên kết và yêu cầu qua HTTPS. Không popup, không tải xuống thông thường, không rời khỏi app. Gọi API/CDN ngoài được phép nếu CORS cho phép.
- Danh mục: `Tools`. Dạng phiên: open-ended (dùng lặp lại, không có điểm kết thúc), khai `minutes_per_day`, báo tiến trình định kỳ bằng `GJW.setProgress()`, không bao giờ báo finished.
- Độ tuổi: khai đúng độ tuổi nhỏ nhất phù hợp, đề xuất 18+ vì dữ liệu tài chính gia đình và nội dung người dùng tự nhập; nếu manifest cho phép thấp hơn vẫn phải bảo vệ được trước người xét duyệt.
- Xét duyệt thủ công: người xét duyệt chơi thử app, kiểm nội dung, độ tuổi, dạng phiên và tiến trình đã lưu. Mỗi lần tải lên là một revision mới; bản đang Live chạy tiếp tới khi bản mới được duyệt.
- SDK lưu tiến trình tối đa 10.000 byte dữ liệu mỗi người chơi; kho dùng chung tối đa 100 KB mỗi phần. Đây không phải nơi lưu dữ liệu tài chính.
- Tải xuống chỉ qua `GJW.download()`, tối đa 10 MB, 10 lần/phút, nhận csv/json/pdf/xlsx.
- Tài liệu không có thanh toán, quảng cáo hay chia sẻ doanh thu. Không thiết kế tính năng thu tiền trong bản Ganjing.

## 3. Kiến trúc

```text
Ganjing Mini App (ZIP tĩnh: index.html + JS/CSS + manifest.json + app.png)
        │  HTTPS + CORS
        ▼
API Thu Chi hiện tại trên Vercel ── Postgres
```

- Dựng bản vỏ tĩnh riêng trong repo, thư mục `ganjing/` hoặc target build riêng, xuất ra ZIP đúng giới hạn. Ưu tiên tái dùng component/logic hiện tại nếu tách được sạch; nếu không, viết vỏ mỏng gọi cùng API, không sao chép logic tính tiền sang client.
- Mọi tính toán tiền, dự báo, phân quyền vẫn ở backend. Client chỉ hiển thị và gửi yêu cầu.
- Địa chỉ gốc của Mini App sau khi tải lên là một origin riêng. Backend phải cấu hình CORS chỉ cho origin đó và origin web chính, không mở `*` cho endpoint có xác thực.
- Phiên đăng nhập: cookie xuyên origin trong khung sandbox có thể bị chặn, tài liệu không nói rõ. Thiết kế mặc định dùng token phiên do backend cấp, lưu trong bộ nhớ của app và localStorage của origin Mini App, gửi qua header. Token có hạn, thu hồi được, không chứa PIN. Nếu cookie dùng được vẫn không phụ thuộc vào nó.

## 4. Xác thực và riêng tư

- Giữ nguyên PIN theo nhà và mã beta khi tạo nhà. Định danh kênh Ganjing từ `GJW.loadProgress()` (mã kênh, tên, ảnh đại diện) chỉ dùng hiển thị cá nhân hóa, **không bao giờ** dùng làm căn cứ cấp quyền vào dữ liệu tài chính, vì tài liệu cảnh báo dữ liệu app ghi không được nền tảng bảo chứng.
- Không gửi dữ liệu tài chính vào `setProgress`, `setStore`, `updateStore`. Tiến trình chỉ chứa số liệu vô hại, ví dụ phần trăm hoàn thành bước khởi tạo và nhãn ngắn.
- Câu riêng tư giữ đúng chuẩn đã chốt: không có trang quản trị để xem ví của bạn; không nói tuyệt đối không ai xem được dữ liệu. Trang bảo mật của app phải truy cập được trong Mini App hoặc qua trường homepage/support HTTPS trong manifest, và nêu rõ dữ liệu lưu ở đâu, giữ bao lâu, xóa thế nào.
- Xuất dữ liệu dùng `GJW.download()` với JSON/CSV. Xóa nhà tự phục vụ như bản web.
- Không ghi mã beta, PIN hay token vào log phía client.

## 5. Phạm vi chức năng bản đầu

Bắt buộc:

1. Màn hình mở đầu: giới thiệu ngắn, nút Tạo nhà bằng mã mời, nút Đăng nhập nhà đã có.
2. Tạo nhà, đăng nhập, đăng xuất, ghi nhớ phiên trên thiết bị theo lựa chọn người dùng.
3. Tổng quan: an toàn để chi, dự báo 7/30/90 ngày, tổng tiền các ví, giao dịch gần đây.
4. Nhập thu, chi, chuyển tiền giữa các ví, gồm chuyển khác tiền tệ EUR/VND.
5. Sổ giao dịch: xem, sửa, lưu trữ; nhãn chuyển tiền trung tính, rõ ví nguồn → ví đích.
6. Khoản định kỳ: xem, thêm, sửa.
7. Ví và thành viên: xem danh sách, thêm ví, mời thành viên bằng link/mã như bản web nếu khung Ganjing cho phép sao chép; nếu không, hiện mã để nhập tay.
8. Xuất JSON và xóa nhà.

Để đợt sau, không chặn bản đầu:

- Nhập bill đi chợ bằng ảnh/PDF: tài liệu không nói rõ tải file lên trong khung sandbox. Chỉ bật khi kiểm chứng thật trên Ganjing là chọn file và đọc file hoạt động. Nhập tay món hàng và CSV dán nội dung có thể làm trước nếu đơn giản.
- Món đã mua tổng hợp, nhập CSV ngân hàng, thông báo đẩy, chia sẻ.

## 6. Trải nghiệm trong khung Ganjing

- Simple is beautiful, một màn hình một việc chính, chữ đủ lớn, nút chạm tối thiểu 44px, dùng tốt một tay trên điện thoại.
- Không liên kết ra ngoài app, không popup. Mọi đường dẫn hỗ trợ hiển thị dạng chữ để người dùng tự mở ngoài nếu cần.
- Trạng thái tải, lỗi mạng, hết phiên phải có thông báo tiếng Việt rõ ràng và nút thử lại; không mất dữ liệu đang nhập khi lỗi.
- Báo tiến trình `GJW.setProgress()` sau các mốc khởi tạo: tạo/đăng nhập nhà, tạo ví đầu tiên, nhập giao dịch đầu tiên, xem tổng quan. Phần trăm tăng dần, không báo finished, nhãn overall ngắn gọn không chứa số tiền.
- Nếu SDK vắng mặt hoặc lỗi, app vẫn dùng được phần lõi và ghi nhận lỗi lặng, trừ khi nền tảng tự đóng app theo tài liệu.

## 7. Manifest và gói nộp

- `id`: 5–30 ký tự `a-z0-9-`, không đổi sau này. Đề xuất `thu-chi-gia-dinh` nếu còn trống; kiểm tra trước khi chốt vì id thành địa chỉ app.
- `name`: THU CHI — Sổ thu chi gia đình. `description`: dự báo dòng tiền gia đình 7/30/90 ngày, an toàn để chi, cả nhà cùng một sổ.
- Category `Tools`, session open-ended, `minutes_per_day` đề xuất 5, age 18+, ngôn ngữ vi, hướng dọc, tags liên quan tài chính gia đình.
- `app.png` 512×512 dùng nhận diện THU CHI hiện tại, chữ đọc được ở kích thước nhỏ.
- Script đóng gói tự kiểm tra: ZIP ≤10 MB, ≤100 file, đúng file gốc, không file ẩn, không symlink, không `_sdk.js` tự tạo.

## 8. Nhà demo cho xét duyệt

Người xét duyệt phải chơi thử được mà không cần xin mã qua Messenger:

- Chuẩn bị một nhà demo dữ liệu giả, số liệu đẹp và đầy đủ tính năng lõi, tách hoàn toàn khỏi dữ liệu thật.
- Cách cấp quyền vào nhà demo phải chốt với chủ dự án trước khi nộp: nút "Xem bản demo" trong app là phương án ưu tiên, vào thẳng nhà demo chỉ đọc hoặc ghi được nhưng dữ liệu tự đặt lại định kỳ. Không công khai mã beta thật trong app hay mô tả.
- Nhà demo không chứa số tiền thật của gia đình chủ dự án.

## 9. Kiểm thử và nghiệm thu

Agent xong phải tự kiểm chứng và báo từng mục:

1. Gói ZIP đạt mọi giới hạn mục 2 và 7, mở `index.html` độc lập không lỗi console nghiêm trọng.
2. Luồng thật với backend production bằng nhà test dữ liệu giả: tạo nhà bằng mã mời, đăng nhập lại, tạo ví, nhập thu/chi, chuyển tiền cùng và khác tiền tệ, khoản định kỳ, tổng quan đúng số, sửa giao dịch chuyển tiền không lệch tổng, xuất JSON, xóa nhà test.
3. Cùng một nhà đăng nhập được cả bản web và bản Mini App, dữ liệu khớp hai phía.
4. CORS chỉ mở cho origin Mini App và web chính; gọi API từ origin lạ bị chặn; token hết hạn/thu hồi thì app yêu cầu đăng nhập lại.
5. Không dữ liệu tài chính nào đi vào SDK progress/store; kiểm tra payload thực tế.
6. SDK vắng mặt/lỗi: app không treo trắng. Người dùng chưa có kênh Ganjing vẫn xem được màn hình mở đầu và bản demo.
7. Giao diện điện thoại thật hoặc khung hẹp tương đương: không tràn ngang, nút chạm được, bàn phím số hiện khi nhập tiền.
8. `npm run lint` sạch; typecheck/build chạy và báo kết quả.

M là người nghiệm thu cuối như các đợt trước, test trên production bằng nhà test dữ liệu giả rồi tự xóa.

## 10. Việc cần chủ dự án quyết trước khi nộp

1. ĐÃ CHỐT 29/12/2026: kênh Mặt Còn Lại Của Đồng Tiền đứng tên chủ app. Kênh tải lên là chủ sở hữu app, id chỉ cập nhật được từ kênh đó; mọi lần nộp/cập nhật dùng đúng kênh này, không dùng kênh Tâm sự.
2. Cách vào nhà demo cho người xét duyệt ở mục 8.
3. Độ tuổi khai 18+ hay thấp hơn.
4. Có hỏi Ganjing trước về app tài chính dữ liệu cá nhân và tải file bill hay nộp thẳng để nhận phản hồi xét duyệt.

## 11. Thứ tự làm gợi ý

1. Tách/ổn định API và xác thực token cho client ngoài, CORS theo origin.
2. Vỏ tĩnh một trang: mở đầu, tạo nhà, đăng nhập, tổng quan.
3. Nhập thu chi, chuyển tiền, sổ giao dịch, định kỳ, ví/thành viên.
4. SDK tiến trình, xuất dữ liệu qua `GJW.download()`, nhà demo.
5. Manifest, biểu tượng, script đóng gói và tự kiểm tra giới hạn.
6. Nghiệm thu với M, rồi nộp xét duyệt bằng kênh Mặt Còn Lại Của Đồng Tiền.
