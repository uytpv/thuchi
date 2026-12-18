# THU CHI

Ứng dụng quản lý thu chi và dự báo dòng tiền, chạy trên web (Next.js + PostgreSQL).
Mỗi nhà là một không gian dữ liệu riêng; người thân vào chung bằng **link mời một lần** (kèm mã QR),
hoặc bằng **tên đăng nhập + PIN** — mã nhà chỉ cần khi có nhiều nhà trùng tên/PIN.

- Tiền lưu bằng số nguyên (cent / đồng), không dùng số thực.
- Ngày lưu dạng `YYYY-MM-DD` theo múi giờ của nhà (mặc định `Europe/Helsinki`), không lệch ngày vì UTC.
- Số dư ví luôn được suy ra từ giao dịch, không nhập tay.
- Dự báo 30 ngày (theo ngày) + 90 ngày (theo tuần), có chỉ báo độ tin cậy.

## Tính năng chính

- **Sổ giao dịch**: thu, chi, chuyển tiền giữa các ví; trả góp nhiều kỳ; lọc theo thành viên. Mọi ô nhập tiền đều nhận biểu thức cộng trừ nhân chia (`10+5`, `1200/3`, `(100+50)*2`) và hiện kết quả ngay. Trong form nhập có ô **xác nhận đã thu / đã chi** — mặc định bật khi ngày là hôm nay hoặc quá khứ, tự tắt khi chọn ngày tương lai; người dùng vẫn đổi được.
- **Sửa giao dịch + nhật ký kiểm toán**: sửa nội dung, số tiền, ví, danh mục, ngày, trạng thái; mỗi lần tạo/sửa/lưu trữ đều ghi lại ai làm, khi nào, từ giá trị nào sang giá trị nào. Không xoá cứng, chỉ lưu trữ.
- **Khoản định kỳ**: một mô hình chung cho tiền nhà, lương, hóa đơn, trả góp; bỏ kỳ; dời ngày rơi vào cuối tuần / ngày lễ Phần Lan; **trả một phần** một kỳ và hẹn ngày trả phần còn lại (ví dụ trả 814/1014 € hôm nay, 200 € còn lại dời sang ngày nhận lương).
- **Dự báo dòng tiền**: sự kiện theo lịch + thói quen chi tiêu, số dư từng ví, cảnh báo âm tiền và ngưỡng an toàn.
- **"An toàn để chi" 7 ngày tới**: tổng phần dư an toàn của từng ví, chỉ rõ ví nào đang căng.
- **Nhập sao kê CSV**: định dạng Phần Lan (`pvm;saaja;määrä`), xem trước, chống trùng khi nhập lại.
- **Chi tiết bill (hóa đơn đi chợ)**: gắn danh sách món cho giao dịch chi đã hoàn thành mà không đổi số tiền giao dịch. Nhập tay hoặc đọc CSV, PDF có lớp chữ, PDF quét và ảnh JPG/PNG/WEBP ngay trên trình duyệt (PDF bằng pdf.js, ảnh bằng OCR Tesseract.js tải lười; file gốc không gửi lên máy chủ), tối đa 10 MB/file, 200 món/bill. Bảng món sửa trực tiếp, thêm/xóa dòng, dòng giảm giá nhập thành tiền âm; tổng lệch so với giao dịch vẫn lưu được sau xác nhận; cảnh báo bill trùng và lệch ngày. Tab **Món đã mua** trong Sổ giao dịch tổng hợp theo kỳ (tháng này/tháng trước/30 ngày/tùy chọn), xem các lần mua và đổi tên hiển thị món. Xuất JSON có thêm `receipts`, `receiptItems`, `products`.
- **Nhiều thành viên, phân quyền rõ**: chủ nhà (OWNER) quản lý thành viên, vai trò, lời mời, cài đặt chung, xuất dữ liệu và xoá nhà; thành viên khác ghi/sửa dữ liệu thu chi, xem sổ chung, đổi PIN của mình và thu hồi thiết bị. Không ai tự nâng vai trò, chỉ có một chủ nhà. Thao tác nhạy cảm (mời, lưu trữ/khôi phục, xuất dữ liệu, xoá nhà) yêu cầu **nhập lại PIN** và được ghi vào nhật ký `FamilyAudit`. Khi thêm thành viên, **tên đăng nhập được tự sinh bỏ dấu** (Tuyết Minh → `tuyet_minh`), sửa được và hiện rõ để đăng nhập.
- **Lưu trữ thành viên**: thành viên mất quyền đăng nhập và bị thu hồi mọi thiết bị/lời mời, nhưng giao dịch cũ và ví vẫn giữ nguyên (ví vẫn ghi tên người đã lưu trữ và vẫn tính vào số dư). Trước khi lưu trữ, hộp thoại hiện rõ số giao dịch, ví và ảnh hưởng dự báo; có thể chọn **dừng các khoản định kỳ** của người đó (mặc định, để dự báo 30/90 ngày không còn tính họ) hoặc **vẫn giữ trong dự báo**. Mọi thứ khôi phục được trong mục “Đã lưu trữ”. Chủ nhà có thể tạo **link đặt lại PIN** dùng một lần (3 ngày) thay vì gõ PIN hộ.
- **Mời bằng link + QR**: chủ nhà tạo link mời dùng một lần cho từng thành viên, hết hạn sau 7 ngày (tối đa 30). Người nhận mở link, tự đặt PIN **6–12 số** là vào; không phải nhớ mã nhà hay tên đăng nhập. Link cũ chưa dùng bị vô hiệu hoá khi tạo link mới.
- **Đăng nhập 1 chạm — tuỳ chọn**: ô “Ghi nhớ thiết bị này” mặc định **tắt** để máy dùng chung không tự vào. Bật thì thiết bị được tin cậy 1 năm và phiên kéo dài 30 ngày; tắt thì phiên chỉ 1 ngày và thiết bị cũ bị thu hồi. Trong Cài đặt có danh sách thiết bị và nút thu hồi từng máy; đăng xuất sẽ thu hồi thiết bị hiện tại.
- **Không nhớ mã nhà**: chỉ cần tên đăng nhập + PIN, app tự tìm đúng nhà. Nếu hai nhà trùng cả tên lẫn PIN, app trả lỗi và hỏi thêm mã nhà. PIN cũ 4 số vẫn đăng nhập được; PIN mới tối thiểu 6 số.
- **Chống dò PIN & lạm dụng**: giới hạn đăng nhập theo IP và tài khoản lưu bền trong Postgres, đăng ký nhà mới theo IP và yêu cầu mã beta ở production. Lỗi đăng nhập không tiết lộ nhà/tên nào tồn tại.
- **Quyền riêng tư**: chủ nhà tải toàn bộ dữ liệu nhà dạng JSON (cần nhập lại PIN, có ghi nhật ký) và xoá vĩnh viễn cả nhà sau khi gõ đúng tên nhà + PIN. Trang công khai: `/gioi-thieu`, `/dieu-khoan`, `/bao-mat`.

