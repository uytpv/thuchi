# THU CHI

Ứng dụng quản lý thu chi và dự báo dòng tiền, chạy trên web (Next.js + PostgreSQL).
Mỗi nhà là một không gian dữ liệu riêng; người thân vào chung bằng **link mời một lần** (kèm mã QR),
hoặc bằng **tên đăng nhập + PIN** — mã nhà chỉ cần khi có nhiều nhà trùng tên/PIN.

- Tiền lưu bằng số nguyên (cent / đồng), không dùng số thực.
- Ngày lưu dạng `YYYY-MM-DD` theo múi giờ của nhà (mặc định `Europe/Helsinki`), không lệch ngày vì UTC.
- Số dư ví luôn được suy ra từ giao dịch, không nhập tay.
- Dự báo 30 ngày (theo ngày) + 90 ngày (theo tuần), có chỉ báo độ tin cậy.

## Tính năng chính

- **Sổ giao dịch**: thu, chi, chuyển tiền giữa các ví; trả góp nhiều kỳ; lọc theo thành viên. Mọi ô nhập tiền đều nhận biểu thức cộng trừ nhân chia (`10+5`, `1200/3`, `(100+50)*2`) và hiện kết quả ngay. Trong form nhập có ô **xác nhận đã thu / đã chi** — mặc định tự bật khi ngày ở quá khứ, tự tắt với hôm nay & tương lai, người dùng vẫn đổi được.
- **Sửa giao dịch + nhật ký kiểm toán**: sửa nội dung, số tiền, ví, danh mục, ngày, trạng thái; mỗi lần tạo/sửa/lưu trữ đều ghi lại ai làm, khi nào, từ giá trị nào sang giá trị nào. Không xoá cứng, chỉ lưu trữ.
- **Khoản định kỳ**: một mô hình chung cho tiền nhà, lương, hóa đơn, trả góp; bỏ kỳ; dời ngày rơi vào cuối tuần / ngày lễ Phần Lan; **trả một phần** một kỳ và hẹn ngày trả phần còn lại (ví dụ trả 814/1014 € hôm nay, 200 € còn lại dời sang ngày nhận lương).
- **Dự báo dòng tiền**: sự kiện theo lịch + thói quen chi tiêu, số dư từng ví, cảnh báo âm tiền và ngưỡng an toàn.
- **"An toàn để chi" 7 ngày tới**: tổng phần dư an toàn của từng ví, chỉ rõ ví nào đang căng.
- **Nhập sao kê CSV**: định dạng Phần Lan (`pvm;saaja;määrä`), xem trước, chống trùng khi nhập lại.
- **Nhiều thành viên**: quyền ngang nhau; chủ nhà không thể bị lưu trữ; mọi thứ xóa đều là lưu trữ, trừ khi xóa cả nhà. Khi thêm thành viên, **tên đăng nhập được tự sinh bỏ dấu** (Tuyết Minh → `tuyet_minh`), sửa được và hiện rõ để đăng nhập.
- **Lưu trữ thành viên**: thành viên mất quyền đăng nhập và bị thu hồi mọi thiết bị/lời mời, nhưng giao dịch cũ và ví vẫn giữ nguyên (ví vẫn ghi tên người đã lưu trữ và vẫn tính vào số dư). Trước khi lưu trữ, hộp thoại hiện rõ số giao dịch, ví và ảnh hưởng dự báo; có thể chọn **dừng các khoản định kỳ** của người đó (mặc định, để dự báo 30/90 ngày không còn tính họ) hoặc **vẫn giữ trong dự báo**. Mọi thứ khôi phục được trong mục “Đã lưu trữ”.
- **Mời bằng link + QR**: mỗi thành viên có link mời dùng một lần, hết hạn sau 7 ngày. Người nhận mở link, tự đặt PIN 4–8 số là vào; không phải nhớ mã nhà hay tên đăng nhập.
- **Đăng nhập 1 chạm**: sau lần đầu, thiết bị được ghi nhớ 1 năm và tự vào lại khi phiên hết hạn. Trong Cài đặt có danh sách thiết bị và nút thu hồi từng máy; đăng xuất sẽ thu hồi thiết bị hiện tại.
- **Không nhớ mã nhà**: chỉ cần tên đăng nhập + PIN, app tự tìm đúng nhà. Nếu hai nhà trùng cả tên lẫn PIN, app mới hỏi thêm mã nhà.
- **Quyền riêng tư**: tải toàn bộ dữ liệu nhà dạng JSON, xóa vĩnh viễn cả nhà khi có xác nhận kép.

## Chạy trên máy

Yêu cầu: Node.js 20+, Docker (hoặc một Postgres sẵn có).

```bash
# 1. Cơ sở dữ liệu Postgres cục bộ
docker run --name thuchi-pg -e POSTGRES_USER=thuchi -e POSTGRES_PASSWORD=thuchi \
  -e POSTGRES_DB=thuchi -p 5433:5432 -d postgres:16

# 2. Biến môi trường
cp .env.example .env
# sửa SESSION_SECRET, DATABASE_URL nếu cần

# 3. Cài đặt & tạo bảng
npm install
npm run db:deploy

# 4. (Tùy chọn) dữ liệu mẫu
npm run db:seed

# 5. Chạy
npm run dev
```

Mở http://localhost:3000. Tài khoản seed mẫu: mã mời `DEMO2026`, tên đăng nhập `uy`, PIN `1234`.

### Kiểm thử khói

Khi dev server đang chạy:

```bash
node scripts/smoke-test.mjs
```

Script tự tạo một nhà tạm, thử đăng nhập, định kỳ, dự báo, chống trùng, CSV, thành viên,
link mời + thiết bị tin cậy, xuất dữ liệu và xóa nhà, rồi dọn sạch.

## Triển khai

Thiết kế cho **Vercel + Neon Postgres** (đều có gói miễn phí):

1. Tạo project Neon, lấy `DATABASE_URL` (nhớ `sslmode=require`).
2. Trên Vercel, đặt các biến môi trường:
   - `DATABASE_URL`
   - `SESSION_SECRET` (chuỗi ngẫu nhiên ≥ 32 ký tự)
   - `APP_URL` (ví dụ `https://ten-mien-cua-ban.vercel.app`)
   - `CRON_SECRET`
   - `BETA_CODE` (để trống nếu muốn mở đăng ký tự do)
3. Chạy migration trên database thật: `npm run db:deploy`.
4. Cấu hình cron gọi `GET /api/cron/alerts` mỗi ngày với header
   `Authorization: Bearer $CRON_SECRET` để sinh cảnh báo trong ứng dụng.
   (Vercel Cron hoặc bất kỳ dịch vụ cron nào.)

## Cấu trúc

```
prisma/schema.prisma        # nguồn sự thật của dữ liệu
prisma/migrations/          # migration đã áp dụng
src/lib/money.ts            # tiền tệ số nguyên
src/lib/dates.ts            # ngày ISO, múi giờ, ngày lễ Phần Lan
src/lib/schedule.ts         # sinh kỳ cho khoản định kỳ
src/lib/forecast.ts         # engine dự báo & "an toàn để chi"
src/lib/family-export.ts    # xuất dữ liệu (GDPR)
src/app/api/                # route handlers
src/components/             # giao diện
scripts/                    # import dữ liệu cũ, kiểm thử khói
```

## Ghi chú

- Không có quảng cáo trong ứng dụng khi đã đăng nhập.
- Dữ liệu cũ từ bản SQLite được nhập một lần bằng `npm run db:import-legacy`
  (cần tệp `prisma/legacy-export.json`, không commit vì chứa dữ liệu cá nhân).
