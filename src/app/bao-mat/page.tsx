import type { Metadata } from "next";
import { PublicPage } from "@/components/PublicPage";

export const metadata: Metadata = {
  title: "Bảo mật & quyền riêng tư | THU CHI",
  description:
    "THU CHI lưu gì, ở đâu, trong bao lâu và bạn kiểm soát dữ liệu gia đình như thế nào. Không quảng cáo, không bán dữ liệu.",
};

export default function PrivacyPage() {
  return (
    <PublicPage
      title="Bảo mật & quyền riêng tư"
      subtitle="Chúng tôi chỉ lưu những gì cần để sổ thu chi hoạt động. Dữ liệu tài chính của gia đình bạn không được dùng cho quảng cáo và không được bán."
      updatedAt="17/12/2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">1. Chúng tôi lưu những gì</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Thông tin nhà:</strong>{" "}
            tên nhà, mã nhà, tiền tệ, tỷ giá, múi giờ, ngưỡng an toàn.
          </li>
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Thông tin thành viên:</strong>{" "}
            tên hiển thị, tên đăng nhập, vai trò, ảnh đại diện. PIN chỉ lưu dưới dạng băm scrypt có
            muối; không ai — kể cả chủ nhà — đọc được PIN của bạn.
          </li>
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Dữ liệu sổ:</strong>{" "}
            ví, giao dịch, khoản định kỳ, danh mục, cảnh báo, lịch sử nhập CSV và nhật ký thao tác
            nhạy cảm (đổi PIN, mời, lưu trữ, xuất dữ liệu, xoá nhà).
          </li>
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Chi tiết hóa đơn đi chợ (bill):</strong>{" "}
            tên món, số lượng, đơn vị, đơn giá, thành tiền, tên cửa hàng và ngày trên bill do bạn
            kiểm tra và xác nhận. File ảnh/PDF/CSV được đọc ngay trên thiết bị của bạn; file gốc
            không được tải lên máy chủ hay lưu lại — chỉ các món bạn đã xác nhận mới được lưu.
          </li>
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Thiết bị tin cậy:</strong>{" "}
            băm token thiết bị, trình duyệt/thiết bị và lần dùng gần nhất, để đăng nhập một chạm và
            cho phép thu hồi.
          </li>
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Giới hạn tần suất:</strong>{" "}
            khoá băm từ IP/tên đăng nhập và số lần thử, chỉ nhằm chống dò PIN. Chúng tôi không lưu
            IP thô trong bảng này.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">2. Lưu ở đâu</h2>
        <p>
          Dữ liệu được lưu trong PostgreSQL trên Neon (khu vực Frankfurt, EU) và ứng dụng chạy trên
          Vercel. Kết nối dùng TLS. Một số bản ghi tạm (cookie phiên, cookie thiết bị) nằm trên
          trình duyệt của bạn và có thể thu hồi bất cứ lúc nào.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">3. Dùng để làm gì</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Hiển thị sổ, tính số dư và dự báo dòng tiền của chính nhà bạn.</li>
          <li>Xác thực đăng nhập, ghi nhớ thiết bị và bảo vệ tài khoản khỏi dò PIN.</li>
          <li>Sinh cảnh báo trong ứng dụng và qua cron hằng ngày.</li>
          <li>Ghi nhật ký các thao tác nhạy cảm để cả nhà kiểm tra được.</li>
        </ul>
        <p>
          Chúng tôi <strong className="font-semibold text-zinc-900 dark:text-zinc-100">không</strong>{" "}
          dùng dữ liệu tài chính để cá nhân hoá quảng cáo, không bán, không cho thuê và không chia
          sẻ cho bên thứ ba ngoài hạ tầng cần thiết (Vercel, Neon).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">4. Cookie và thiết bị</h2>
        <p>
          Ứng dụng dùng cookie phiên (đăng nhập) và cookie thiết bị tin cậy (365 ngày, tối đa 10
          thiết bị mỗi người). Đăng xuất sẽ thu hồi thiết bị hiện tại. Chủ nhà hoặc chính thành
          viên có thể thu hồi từng thiết bị trong Cài đặt. Không có cookie quảng cáo.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">5. Lưu bao lâu</h2>
        <p>
          Dữ liệu sổ được giữ cho đến khi bạn xoá giao dịch (lưu trữ), xoá nhà hoặc yêu cầu xoá.
          Nhật ký thao tác nhạy cảm được giữ cùng nhà để kiểm tra. Bản ghi giới hạn tần suất quá cũ
          được dọn tự động. Link mời hết hạn sau tối đa 30 ngày; link đặt lại PIN sau 3 ngày.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">6. Quyền của bạn</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Xem và sửa:</strong> mọi
            giao dịch sửa được; lịch sử sửa được ghi trong nhật ký kiểm toán.
          </li>
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Xuất dữ liệu:</strong>{" "}
            chủ nhà tải JSON đầy đủ trong Cài đặt (cần nhập lại PIN).
          </li>
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Xoá:</strong> xoá mềm
            (lưu trữ) từng giao dịch/thành viên, hoặc xoá vĩnh viễn toàn bộ nhà sau khi gõ đúng tên
            nhà và nhập PIN.
          </li>
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Thu hồi truy cập:</strong>{" "}
            lưu trữ thành viên sẽ thu hồi thiết bị và link mời còn hiệu lực.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">7. Biện pháp bảo vệ</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>PIN băm bằng scrypt với muối riêng cho từng người.</li>
          <li>Giới hạn số lần đăng nhập sai theo IP và tài khoản, lưu bền trong cơ sở dữ liệu.</li>
          <li>Thao tác nhạy cảm yêu cầu nhập lại PIN và được ghi nhật ký.</li>
          <li>Mọi truy vấn dữ liệu đều giới hạn theo nhà của phiên đăng nhập.</li>
          <li>Cron yêu cầu bí mật riêng và từ chối chạy nếu chưa cấu hình.</li>
        </ul>
        <p>
          Không hệ thống nào an toàn tuyệt đối. Nếu phát hiện sự cố ảnh hưởng dữ liệu, chúng tôi sẽ
          thông báo cho các nhà bị ảnh hưởng qua kênh liên lạc đã dùng khi mời.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">8. Trẻ em</h2>
        <p>
          Ứng dụng dành cho hộ gia đình. Thành viên dưới 18 tuổi nên dùng dưới sự hướng dẫn của
          người lớn trong nhà. Chúng tôi không cố ý thu thập dữ liệu của trẻ em ngoài phạm vi sổ
          gia đình do người lớn tạo.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">9. Thay đổi chính sách</h2>
        <p>
          Khi có thay đổi quan trọng, chúng tôi sẽ cập nhật ngày ở đầu trang và thông báo trong ứng
          dụng. Bạn nên xem lại trang này định kỳ.
        </p>
      </section>
    </PublicPage>
  );
}