## Phân quyền

| Thao tác | Chủ nhà | Thành viên |
| --- | --- | --- |
| Ghi/sửa/lưu trữ giao dịch, ví, khoản định kỳ | ✓ | ✓ |
| Xem sổ chung, số dư, dự báo | ✓ | ✓ |
| Đổi PIN của chính mình (nhập PIN hiện tại) | ✓ | ✓ |
| Xem/thu hồi thiết bị tin cậy | ✓ | ✓ |
| Thêm thành viên, tạo link mời / link đặt lại PIN | ✓ | — |
| Lưu trữ / khôi phục thành viên | ✓ | — |
| Đổi tên nhà, tỷ giá, ngưỡng an toàn | ✓ | — |
| Tải JSON toàn bộ dữ liệu | ✓ | — |
| Xoá vĩnh viễn nhà | ✓ | — |
| Tự nâng vai trò / tạo chủ nhà thứ hai | — | — |

Mọi thao tác ở cột “chủ nhà” dòng nhạy cảm (mời, lưu trữ/khôi phục, xuất dữ liệu, xoá nhà) đều phải nhập lại PIN và ghi `FamilyAudit` (ai làm, khi nào, đối tượng nào). Giao dịch không bị xoá cứng: mọi lần sửa/lưu trữ đều có nhật ký kiểm toán riêng.

## Định nghĩa dự báo

- **7 ngày** = hôm nay + 6 ngày tiếp theo.
- **30 ngày** = hôm nay + 29 ngày tiếp theo.
- **90 ngày** = hôm nay + 89 ngày tiếp theo (đúng 90 điểm ngày).
- “An toàn để chi” lấy mức thấp nhất của từng ví trong 7 ngày, sau khi trừ tiền để dành, ngưỡng an toàn, các khoản định kỳ và chi tiêu thường ngày; sau đó cộng phần dư của các ví.
- Chi tiêu thường ngày bỏ các khoản một lần quá lớn (> 3 lần trung vị) để mua sắm lớn không bị chia đều thành chi tiêu hằng ngày.
- Khoản định kỳ gắn với ví đã lưu trữ bị loại khỏi dự báo thay vì dồn sang ví khác.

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

Mở http://localhost:3000. Tài khoản seed mẫu: mã mời `DEMO2026`, tên đăng nhập `uy`, PIN `1234` (PIN cũ 4 số vẫn được chấp nhận khi đăng nhập). Seed chỉ dùng cho máy local; không chạy trên production đang có dữ liệu thật.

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
   - `BETA_CODE` — bắt buộc ở production. Để trống sẽ **đóng đăng ký nhà mới** (fail-closed); đặt một mã khó đoán để mời từng gia đình.
   - Link mời tạo nhà: `https://<APP_URL>/?beta=<BETA_CODE>` (hoặc `#beta=<BETA_CODE>` để mã không vào log máy chủ). Mở link là form tự điền mã; gia đình chỉ đặt tên nhà, tên đăng nhập và PIN. Đổi `BETA_CODE` trên Vercel rồi deploy lại để thu hồi link cũ; các nhà đã tạo không bị ảnh hưởng.
3. Migration trên database thật: `npm run db:deploy` (không dùng `db:push`, không reset DB production). Trên Vercel, script `vercel-build` tự chạy `prisma migrate deploy` trước khi build — migration mới được áp dụng một lần, an toàn khi deploy lại.
4. Cấu hình cron gọi `GET /api/cron/alerts` mỗi ngày với header
   `Authorization: Bearer $CRON_SECRET` để sinh cảnh báo trong ứng dụng.
   (Vercel Cron hoặc bất kỳ dịch vụ cron nào. Thiếu `CRON_SECRET` thì endpoint trả 503.)
5. Kiểm tra `GET /api/auth/me` trả 401 khi chưa đăng nhập; trang chủ trả 200.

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
