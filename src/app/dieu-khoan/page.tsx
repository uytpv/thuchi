import type { Metadata } from "next";
import { PublicPage } from "@/components/PublicPage";

export const metadata: Metadata = {
  title: "Điều khoản sử dụng | THU CHI",
  description: "Điều khoản sử dụng THU CHI trong giai đoạn beta: tài khoản, dữ liệu, trách nhiệm và chấm dứt.",
};

export default function TermsPage() {
  return (
    <PublicPage
      title="Điều khoản sử dụng"
      subtitle="Áp dụng cho mọi người dùng THU CHI trong giai đoạn beta. Bằng việc tạo nhà hoặc dùng link mời, bạn đồng ý với các điều khoản dưới đây."
      updatedAt="12/12/2026"
    >
      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">1. Dịch vụ</h2>
        <p>
          THU CHI là ứng dụng web ghi chép thu chi và dự báo dòng tiền cho hộ gia đình. Ứng dụng
          không phải tổ chức tín dụng, không nhận tiền gửi, không thực hiện thanh toán và không đưa
          ra lời khuyên đầu tư. Mọi con số dự báo chỉ mang tính tham khảo từ dữ liệu bạn nhập.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">2. Tài khoản và quyền trong nhà</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Mỗi nhà có một chủ nhà (OWNER). Chủ nhà quản lý thành viên, vai trò, lời mời, cài đặt
            chung, xuất dữ liệu và xoá nhà.
          </li>
          <li>
            Thành viên khác được ghi và sửa dữ liệu thu chi, xem sổ chung, đổi PIN của mình và thu
            hồi thiết bị tin cậy. Không ai được tự nâng vai trò.
          </li>
          <li>
            Bạn chịu trách nhiệm giữ PIN và link mời. Không chia sẻ link mời cho người ngoài nhà.
            Nếu nghi ngờ lộ PIN, hãy đổi PIN và thu hồi thiết bị trong Cài đặt.
          </li>
          <li>
            Tên đăng nhập và PIN do bạn chọn; không dùng thông tin của người khác hoặc mạo danh.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">3. Dữ liệu của bạn</h2>
        <p>
          Dữ liệu thu chi, ví và thành viên thuộc về gia đình bạn. Bạn cấp cho chúng tôi quyền lưu
          trữ và xử lý dữ liệu đó chỉ để vận hành ứng dụng. Chủ nhà có thể tải toàn bộ dữ liệu
          dưới dạng JSON và xoá vĩnh viễn nhà bất cứ lúc nào. Chi tiết xem tại{" "}
          <a
            href="/bao-mat"
            className="-my-3 inline-block py-3 font-semibold text-blue-600 underline underline-offset-2 hover:no-underline dark:text-blue-400"
          >
            chính sách bảo mật
          </a>
          .
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">4. Giai đoạn beta</h2>
        <p>
          Ứng dụng đang trong giai đoạn thử nghiệm miễn phí cho một số lượng gia đình giới hạn.
          Chúng tôi có thể thay đổi tính năng, tạm dừng dịch vụ để bảo trì hoặc đóng đăng ký mới.
          Chúng tôi cố gắng giữ dữ liệu an toàn nhưng không cam kết dịch vụ luôn sẵn sàng 100%.
          Hãy tải bản sao lưu JSON định kỳ nếu dữ liệu quan trọng với bạn.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">5. Hành vi không được phép</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Truy cập nhà hoặc dữ liệu của người khác khi không được phép.</li>
          <li>Dò PIN, tấn công, làm quá tải hoặc cố tình phá hoại ứng dụng.</li>
          <li>Đăng nội dung trái pháp luật trong tên nhà, tên thành viên hoặc ghi chú giao dịch.</li>
          <li>Sao chép, bán lại hoặc dùng ứng dụng để cung cấp dịch vụ cho bên thứ ba khi chưa có thoả thuận.</li>
        </ul>
        <p>
          Chúng tôi có thể tạm khoá hoặc chấm dứt quyền dùng nếu phát hiện hành vi gây hại, đồng
          thời giữ lại dữ liệu cần thiết theo yêu cầu pháp luật.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">6. Giới hạn trách nhiệm</h2>
        <p>
          Ứng dụng được cung cấp “nguyên trạng”. Chúng tôi không chịu trách nhiệm cho quyết định
          tài chính của bạn, cho sai lệch do dữ liệu nhập sai, hoặc cho thiệt hại gián tiếp phát
          sinh từ việc dùng ứng dụng. Trong phạm vi pháp luật cho phép, trách nhiệm của chúng tôi
          không vượt quá số tiền bạn đã trả cho dịch vụ (hiện là 0 đồng trong beta).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">7. Thay đổi điều khoản</h2>
        <p>
          Khi điều khoản thay đổi quan trọng, chúng tôi sẽ thông báo trong ứng dụng trước khi áp
          dụng. Tiếp tục dùng ứng dụng sau ngày có hiệu lực nghĩa là bạn chấp nhận điều khoản mới.
          Nếu không đồng ý, bạn có thể tải dữ liệu và xoá nhà.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">8. Liên hệ</h2>
        <p>
          Câu hỏi về điều khoản: liên hệ người quản lý ứng dụng qua kênh bạn đã nhận lời mời hoặc
          qua mục hỗ trợ trong nhóm gia đình.
        </p>
      </section>
    </PublicPage>
  );
}
