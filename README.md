# Ứng Dụng Thu Chi Gia Đình & Quán (Online 24/7 Miễn Phí)

Ứng dụng quản lý tài chính độc lập & hợp nhất cho hai vợ chồng (**Uy** & **Huệ**) cùng dòng tiền quán (**Noah / Holvi**), phát triển trên nền tảng **Next.js (Node.js)** và **PostgreSQL**.

---

## 🌟 Các tính năng nổi bật
1. **Quản lý thu chi độc lập & Báo cáo gộp**:
   - Ghi nhận chi tiết: *Ai chi / Ai thu* (Uy, Huệ, Quán), *Chi cho ai* (Cá nhân Uy, Cá nhân Huệ, Quán Noah, Gia đình chung).
   - Báo cáo phân rã từng ví cá nhân hoặc báo cáo tổng hợp dòng tiền gia đình.
2. **Dashboard Dự báo dòng tiền (7 - 15 - 30 ngày tới)**:
   - Tự động quét các khoản định kỳ và ngày dự kiến tới hạn.
   - Tính toán **Số dư dự kiến (Projected Balance)** sau 7, 15, 30 ngày.
   - **Cảnh báo thâm hụt (Deficit Alert)**: Bật còi báo đỏ nếu dòng tiền dự kiến bị ÂM hoặc xuống dưới ngưỡng an toàn (ví dụ < 200€) để hai vợ chồng kịp thời thắt chặt chi tiêu.
   - Nút tick **"✓ Đã xong" 1 chạm** trực tiếp trên Dashboard khi thanh toán/nhận tiền.
3. **Quản lý các khoản định kỳ & Trả góp**:
   - Tiền nhà Helsinki, tiền mặt bằng quán, tiền điện, trả góp nợ theo tháng, lương Keila, Wolt...
   - Tích hợp thông tin hóa đơn Phần Lan: Số tham chiếu (**Viite**), **IBAN**, mã vạch để copy nhanh sang app ngân hàng (*S-Mobiili, Holvi*).
4. **Hỗ trợ Đa tiền tệ (EUR & VND)**:
   - Theo dõi tài khoản tiền Việt (ACB) và tự quy đổi theo tỷ giá sang EUR để đồng bộ tổng tài sản.

---

## 🚀 Hướng dẫn Triển khai Online 24/7 Miễn Phí 100%

Hệ thống được thiết kế để chạy trên **Vercel** kết nối **Neon PostgreSQL** (cả 2 đều miễn phí trọn đời cho dự án cá nhân, chạy 24/7 không bao giờ bị ngủ đông):

### Bước 1: Tạo Database PostgreSQL Miễn Phí trên Neon.tech
1. Truy cập [https://neon.tech](https://neon.tech) và đăng ký tài khoản miễn phí (bằng GitHub hoặc Google).
2. Tạo một Project mới (chọn Server location gần Phần Lan/Châu Âu ví dụ `Frankfurt`).
3. Sao chép chuỗi kết nối **Connection String** (dạng `postgresql://user:password@ep-xyz.eu-central-1.aws.neon.tech/neondb?sslmode=require`).

### Bước 2: Đẩy mã nguồn lên GitHub của bạn
1. Mở Terminal tại thư mục này và commit mã nguồn:
   ```bash
   git add .
   git commit -m "Khoi tao he thong thu chi gia dinh"
   ```
2. Tạo một repository mới trên GitHub (chế độ Private) và push lên:
   ```bash
   git remote add origin https://github.com/YOUR_USERNAME/thuchi.git
   git branch -M main
   git push -u origin main
   ```

### Bước 3: Deploy lên Vercel (Miễn phí 24/7)
1. Đăng nhập [https://vercel.com](https://vercel.com) (bằng tài khoản GitHub).
2. Bấm **Add New** > **Project**, chọn kho lưu trữ `thuchi` vừa push.
3. Trong mục **Environment Variables**:
   - Thêm biến `DATABASE_URL` với giá trị là chuỗi kết nối PostgreSQL từ Neon ở Bước 1.
4. Bấm **Deploy**. Sau khoảng 1 phút, bạn sẽ nhận được một đường link (ví dụ: `https://thuchi-family.vercel.app`).

### Bước 4: Chuyển Schema & Seed dữ liệu ban đầu lên PostgreSQL
Trước khi deploy hoặc sau khi có `DATABASE_URL` của Neon, chạy lệnh:
```bash
npm run use:postgres
npx prisma db push
npx tsx prisma/seed.ts
```
*(Toàn bộ các tài khoản S-Pankki, Holvi, ACB và các khoản định kỳ từ file Sheet sẽ được đưa vào PostgreSQL online).*

---

## 💻 Chạy & Kiểm thử tại máy (Localhost)
```bash
# Khởi động ứng dụng
npm run dev
# Mở trình duyệt tại http://localhost:3000
```
