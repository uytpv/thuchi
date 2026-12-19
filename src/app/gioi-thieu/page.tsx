import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/PublicPage";

export const metadata: Metadata = {
  title: "Giới thiệu | THU CHI",
  description:
    "THU CHI là sổ thu chi chung cho gia đình Việt: dự báo dòng tiền 30–90 ngày, nhắc khoản định kỳ, số dư suy ra từ giao dịch.",
};

export default function AboutPage() {
  return (
    <PublicPage
      title="Sổ thu chi của cả nhà, rõ ràng trong 2 phút"
      subtitle="THU CHI giúp gia đình bạn biết tiền đang ở đâu, tháng tới cần trả gì và còn an toàn để chi bao nhiêu — bằng tiếng Việt, trên điện thoại."
    >
      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Vì sao lại làm ứng dụng này?</h2>
        <p>
          Hầu hết gia đình vẫn quản lý tiền bằng một bảng tính hoặc ghi chú: có ghi thu chi nhưng
          không biết tuần sau tài khoản còn đủ trả tiền nhà không. Các app ngân hàng chỉ nhìn được
          một tài khoản, còn app nước ngoài thì khó dùng vì tiếng Anh và không có VND.
        </p>
        <p>
          THU CHI bắt đầu từ một gia đình thật: hai vợ chồng, nhiều ví, thu nhập lúc đều lúc không.
          Ứng dụng tập trung vào một câu hỏi duy nhất:{" "}
          <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
            “Mình có an toàn để chi khoản này không?”
          </strong>
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Bạn nhận được gì</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Dự báo dòng tiền</strong>{" "}
            30 ngày theo ngày và 90 ngày theo tuần, tính theo từng ví và toàn nhà. Có “an toàn để
            chi”, ngày ví có thể âm và độ tin cậy của dự báo.
          </li>
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Khoản định kỳ thông minh</strong>{" "}
            — tiền nhà, điện, trả góp, lương, thu nhập bất thường. Tự sinh kỳ, dời ngày làm việc,
            bỏ một kỳ, trả một phần vẫn giữ phần còn lại trong dự báo.
          </li>
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Sổ chung cả nhà</strong>{" "}
            — ai cũng ghi được, mỗi người có PIN riêng, thiết bị tin cậy thu hồi được. Không có
            chuyện “ai nợ ai”; tiền là của cả nhà.
          </li>
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Số dư suy ra từ giao dịch</strong>{" "}
            — không ghi tay số dư, đối soát với app ngân hàng khi cần; mọi sửa/xoá đều có nhật ký.
          </li>
          <li>
            <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Nhập tiền như bấm máy tính</strong>{" "}
            — gõ <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs dark:bg-zinc-800">100+50</code>{" "}
            là ra 150.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Giai đoạn beta</h2>
        <p>
          Ứng dụng đang miễn phí cho khoảng 20–50 gia đình đầu tiên. Trong giai đoạn này, bạn có
          thể gặp lỗi hoặc thay đổi giao diện. Dữ liệu vẫn là của bạn: tải JSON bất cứ lúc nào và
          xoá toàn bộ nhà khi muốn.
        </p>
        <p>
          Không có quảng cáo trong ứng dụng đã đăng nhập. Chúng tôi không bán dữ liệu tài chính của
          gia đình bạn.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Dữ liệu mẫu trong sổ</h2>
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Nhà Uy · tháng 12</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">Dự báo +30 ngày</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-zinc-50 p-2 dark:bg-zinc-800/60">
              <p className="text-xs uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Tổng số dư</p>
              <p className="mt-1 text-sm font-bold">3.240 €</p>
            </div>
            <div className="rounded-xl bg-zinc-50 p-2 dark:bg-zinc-800/60">
              <p className="text-xs uppercase tracking-wide text-zinc-500 dark:text-zinc-400">An toàn để chi</p>
              <p className="mt-1 text-sm font-bold text-emerald-600 dark:text-emerald-400">412 €</p>
            </div>
            <div className="rounded-xl bg-zinc-50 p-2 dark:bg-zinc-800/60">
              <p className="text-xs uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Dự kiến cuối kỳ</p>
              <p className="mt-1 text-sm font-bold">2.980 €</p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            Số liệu minh hoạ, không phải dữ liệu thật của bất kỳ gia đình nào.
          </p>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Câu hỏi thường gặp</h2>
        <details className="rounded-2xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
          <summary className="min-h-11 cursor-pointer select-none py-2.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 sm:min-h-0 sm:py-0">
            Có ai xem được ví của tôi không?
          </summary>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Ứng dụng không có trang quản trị để duyệt ví hay giao dịch của từng nhà. Thành viên
            trong nhà xem được sổ chung; chủ nhà quản lý thành viên nhưng không đọc được PIN của
            bạn. Dữ liệu vẫn nằm trên máy chủ hạ tầng (Vercel/Neon) nên về mặt kỹ thuật nhà vận
            hành có thể truy cập — chúng tôi không dùng dữ liệu tài chính cho mục đích khác.
          </p>
        </details>
        <details
          id="faq-pin"
          className="scroll-mt-24 rounded-2xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <summary className="min-h-11 cursor-pointer select-none py-2.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 sm:min-h-0 sm:py-0">
            Tôi quên PIN thì làm sao?
          </summary>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Nhờ chủ nhà tạo link đặt lại PIN trong Cài đặt → Thành viên &amp; lời mời. Link dùng một
            lần, hết hạn sau 3 ngày. Nếu bạn là chủ nhà và quên PIN, hãy liên hệ người vận hành
            ứng dụng để được hỗ trợ khôi phục.
          </p>
        </details>
        <details className="rounded-2xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
          <summary className="min-h-11 cursor-pointer select-none py-2.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 sm:min-h-0 sm:py-0">
            Ứng dụng có kết nối ngân hàng không?
          </summary>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Không. Bạn tự nhập hoặc nhập sao kê CSV. Ứng dụng không giữ tiền, không thanh toán và
            không yêu cầu thông tin đăng nhập ngân hàng.
          </p>
        </details>
        <details className="rounded-2xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
          <summary className="min-h-11 cursor-pointer select-none py-2.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100 sm:min-h-0 sm:py-0">
            Dữ liệu của tôi có bị bán hoặc dùng cho quảng cáo không?
          </summary>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Không. Không có quảng cáo trong ứng dụng đã đăng nhập, không bán dữ liệu. Bạn có thể
            tải JSON và xoá toàn bộ nhà bất cứ lúc nào.
          </p>
        </details>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Phù hợp với ai?</h2>
        <p>
          Gia đình 2–6 người có nhiều ví (tiền mặt, ngân hàng, ví điện tử), thu nhập đều hoặc thất
          thường, có các khoản trả định kỳ và muốn cả nhà cùng nhìn thấy một sổ. Nếu bạn chỉ cần
          ghi chi tiêu cá nhân đơn giản, ứng dụng vẫn dùng được nhưng có thể nhiều tính năng hơn
          mức cần.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Không phải là gì?</h2>
        <p>
          THU CHI không phải ngân hàng, không giữ tiền và không kết nối trực tiếp vào tài khoản
          ngân hàng của bạn. Đây là sổ ghi chép và công cụ dự báo. Số liệu do bạn nhập; hãy đối
          chiếu với sao kê ngân hàng khi cần.
        </p>
      </section>
      <section className="rounded-3xl border border-blue-200 bg-blue-50 p-5 dark:border-blue-900/60 dark:bg-blue-950/30">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Sẵn sàng thử?</h2>
        <p className="mt-1 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          Tạo nhà mất khoảng 2 phút. Bạn sẽ là chủ nhà, sau đó mời người thân bằng link dùng một
          lần — không cần ai nhớ mã nhà.
        </p>
        <Link
          href="/?tao-nha=1"
          className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-500/20 transition-colors hover:bg-blue-700"
        >
          Tạo nhà miễn phí
        </Link>
      </section>

      <div className="h-20 sm:hidden" aria-hidden="true" />
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur sm:hidden dark:border-zinc-800 dark:bg-zinc-900/95">
        <Link
          href="/?tao-nha=1"
          className="flex min-h-12 items-center justify-center rounded-2xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-500/20"
        >
          Tạo nhà miễn phí
        </Link>
      </div>
    </PublicPage>
  );
}
