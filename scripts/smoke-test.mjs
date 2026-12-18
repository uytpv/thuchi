// Kiểm thử khói các API chính. Chạy khi dev server đang chạy:
//   node scripts/smoke-test.mjs
// Script tạo một gia đình tạm — hãy xoá bằng id in ra ở cuối (hoặc dùng --cleanup).

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let cookie = "";
const results = [];
let familyId = "";

function ok(name, condition, detail = "") {
  results.push({ name, pass: Boolean(condition), detail });
  console.log(`${condition ? "✅" : "❌"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function api(path, options = {}, useCookie = true) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      ...(useCookie && cookie ? { Cookie: cookie } : {}),
      ...(options.headers ?? {}),
    },
  });
  const setCookie = res.headers.getSetCookie?.() ?? [];
  if (setCookie.length > 0) cookie = setCookie.map((c) => c.split(";")[0]).join("; ");
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, setCookie };
}

const today = new Date().toISOString().slice(0, 10);
const ownerUsername = `tester${Date.now().toString().slice(-6)}`;
const OWNER_PIN = "432100";
const SECOND_PIN = "987600";
const addDays = (n) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** Cộng ngày vào một ngày ISO cho trước (giữ nguyên thứ trong tuần). */
const addDaysToISO = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// 1. Chưa đăng nhập
{
  const { data } = await api("/api/auth/me");
  ok("Chưa đăng nhập trả về null", data.success && data.data === null);
}

// 1b. Cron fail-closed khi thiếu hoặc sai Authorization
{
  const noAuth = await api("/api/cron/alerts", {}, false);
  ok(
    "Cron từ chối khi thiếu Authorization (401/503)",
    noAuth.status === 401 || noAuth.status === 503,
    `status=${noAuth.status}`
  );

  const wrongAuth = await api(
    "/api/cron/alerts",
    { headers: { Authorization: "Bearer sai-secret" } },
    false
  );
  ok(
    "Cron từ chối khi sai bí mật",
    wrongAuth.status === 401 || wrongAuth.status === 503,
    `status=${wrongAuth.status}`
  );
}

// 2. Tạo nhà mới
let inviteCode = "";
{
  const { status, data } = await api("/api/families", {
    method: "POST",
    body: JSON.stringify({
      familyName: "Gia đình Smoke Test",
      name: "Tester",
      username: ownerUsername,
      pin: OWNER_PIN,
    }),
  });
  inviteCode = data.data?.family?.inviteCode ?? "";
  familyId = data.data?.family?.id ?? "";
  ok("Tạo nhà mới + đăng nhập", status === 200 && data.success && inviteCode.length >= 6, inviteCode);
}

// 2b. Quên mã nhà: đăng nhập bằng tên + PIN
{
  const wrong = await api("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username: ownerUsername, pin: "000000" }),
  });
  ok("Quên mã nhà: sai PIN bị từ chối", wrong.status === 401);

  cookie = "";
  const recovered = await api("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username: ownerUsername, pin: OWNER_PIN }),
  });
  ok(
    "Quên mã nhà: chỉ tên + PIN vẫn vào được",
    recovered.data.success && recovered.data.data?.family?.inviteCode === inviteCode,
    recovered.data.error ?? ""
  );
}

// 3. Ví mặc định
let accountId = "";
{
  const { data } = await api("/api/accounts");
  accountId = data.data?.accounts?.[0]?.id ?? "";
  ok("Có ví mặc định", Boolean(accountId));
}

// 4. Tạo khoản định kỳ (tiền nhà, ngày 2)
let scheduledId = "";
{
  const { data } = await api("/api/recurring", {
    method: "POST",
    body: JSON.stringify({
      title: "Tiền nhà test",
      type: "EXPENSE",
      amount: 500,
      currency: "EUR",
      frequency: "MONTHLY",
      dueDay: 2,
      startDate: today,
      accountId,
      shiftToBusinessDay: true,
    }),
  });
  scheduledId = data.data?.id ?? "";
  ok("Tạo khoản định kỳ", data.success && Boolean(scheduledId));
}

// 5. Giao dịch dự kiến
{
  const { data } = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Lương test",
      type: "INCOME",
      amount: 1500,
      currency: "EUR",
      status: "PLANNED",
      expectedDate: addDays(2),
      accountId,
    }),
  });
  ok("Tạo giao dịch dự kiến", data.success);
}

// 5b. Nhập số tiền bằng phép tính cộng trừ nhân chia
{
  const { data } = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Mua đồ dùng (biểu thức)",
      type: "EXPENSE",
      amount: "10 + 5*2",
      currency: "EUR",
      status: "PLANNED",
      expectedDate: addDays(3),
      accountId,
    }),
  });
  ok(
    "Nhập tiền bằng biểu thức 10+5*2 = 20",
    data.success && data.data?.amount === 20,
    `amount=${data.data?.amount}`
  );

  const { data: paren } = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Mua đồ dùng (ngoặc)",
      type: "EXPENSE",
      amount: "(10+5)*2",
      currency: "EUR",
      status: "PLANNED",
      expectedDate: addDays(4),
      accountId,
    }),
  });
  ok(
    "Nhập tiền có ngoặc (10+5)*2 = 30",
    paren.success && paren.data?.amount === 30,
    `amount=${paren.data?.amount}`
  );

  const { data: bad, status: badStatus } = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Biểu thức sai",
      type: "EXPENSE",
      amount: "10+/2",
      currency: "EUR",
      status: "PLANNED",
      expectedDate: addDays(4),
      accountId,
    }),
  });
  ok("Biểu thức sai bị từ chối", !bad.success && badStatus === 400, bad.error ?? "");
}

// 5c. Trả góp từ form nhập thu chi: bắt buộc chọn ví, đủ 60 kỳ và lưu đúng ví
{
  const missingAccount = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Trả góp thiếu ví",
      type: "EXPENSE",
      amount: 170.97,
      currency: "EUR",
      status: "PLANNED",
      expectedDate: today,
      repeat: { mode: "FIXED_DAY_MONTHLY", fixedDay: Number(today.slice(8, 10)), repeatCount: 60, intervalUnit: "MONTH" },
    }),
  });
  ok(
    "Trả góp thiếu ví bị chặn",
    missingAccount.status === 400 && !missingAccount.success,
    missingAccount.error ?? ""
  );

  const { data: installment } = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Trả góp xe test",
      type: "EXPENSE",
      amount: 170.97,
      currency: "EUR",
      status: "PLANNED",
      expectedDate: today,
      accountId,
      repeat: { mode: "FIXED_DAY_MONTHLY", fixedDay: Number(today.slice(8, 10)), repeatCount: 60, intervalUnit: "MONTH" },
    }),
  });
  const installmentId = installment.data?.id ?? "";

  const { data: rules } = await api("/api/recurring");
  const stored = rules.data?.find((r) => r.id === installmentId);
  ok(
    "Trả góp lưu đúng ví và đủ 60 kỳ",
    installment.success && stored?.accountId === accountId && stored?.endCount === 60,
    `${stored?.account?.name ?? "?"} · ${stored?.endCount ?? "?"} kỳ`
  );

  const { data: occ } = await api(
    `/api/recurring/${installmentId}/occurrences?from=${today}&to=${addDays(366 * 6)}`
  );
  ok(
    "Khoản trả góp sinh đủ 60 kỳ",
    Array.isArray(occ.data) && occ.data.length === 60,
    `${occ.data?.length ?? 0} kỳ`
  );

  if (installmentId) {
    await api(`/api/recurring/${installmentId}`, { method: "DELETE" });
  }
}

// 6. Dashboard có dự báo
let forecastEvent = null;
{
  const { data } = await api("/api/dashboard");
  forecastEvent =
    data.data?.forecast?.nextEvents?.find((e) => e.scheduledItemId === scheduledId) ?? null;
  ok("Dashboard dự báo có kỳ định kỳ", Boolean(forecastEvent), forecastEvent?.date);
  ok("Dashboard có số an toàn để chi", typeof data.data?.forecast?.safeToSpend?.eur === "number");

  const f = data.data?.forecast;
  ok(
    "Dự báo có đúng 90 điểm ngày (hôm nay + 89)",
    f?.daily?.length === 90,
    `daily=${f?.daily?.length}`
  );
  ok(
    "API giải thích đúng mốc 7/30/90 ngày",
    f?.definitions?.days7?.includes("6") &&
      f?.definitions?.days30?.includes("29") &&
      f?.definitions?.days90?.includes("89")
  );
  ok(
    "Tổng 30 ngày có chi thường ngày và ngưỡng an toàn",
    typeof f?.totals?.dailyBurn30 === "number" && typeof f?.totals?.thresholdEur === "number"
  );
}

// 7. Ghi nhận kỳ định kỳ đã xong
if (forecastEvent) {
  const body = JSON.stringify({
    title: forecastEvent.label,
    type: forecastEvent.type,
    amount: forecastEvent.amount,
    currency: forecastEvent.currency,
    accountId: forecastEvent.accountId,
    recurringRuleId: forecastEvent.scheduledItemId,
    occurrenceDate: forecastEvent.occurrenceDate,
    expectedDate: forecastEvent.occurrenceDate,
    status: "COMPLETED",
    actualDate: today,
  });
  const first = await api("/api/transactions", { method: "POST", body });
  ok("Ghi nhận kỳ định kỳ", first.data.success, first.data.error ?? "");

  const second = await api("/api/transactions", { method: "POST", body });
  ok("Chặn ghi nhận trùng kỳ", !second.data.success && second.status === 400, second.data.error ?? "");
}

// 8. Số dư suy ra từ giao dịch
{
  const { data } = await api("/api/dashboard");
  const balance = data.data?.accounts?.[0]?.currentBalance;
  ok("Số dư giảm đúng sau khi chi", balance === -500, `balance=${balance}`);
}

// 9. Import CSV (định dạng Phần Lan)
{
  const csv = [
    "Kirjauspäivä;Saaja;Määrä",
    "03.12.2026;K-Market;-12,45",
    "02.12.2026;Palkka;+1500,00",
  ].join("\n");
  const form = new FormData();
  form.append("file", new Blob([csv], { type: "text/csv" }), "test.csv");
  form.append("accountId", accountId);
  form.append("preview", "1");

  const preview = await api("/api/import/csv", { method: "POST", body: form });
  ok(
    "Xem trước CSV đọc đúng 2 dòng",
    preview.data.success && preview.data.data?.newRows === 2,
    JSON.stringify(preview.data.data?.sample?.map((r) => r.amount))
  );

  const form2 = new FormData();
  form2.append("file", new Blob([csv], { type: "text/csv" }), "test.csv");
  form2.append("accountId", accountId);
  const imported = await api("/api/import/csv", { method: "POST", body: form2 });
  ok("Import CSV lần đầu", imported.data.data?.imported === 2, JSON.stringify(imported.data.data));

  const form3 = new FormData();
  form3.append("file", new Blob([csv], { type: "text/csv" }), "test.csv");
  form3.append("accountId", accountId);
  const again = await api("/api/import/csv", { method: "POST", body: form3 });
  ok("Import lại không tạo trùng", again.data.data?.imported === 0, JSON.stringify(again.data.data));
}

// 10. Thành viên + đăng nhập bằng PIN
{
  const create = await api("/api/members", {
    method: "POST",
    body: JSON.stringify({ name: "Người thứ hai", username: "second", pin: SECOND_PIN, role: "ADULT" }),
  });
  ok("Thêm thành viên", create.data.success, create.data.error ?? "");

  const savedCookie = cookie;
  cookie = "";
  const login = await api("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ inviteCode, username: "second", pin: SECOND_PIN }),
  });
  ok("Thành viên mới đăng nhập được", login.data.success, login.data.error ?? "");

  const accounts = await api("/api/accounts");
  ok("Thành viên thấy chung dữ liệu nhà", accounts.data.data?.accounts?.length === 1);

  // Ma trận quyền: thành viên thường không được quản trị nhà.
  const selfMembers = await api("/api/members");
  const secondSelf = selfMembers.data.data?.find((m) => m.username === "second");
  const ownerMember = selfMembers.data.data?.find((m) => m.username === ownerUsername);

  const deniedCreate = await api("/api/members", {
    method: "POST",
    body: JSON.stringify({ name: "Người lạ", role: "ADULT" }),
  });
  ok("Thành viên không thêm được thành viên khác", deniedCreate.status === 403);

  const deniedArchive = await api("/api/members", {
    method: "DELETE",
    body: JSON.stringify({ id: ownerMember?.id, pin: SECOND_PIN }),
  });
  ok("Thành viên không lưu trữ được người khác", deniedArchive.status === 403);

  const deniedInvite = await api("/api/family/invites", {
    method: "POST",
    body: JSON.stringify({ userId: secondSelf?.id, pin: SECOND_PIN }),
  });
  ok("Thành viên không tạo được link mời", deniedInvite.status === 403);

  const deniedExport = await api("/api/family/export", {
    method: "POST",
    body: JSON.stringify({ pin: SECOND_PIN }),
  });
  ok("Thành viên không xuất được dữ liệu nhà", deniedExport.status === 403);

  const promoteSelf = await api("/api/members", {
    method: "PATCH",
    body: JSON.stringify({ id: secondSelf?.id, role: "OWNER" }),
  });
  ok("Không tự nâng vai trò lên chủ nhà", promoteSelf.status === 400, promoteSelf.data.error ?? "");

  const changeOtherPin = await api("/api/members", {
    method: "PATCH",
    body: JSON.stringify({ id: ownerMember?.id, pin: "666666" }),
  });
  ok("Không đặt PIN hộ người khác", changeOtherPin.status === 403, changeOtherPin.data.error ?? "");

  const badCookie = cookie;
  cookie = "";
  const badLogin = await api("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ inviteCode, username: "second", pin: "000000" }),
  });
  ok("Sai PIN bị từ chối", badLogin.status === 401);

  cookie = savedCookie;
  void badCookie;
}

// 11. Lưu trữ thành viên (không xoá cứng)
{
  const members = await api("/api/members");
  const second = members.data.data?.find((m) => m.username === "second");
  const del = await api(`/api/members`, {
    method: "DELETE",
    body: JSON.stringify({ id: second?.id, pin: OWNER_PIN }),
  });
  ok("Lưu trữ thành viên", del.data.success, del.data.error ?? "");
}

// 11b. Tên đăng nhập tự sinh từ tên tiếng Việt
{
  const created = await api("/api/members", {
    method: "POST",
    body: JSON.stringify({ name: "Tuyết Minh", role: "CHILD" }),
  });
  ok(
    "Tự sinh tên đăng nhập bỏ dấu",
    created.data.success && created.data.data?.username === "tuyet_minh",
    created.data.data?.username ?? created.data.error
  );

  const duplicate = await api("/api/members", {
    method: "POST",
    body: JSON.stringify({ name: "Tuyết Minh", role: "CHILD" }),
  });
  ok("Chặn trùng tên đăng nhập", duplicate.status === 400, duplicate.data.error ?? "");

  const short = await api("/api/members", {
    method: "POST",
    body: JSON.stringify({ name: "Đức", username: "x", role: "CHILD" }),
  });
  ok("Chặn tên đăng nhập quá ngắn", short.status === 400, short.data.error ?? "");

  const duc = await api("/api/members", {
    method: "POST",
    body: JSON.stringify({ name: "Đức", role: "CHILD" }),
  });
  ok(
    "Chữ Đ được chuyển thành d",
    duc.data.success && duc.data.data?.username === "duc",
    duc.data.data?.username ?? duc.data.error
  );
  if (duc.data.data?.id) {
    await api(`/api/members`, {
      method: "DELETE",
      body: JSON.stringify({ id: duc.data.data.id, pin: OWNER_PIN }),
    });
  }
  if (created.data.data?.id) {
    await api(`/api/members`, {
      method: "DELETE",
      body: JSON.stringify({ id: created.data.data.id, pin: OWNER_PIN }),
    });
  }
}

// 11c. Lưu trữ thành viên: giữ dữ liệu, dừng dự báo, khôi phục
{
  const ownerCookie = cookie;

  const created = await api("/api/members", {
    method: "POST",
    body: JSON.stringify({ name: "Người rời nhà", username: "leaver", role: "ADULT", pin: "135700" }),
  });
  const leaverId = created.data.data?.id ?? "";
  ok("Tạo thành viên có PIN để thử lưu trữ", created.data.success && Boolean(leaverId));

  const leaverAccount = await api("/api/accounts", {
    method: "POST",
    body: JSON.stringify({
      name: "Ví của người rời",
      owner: "leaver",
      currency: "EUR",
      initialBalance: 50,
    }),
  });
  const leaverAccountId = leaverAccount.data.data?.id ?? "";
  ok("Tạo ví đứng tên thành viên", leaverAccount.data.success && Boolean(leaverAccountId));

  const rule = await api("/api/recurring", {
    method: "POST",
    body: JSON.stringify({
      title: "Khoản của người rời",
      type: "EXPENSE",
      amount: 100,
      currency: "EUR",
      frequency: "MONTHLY",
      dueDay: 15,
      startDate: today,
      payer: "leaver",
      accountId: leaverAccountId,
    }),
  });
  const leaverRuleId = rule.data.data?.id ?? "";
  ok("Tạo khoản định kỳ của thành viên", rule.data.success && Boolean(leaverRuleId));

  const tx = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Giao dịch của người rời",
      type: "EXPENSE",
      amount: 20,
      currency: "EUR",
      accountId: leaverAccountId,
      payer: "leaver",
      status: "COMPLETED",
      actualDate: today,
    }),
  });
  ok("Tạo giao dịch của thành viên", tx.data.success, tx.data.error ?? "");

  const preview = await api(`/api/members?preview=${leaverId}`);
  ok(
    "Xem trước đúng giao dịch, ví và khoản định kỳ",
    preview.data.success &&
      preview.data.data?.transactionCount === 1 &&
      preview.data.data?.accounts?.length === 1 &&
      preview.data.data?.scheduled?.some((s) => s.id === leaverRuleId && s.active),
    JSON.stringify(preview.data.data?.impact30 ?? {})
  );

  const del = await api(`/api/members`, {
    method: "DELETE",
    body: JSON.stringify({ id: leaverId, pin: OWNER_PIN }),
  });
  ok(
    "Lưu trữ thành viên + tạm dừng khoản định kỳ",
    del.data.success && del.data.data?.pausedScheduled === 1,
    del.data.error ?? `paused=${del.data.data?.pausedScheduled}`
  );

  cookie = "";
  const login = await api("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ inviteCode, username: "leaver", pin: "135700" }),
  });
  ok("Thành viên đã lưu trữ không đăng nhập được", login.status === 401);
  cookie = ownerCookie;

  const members = await api("/api/members");
  ok(
    "Thành viên đã lưu trữ rời danh sách hoạt động",
    !members.data.data?.some((m) => m.id === leaverId)
  );
  ok(
    "Thành viên hiện trong danh sách đã lưu trữ",
    members.data.archived?.some((m) => m.id === leaverId)
  );

  const rules = await api("/api/recurring");
  const ruleAfter = rules.data.data?.find((r) => r.id === leaverRuleId);
  ok("Khoản định kỳ không còn trong dự báo", ruleAfter && ruleAfter.active === false);

  const accounts = await api("/api/accounts");
  const accountAfter = accounts.data.data?.accounts?.find((a) => a.id === leaverAccountId);
  ok(
    "Ví vẫn giữ và ghi rõ người đã lưu trữ",
    Boolean(accountAfter) &&
      accountAfter.ownerArchived === true &&
      accountAfter.ownerName === "Người rời nhà",
    accountAfter ? `${accountAfter.ownerName} archived=${accountAfter.ownerArchived}` : "mất ví"
  );

  const txs = await api("/api/transactions");
  ok(
    "Giao dịch cũ vẫn giữ nguyên",
    txs.data.data?.some((t) => t.title === "Giao dịch của người rời")
  );

  const restore = await api("/api/members", {
    method: "PATCH",
    body: JSON.stringify({ id: leaverId, restore: true, pin: OWNER_PIN }),
  });
  ok(
    "Khôi phục thành viên + khoản định kỳ",
    restore.data.success && restore.data.data?.resumedScheduled === 1,
    restore.data.error ?? ""
  );

  const rulesAfterRestore = await api("/api/recurring");
  const restoredRule = rulesAfterRestore.data.data?.find((r) => r.id === leaverRuleId);
  ok("Khoản định kỳ chạy lại sau khôi phục", restoredRule?.active === true);

  const owner = members.data.data?.find((m) => m.username === ownerUsername);
  const self = await api(`/api/members`, {
    method: "DELETE",
    body: JSON.stringify({ id: owner?.id, pin: OWNER_PIN }),
  });
  ok("Không thể tự lưu trữ chính mình", self.status === 400, self.data.error ?? "");
}

// 12. Chuyển tiền giữa hai ví khác tiền tệ
{
  const created = await api("/api/accounts", {
    method: "POST",
    body: JSON.stringify({ name: "Ví VND", currency: "VND", initialBalance: 1000000 }),
  });
  const vndAccountId = created.data.data?.id ?? "";
  ok("Tạo ví VND", created.data.success && Boolean(vndAccountId));

  const transfer = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Chuyển sang ví VND",
      type: "TRANSFER",
      amount: 100,
      currency: "EUR",
      status: "PLANNED",
      expectedDate: addDays(3),
      accountId,
      toAccountId: vndAccountId,
    }),
  });
  ok("Tạo chuyển tiền dự kiến", transfer.data.success, transfer.data.error ?? "");

  const { data } = await api("/api/dashboard");
  const event = data.data?.forecast?.nextEvents?.find((e) => e.label === "Chuyển sang ví VND");
  ok(
    "Dự báo quy đổi đúng số tiền nhận ở ví VND",
    event?.type === "TRANSFER" && event?.toAmountMinor === 2700000,
    `toAmountMinor=${event?.toAmountMinor}`
  );
}

// 13. Sửa giao dịch + nhật ký kiểm toán
{
  const created = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Giao dịch sửa thử",
      type: "EXPENSE",
      amount: 10,
      currency: "EUR",
      accountId,
      status: "COMPLETED",
      actualDate: today,
    }),
  });
  const editableId = created.data.data?.id ?? "";
  ok("Tạo giao dịch để sửa", created.data.success && Boolean(editableId));

  const updated = await api(`/api/transactions/${editableId}`, {
    method: "PUT",
    body: JSON.stringify({
      title: "Giao dịch sửa thử (đã sửa)",
      type: "EXPENSE",
      amount: 12.5,
      currency: "EUR",
      accountId,
      status: "COMPLETED",
      actualDate: today,
    }),
  });
  ok(
    "Sửa giao dịch đổi đúng số tiền",
    updated.data.success && updated.data.data?.amount === 12.5,
    `amount=${updated.data.data?.amount}`
  );

  const audit = await api(`/api/transactions/${editableId}/audit`);
  const notes = (audit.data.data ?? []).map((a) => a.note).join(" | ");
  ok(
    "Nhật ký có lần tạo và lần sửa",
    (audit.data.data?.length ?? 0) >= 2 && /Số tiền/.test(notes),
    notes
  );

  const del = await api(`/api/transactions/${editableId}`, { method: "DELETE" });
  ok("Lưu trữ giao dịch", del.data.success, del.data.error ?? "");

  const list = await api("/api/transactions");
  ok("Giao dịch đã lưu trữ không còn trong sổ", !list.data.data?.some((t) => t.id === editableId));

  const audit2 = await api(`/api/transactions/${editableId}/audit`);
  ok("Nhật ký ghi nhận lưu trữ", (audit2.data.data ?? []).some((a) => a.action === "ARCHIVE"));
}

// 14. Trả một phần một kỳ định kỳ (814/1014) rồi trả nốt phần còn lại
let partialScheduledId = "";
{
  const created = await api("/api/recurring", {
    method: "POST",
    body: JSON.stringify({
      title: "Tiền nhà trả một phần",
      type: "EXPENSE",
      amount: 1014,
      currency: "EUR",
      frequency: "MONTHLY",
      dueDay: 2,
      startDate: addDays(-10),
      accountId,
      shiftToBusinessDay: true,
    }),
  });
  partialScheduledId = created.data.data?.id ?? "";
  ok("Tạo khoản định kỳ 1014 EUR", created.data.success && Boolean(partialScheduledId));

  const before = await api("/api/dashboard");
  const event = before.data.data?.forecast?.nextEvents?.find(
    (e) => e.scheduledItemId === partialScheduledId
  );
  ok("Có kỳ để trả một phần", Boolean(event), event?.occurrenceDate);

  if (event) {
    // Hẹn trả phần còn lại sau kỳ hiện tại 7 ngày (cùng thứ, tránh cuối tuần).
    const deferDate = addDaysToISO(event.date, 7);
    const partial = await api("/api/transactions", {
      method: "POST",
      body: JSON.stringify({
        title: event.label,
        type: "EXPENSE",
        amount: 814,
        currency: "EUR",
        accountId,
        recurringRuleId: partialScheduledId,
        occurrenceDate: event.occurrenceDate,
        expectedDate: event.occurrenceDate,
        status: "COMPLETED",
        actualDate: today,
        deferredDate: deferDate,
      }),
    });
    ok("Ghi nhận trả một phần 814/1014", partial.data.success, partial.data.error ?? "");

    const mid = await api("/api/dashboard");
    const rest = mid.data.data?.forecast?.nextEvents?.find(
      (e) => e.scheduledItemId === partialScheduledId && e.occurrenceDate === event.occurrenceDate
    );
    ok(
      "Dự báo còn lại 200 EUR và dời sang ngày hẹn",
      rest?.amountMinor === 20000 && rest?.date === deferDate,
      `amountMinor=${rest?.amountMinor}, date=${rest?.date}`
    );
    ok(
      "Dự báo hiển thị tổng 1014 / đã trả 814",
      rest?.totalMinor === 101400 && rest?.paidMinor === 81400,
      `total=${rest?.totalMinor}, paid=${rest?.paidMinor}`
    );

    const states = await api(`/api/recurring/${partialScheduledId}/occurrences`);
    const state = states.data.data?.find((s) => s.occurrenceDate === event.occurrenceDate);
    ok(
      "API các kỳ báo đúng trạng thái trả một phần",
      state?.status === "PARTIAL" && state?.remainingMinor === 20000,
      `status=${state?.status}, remaining=${state?.remainingMinor}`
    );

    const over = await api("/api/transactions", {
      method: "POST",
      body: JSON.stringify({
        title: event.label,
        type: "EXPENSE",
        amount: 300,
        currency: "EUR",
        accountId,
        recurringRuleId: partialScheduledId,
        occurrenceDate: event.occurrenceDate,
        expectedDate: event.occurrenceDate,
        status: "COMPLETED",
        actualDate: today,
      }),
    });
    ok("Chặn trả vượt phần còn lại", !over.data.success && over.status === 400, over.data.error ?? "");

    const partialId = partial.data.data?.id ?? "";
    const editOver = await api(`/api/transactions/${partialId}`, {
      method: "PUT",
      body: JSON.stringify({
        title: event.label,
        type: "EXPENSE",
        amount: 1200,
        currency: "EUR",
        accountId,
        status: "COMPLETED",
        actualDate: today,
      }),
    });
    ok(
      "Sửa khoản đã trả vượt giá trị kỳ bị chặn",
      !editOver.data.success && editOver.status === 400,
      editOver.data.error ?? ""
    );

    const finish = await api("/api/transactions", {
      method: "POST",
      body: JSON.stringify({
        title: event.label,
        type: "EXPENSE",
        amount: 200,
        currency: "EUR",
        accountId,
        recurringRuleId: partialScheduledId,
        occurrenceDate: event.occurrenceDate,
        expectedDate: event.occurrenceDate,
        status: "COMPLETED",
        actualDate: today,
      }),
    });
    ok("Ghi nhận trả nốt 200 EUR", finish.data.success, finish.data.error ?? "");

    const after = await api("/api/dashboard");
    const gone = after.data.data?.forecast?.nextEvents?.find(
      (e) => e.scheduledItemId === partialScheduledId && e.occurrenceDate === event.occurrenceDate
    );
    ok("Kỳ đã trả đủ không còn trong dự báo", !gone);
  }
}

// 15. Bỏ một kỳ của khoản định kỳ
{
  const before = await api("/api/dashboard");
  const event = before.data.data?.forecast?.nextEvents?.find((e) => e.scheduledItemId === scheduledId);
  if (event) {
    const skip = await api(`/api/recurring/${scheduledId}/skip`, {
      method: "POST",
      body: JSON.stringify({ occurrenceDate: event.occurrenceDate }),
    });
    ok("Bỏ kỳ định kỳ", skip.data.success, skip.data.error ?? "");

    const after = await api("/api/dashboard");
    const stillThere = after.data.data?.forecast?.nextEvents?.find(
      (e) => e.id === event.id || (e.scheduledItemId === scheduledId && e.occurrenceDate === event.occurrenceDate)
    );
    ok("Kỳ đã bỏ không còn trong dự báo", !stillThere);
  } else {
    ok("Tìm được kỳ định kỳ để bỏ", false);
  }
}

// 15b. Chi tiết hóa đơn đi chợ (bill)
// Fixture đúng mục 8 của spec: 11 món, tổng 26,68 € (2668 minor unit).
const receiptFixtureItems = [
  { rawName: "CHILI NUTS", quantity: null, unit: null, unitPriceMinor: null, amountMinor: 279 },
  { rawName: "XTRA VEHNÄPAAHTO 500G", quantity: null, unit: null, unitPriceMinor: null, amountMinor: 98 },
  { rawName: "KLEMENTIINI", quantity: 0.788, unit: "kg", unitPriceMinor: 79, amountMinor: 62 },
  { rawName: "BANAANI CHIQUITA", quantity: 1.434, unit: "kg", unitPriceMinor: 151, amountMinor: 217 },
  { rawName: "ORIGINAL PIPARKAKKU", quantity: 2, unit: "kpl", unitPriceMinor: 265, amountMinor: 530 },
  { rawName: "OMENA RED DELICIOUS", quantity: 0.697, unit: "kg", unitPriceMinor: 79, amountMinor: 55 },
  { rawName: "ISOT VAPAAN KANAN MUNAT L15", quantity: null, unit: null, unitPriceMinor: null, amountMinor: 435 },
  { rawName: "KM YLEISPERUNA 2KG", quantity: null, unit: null, unitPriceMinor: null, amountMinor: 127 },
  { rawName: "PERSIMON", quantity: 1.14, unit: "kg", unitPriceMinor: 239, amountMinor: 273 },
  { rawName: "TÄYSMAITO LAKTOOSITON UHT", quantity: 2, unit: "kpl", unitPriceMinor: 199, amountMinor: 398 },
  { rawName: "KAURAJUOMA IKAFFE", quantity: null, unit: null, unitPriceMinor: null, amountMinor: 194 },
];
let billTxId = "";
let billProductId = "";
let secondBillTxId = "";
let mismatchBillTxId = "";
{
  const created = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Đi chợ smoke test",
      type: "EXPENSE",
      amount: 26.68,
      currency: "EUR",
      accountId,
      status: "COMPLETED",
      actualDate: today,
    }),
  });
  billTxId = created.data.data?.id ?? "";
  ok(
    "Bill: tạo giao dịch chi đã hoàn thành",
    created.data.success && Boolean(billTxId),
    created.data.error ?? ""
  );

  const before = await api(`/api/transactions/${billTxId}/receipt`);
  ok("Bill: giao dịch chưa có chi tiết trả null", before.data.success && before.data.data === null);

  const saved = await api(`/api/transactions/${billTxId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({
      storeName: "PRISMA TUUSULA",
      receiptDate: today,
      currency: "EUR",
      sourceType: "MANUAL",
      items: receiptFixtureItems,
    }),
  });
  ok(
    "Bill: lưu 11 món, tổng 26,68 €",
    saved.data.success &&
      saved.data.data?.items?.length === 11 &&
      saved.data.data?.totalMinor === 2668,
    saved.data.error ?? `total=${saved.data.data?.totalMinor}`
  );
  billProductId =
    saved.data.data?.items?.find((item) => item.rawName === "BANAANI CHIQUITA")?.productId ?? "";

  const list = await api("/api/transactions");
  const row = list.data.data?.find((t) => t.id === billTxId);
  ok(
    "Bill: dòng giao dịch hiện 11 món và giữ nguyên số tiền",
    row?.receipt?.itemCount === 11 &&
      row?.receipt?.totalMinor === 2668 &&
      row?.amountMinor === 2668,
    JSON.stringify(row?.receipt ?? null)
  );

  const stats = await api(`/api/products/stats?from=${today}&to=${today}`);
  const banana = stats.data.data?.products?.find((p) => p.name === "BANAANI CHIQUITA");
  ok(
    "Bill: Món đã mua có BANAANI CHIQUITA 2,17 €",
    stats.data.success &&
      banana?.totalMinor === 217 &&
      banana?.purchaseCount === 1 &&
      banana?.purchases?.[0]?.receiptId === saved.data.data?.id,
    `total=${banana?.totalMinor ?? "?"}`
  );
  ok(
    "Bill: tổng món và tổng chi đi chợ cùng kỳ",
    stats.data.data?.totals?.items?.find((t) => t.currency === "EUR")?.totalMinor === 2668 &&
      stats.data.data?.totals?.transactions?.find((t) => t.currency === "EUR")?.totalMinor === 2668
  );

  const editedItems = receiptFixtureItems.map((item) =>
    item.rawName === "CHILI NUTS" ? { ...item, amountMinor: 299 } : item
  );
  const edited = await api(`/api/transactions/${billTxId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({
      storeName: "PRISMA TUUSULA",
      receiptDate: today,
      currency: "EUR",
      sourceType: "MANUAL",
      items: editedItems,
    }),
  });
  ok(
    "Bill: sửa một món, tổng cập nhật ngay",
    edited.data.success && edited.data.data?.totalMinor === 2688,
    `total=${edited.data.data?.totalMinor}`
  );

  const afterEdit = await api("/api/transactions");
  const afterEditRow = afterEdit.data.data?.find((t) => t.id === billTxId);
  ok(
    "Bill: số tiền giao dịch không đổi sau khi sửa bill",
    afterEditRow?.amountMinor === 2668 && afterEditRow?.receipt?.totalMinor === 2688
  );
}

// 15c. Bill thứ hai cùng món + đổi tên Product
{
  const created = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Đi chợ smoke test 2",
      type: "EXPENSE",
      amount: 2.17,
      currency: "EUR",
      accountId,
      status: "COMPLETED",
      actualDate: today,
    }),
  });
  secondBillTxId = created.data.data?.id ?? "";
  const saved = await api(`/api/transactions/${secondBillTxId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({
      receiptDate: today,
      currency: "EUR",
      sourceType: "MANUAL",
      items: [
        { rawName: "BANAANI CHIQUITA", quantity: 1.434, unit: "kg", unitPriceMinor: 151, amountMinor: 217 },
      ],
    }),
  });
  ok("Bill: lưu bill thứ hai cùng món", saved.data.success, saved.data.error ?? "");

  const stats = await api(`/api/products/stats?from=${today}&to=${today}`);
  const banana = stats.data.data?.products?.find((p) => p.name === "BANAANI CHIQUITA");
  ok(
    "Bill: món mua 2 lần được cộng dồn",
    banana?.totalMinor === 434 && banana?.purchaseCount === 2 && banana?.purchases?.length === 2,
    `total=${banana?.totalMinor ?? "?"} count=${banana?.purchaseCount ?? "?"}`
  );

  if (billProductId) {
    const renamed = await api(`/api/products/${billProductId}`, {
      method: "PATCH",
      body: JSON.stringify({ name: "Chuối Chiquita" }),
    });
    ok(
      "Bill: đổi tên hiển thị Product",
      renamed.data.success && renamed.data.data?.name === "Chuối Chiquita",
      renamed.data.error ?? ""
    );

    const stats2 = await api(`/api/products/stats?from=${today}&to=${today}`);
    const renamedBanana = stats2.data.data?.products?.find((p) => p.productId === billProductId);
    ok(
      "Bill: các lần mua cũ đi theo tên mới",
      renamedBanana?.name === "Chuối Chiquita" && renamedBanana?.totalMinor === 434,
      `${renamedBanana?.name ?? "?"} ${renamedBanana?.totalMinor ?? "?"}`
    );
  } else {
    ok("Bill: tìm được Product của BANAANI CHIQUITA", false);
  }
}

// 15d. Cảnh báo bill trùng + xóa chi tiết bill
{
  const created = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Đi chợ trùng bill",
      type: "EXPENSE",
      amount: 2.17,
      currency: "EUR",
      accountId,
      status: "COMPLETED",
      actualDate: today,
    }),
  });
  const duplicateTxId = created.data.data?.id ?? "";
  const payload = {
    receiptDate: today,
    currency: "EUR",
    sourceType: "MANUAL",
    items: [
      { rawName: "BANAANI CHIQUITA", quantity: 1.434, unit: "kg", unitPriceMinor: 151, amountMinor: 217 },
    ],
  };

  const dup = await api(`/api/transactions/${duplicateTxId}/receipt`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  ok(
    "Bill: cảnh báo bill trùng (409 + duplicateOf)",
    dup.status === 409 && dup.data.code === "DUPLICATE_RECEIPT" && Boolean(dup.data.duplicateOf),
    dup.data.error ?? ""
  );

  const confirmed = await api(`/api/transactions/${duplicateTxId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({ ...payload, confirmDuplicate: true }),
  });
  ok("Bill: xác nhận vẫn lưu bill trùng", confirmed.data.success, confirmed.data.error ?? "");

  const del = await api(`/api/transactions/${duplicateTxId}/receipt`, { method: "DELETE" });
  ok("Bill: xóa chi tiết bill", del.data.success, del.data.error ?? "");

  const after = await api(`/api/transactions/${duplicateTxId}/receipt`);
  ok("Bill: xóa bill trả null", after.data.success && after.data.data === null);

  const list = await api("/api/transactions");
  ok(
    "Bill: giao dịch vẫn còn sau khi xóa bill",
    list.data.data?.some(
      (t) => t.id === duplicateTxId && t.amountMinor === 217 && !t.receipt
    )
  );
}

// 15e. Lệch tổng vẫn lưu, dòng giảm giá âm, giới hạn máy chủ
{
  const created = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Đi chợ lệch bill",
      type: "EXPENSE",
      amount: 20,
      currency: "EUR",
      accountId,
      status: "COMPLETED",
      actualDate: today,
    }),
  });
  mismatchBillTxId = created.data.data?.id ?? "";

  const saved = await api(`/api/transactions/${mismatchBillTxId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({
      receiptDate: today,
      currency: "EUR",
      sourceType: "MANUAL",
      items: receiptFixtureItems,
    }),
  });
  ok(
    "Bill: lệch tổng vẫn lưu được, giao dịch không đổi",
    saved.data.success && saved.data.data?.totalMinor === 2668,
    saved.data.error ?? ""
  );

  const withDiscount = [
    ...receiptFixtureItems,
    { rawName: "GIẢM GIÁ", quantity: null, unit: null, unitPriceMinor: null, amountMinor: -100 },
  ];
  const discount = await api(`/api/transactions/${mismatchBillTxId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({
      receiptDate: today,
      currency: "EUR",
      sourceType: "MANUAL",
      items: withDiscount,
    }),
  });
  ok(
    "Bill: nhận dòng giảm giá thành tiền âm",
    discount.data.success &&
      discount.data.data?.totalMinor === 2568 &&
      discount.data.data?.items?.some((item) => item.amountMinor === -100),
    `total=${discount.data.data?.totalMinor}`
  );

  const income = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Thu không có bill",
      type: "INCOME",
      amount: 100,
      currency: "EUR",
      accountId,
      status: "COMPLETED",
      actualDate: today,
    }),
  });
  const incomeId = income.data.data?.id ?? "";
  const incomePut = await api(`/api/transactions/${incomeId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({ currency: "EUR", items: receiptFixtureItems }),
  });
  ok("Bill: giao dịch thu bị chặn", incomePut.status === 400, incomePut.data.error ?? "");
  await api(`/api/transactions/${incomeId}`, { method: "DELETE" });

  const planned = await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      title: "Chi dự kiến không có bill",
      type: "EXPENSE",
      amount: 10,
      currency: "EUR",
      accountId,
      status: "PLANNED",
      expectedDate: addDays(3),
    }),
  });
  const plannedId = planned.data.data?.id ?? "";
  const plannedPut = await api(`/api/transactions/${plannedId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({ currency: "EUR", items: receiptFixtureItems }),
  });
  ok("Bill: giao dịch chi dự kiến bị chặn", plannedPut.status === 400, plannedPut.data.error ?? "");
  await api(`/api/transactions/${plannedId}`, { method: "DELETE" });

  const tooMany = await api(`/api/transactions/${billTxId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({
      currency: "EUR",
      items: Array.from({ length: 201 }, (_, i) => ({ rawName: `Món ${i + 1}`, amountMinor: 1 })),
    }),
  });
  ok("Bill: chặn quá 200 món", tooMany.status === 400, tooMany.data.error ?? "");

  const longName = await api(`/api/transactions/${billTxId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({
      currency: "EUR",
      items: [{ rawName: "A".repeat(121), amountMinor: 100 }],
    }),
  });
  ok("Bill: chặn tên món quá 120 ký tự", longName.status === 400, longName.data.error ?? "");

  const tooBig = await api(`/api/transactions/${billTxId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({
      currency: "EUR",
      items: [{ rawName: "Món to", amountMinor: 1000001 }],
    }),
  });
  ok("Bill: chặn thành tiền ngoài ±1.000.000 minor", tooBig.status === 400, tooBig.data.error ?? "");

  const badQuantity = await api(`/api/transactions/${billTxId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({
      currency: "EUR",
      items: [{ rawName: "Món", quantity: 10001, amountMinor: 100 }],
    }),
  });
  ok("Bill: chặn số lượng > 10.000", badQuantity.status === 400, badQuantity.data.error ?? "");

  const negativeQuantity = await api(`/api/transactions/${billTxId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({
      currency: "EUR",
      items: [{ rawName: "Món", quantity: -1, amountMinor: 100 }],
    }),
  });
  ok("Bill: chặn số lượng âm", negativeQuantity.status === 400, negativeQuantity.data.error ?? "");

  const empty = await api(`/api/transactions/${billTxId}/receipt`, {
    method: "PUT",
    body: JSON.stringify({ currency: "EUR", items: [] }),
  });
  ok("Bill: chặn bill rỗng", empty.status === 400, empty.data.error ?? "");

  const missing = await api("/api/transactions/khong-ton-tai/receipt");
  ok("Bill: giao dịch không tồn tại trả 404", missing.status === 404);

  const intact = await api(`/api/transactions/${billTxId}/receipt`);
  ok(
    "Bill: dữ liệu cũ còn nguyên sau các yêu cầu lỗi",
    intact.data.success &&
      intact.data.data?.items?.length === 11 &&
      intact.data.data?.totalMinor === 2688
  );

  const mismatchList = await api("/api/transactions");
  const mismatchRow = mismatchList.data.data?.find((t) => t.id === mismatchBillTxId);
  ok(
    "Bill: lưu bill lệch không đổi số tiền giao dịch",
    mismatchRow?.amountMinor === 2000 && mismatchRow?.receipt?.totalMinor === 2568
  );
}

// 16. Xuất dữ liệu (GDPR) — POST + nhập lại PIN
{
  const res = await fetch(`${BASE}/api/family/export`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify({ pin: OWNER_PIN }),
  });
  const type = res.headers.get("content-type") ?? "";
  const disposition = res.headers.get("content-disposition") ?? "";
  const data = type.includes("json") ? await res.json() : {};
  ok(
    "Xuất dữ liệu JSON có tệp đính kèm",
    res.status === 200 && disposition.includes("attachment") && disposition.includes(".json"),
    disposition
  );
  ok(
    "Bản xuất có đủ dữ liệu nhà và không lộ PIN",
    data.format === "thuchi-export" &&
      Array.isArray(data.transactions) &&
      data.transactions.length >= 2 &&
      !JSON.stringify(data).includes("pinHash")
  );
  ok(
    "Bản xuất có chi tiết bill, món và Product",
    Array.isArray(data.receipts) &&
      data.receipts.length >= 2 &&
      Array.isArray(data.receiptItems) &&
      data.receiptItems.length >= 12 &&
      Array.isArray(data.products) &&
      data.products.length >= 1,
    `${data.receipts?.length ?? 0} bill, ${data.receiptItems?.length ?? 0} món, ${data.products?.length ?? 0} product`
  );
}

// 16b. Link mời dùng một lần + thiết bị tin cậy
{
  const ownerCookie = cookie;

  const created = await api("/api/members", {
    method: "POST",
    body: JSON.stringify({ name: "Người được mời", username: "invited", role: "ADULT" }),
  });
  const invitedId = created.data.data?.id ?? "";
  ok(
    "Tạo thành viên chưa cần PIN",
    created.data.success && Boolean(invitedId),
    created.data.error ?? ""
  );

  const invite = await api("/api/family/invites", {
    method: "POST",
    body: JSON.stringify({ userId: invitedId, pin: OWNER_PIN }),
  });
  const inviteUrl = invite.data.data?.url ?? "";
  const token = inviteUrl.split("/join/")[1] ?? "";
  ok("Tạo link mời dùng một lần", invite.data.success && token.length > 20);
  ok(
    "Link mời dùng đúng địa chỉ đang mở",
    inviteUrl.startsWith(BASE),
    inviteUrl.replace(token, `${token.slice(0, 8)}…`)
  );

  const preview = await api(`/api/join/${token}`, {}, false);
  ok(
    "Xem trước link mời",
    preview.data.success && preview.data.data?.memberName === "Người được mời",
    preview.data.error ?? ""
  );

  cookie = "";
  const join = await api(
    `/api/join/${token}`,
    { method: "POST", body: JSON.stringify({ pin: "246800" }) },
    false
  );
  ok(
    "Mở link, đặt PIN và vào nhà",
    join.data.success && join.data.data?.username === "invited",
    join.data.error ?? ""
  );

  const deviceOnly = join.setCookie.find((c) => c.startsWith("thuchi_device="))?.split(";")[0] ?? "";
  ok("Thiết bị sau khi vào được ghi nhớ", Boolean(deviceOnly));

  cookie = "";
  const oneTap = await api("/api/auth/me", { headers: { Cookie: deviceOnly } }, false);
  ok(
    "1 chạm: chỉ cookie thiết bị vẫn vào được",
    oneTap.data.success && oneTap.data.data?.username === "invited"
  );

  const reuse = await api(`/api/join/${token}`, {}, false);
  ok("Link mời đã dùng bị từ chối", reuse.status === 410);

  // Link đặt lại PIN: chủ nhà tạo, người nhận tự đặt PIN mới, thiết bị cũ bị thu hồi.
  cookie = ownerCookie;
  const reset = await api("/api/members/reset-pin", {
    method: "POST",
    body: JSON.stringify({ id: invitedId, pin: OWNER_PIN }),
  });
  const resetToken = (reset.data.data?.url ?? "").split("/join/")[1] ?? "";
  ok(
    "Chủ nhà tạo được link đặt lại PIN",
    reset.data.success && resetToken.length > 20,
    reset.data.error ?? ""
  );

  const resetPreview = await api(`/api/join/${resetToken}`, {}, false);
  ok(
    "Link đặt lại PIN có mục đích RESET",
    resetPreview.data.success && resetPreview.data.data?.purpose === "RESET"
  );

  cookie = "";
  const resetJoin = await api(
    `/api/join/${resetToken}`,
    { method: "POST", body: JSON.stringify({ pin: "135790" }) },
    false
  );
  ok(
    "Link đặt lại PIN đặt được PIN mới và vào nhà",
    resetJoin.data.success && resetJoin.data.data?.username === "invited",
    resetJoin.data.error ?? ""
  );

  cookie = "";
  const oldPinLogin = await api(
    "/api/auth/login",
    { method: "POST", body: JSON.stringify({ inviteCode, username: "invited", pin: "246800" }) },
    false
  );
  ok("PIN cũ không dùng được sau khi đặt lại", oldPinLogin.status === 401);

  cookie = "";
  const newPinLogin = await api(
    "/api/auth/login",
    { method: "POST", body: JSON.stringify({ inviteCode, username: "invited", pin: "135790" }) },
    false
  );
  ok("PIN mới đăng nhập được", newPinLogin.data.success, newPinLogin.data.error ?? "");

  cookie = "";
  const noRememberLogin = await api(
    "/api/auth/login",
    {
      method: "POST",
      body: JSON.stringify({ inviteCode, username: ownerUsername, pin: OWNER_PIN }),
    },
    false
  );
  ok(
    "Đăng nhập mặc định không ghi nhớ thiết bị",
    noRememberLogin.data.success &&
      !noRememberLogin.setCookie.some((c) => /^thuchi_device=[^;]+/.test(c)),
    `${noRememberLogin.setCookie.length} cookie`
  );

  cookie = ownerCookie;
  const ownerLogin = await api("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      inviteCode,
      username: ownerUsername,
      pin: OWNER_PIN,
      rememberDevice: true,
    }),
  });
  ok("Chủ nhà đăng nhập lại trên thiết bị", ownerLogin.data.success, ownerLogin.data.error ?? "");

  const devices = await api("/api/auth/devices");
  ok(
    "Danh sách thiết bị có máy hiện tại",
    devices.data.success && devices.data.data?.some((d) => d.current),
    `${devices.data.data?.length ?? 0} thiết bị`
  );

  const inviteeDevice = devices.data.data?.find((d) => d.user?.username === "invited");
  ok("Thiết bị của người được mời cũng hiện", Boolean(inviteeDevice));

  if (inviteeDevice) {
    const revoke = await api(`/api/auth/devices?id=${inviteeDevice.id}`, { method: "DELETE" });
    ok("Thu hồi thiết bị người được mời", revoke.data.success, revoke.data.error ?? "");

    const after = await api("/api/auth/devices");
    ok(
      "Thiết bị đã thu hồi biến mất khỏi danh sách",
      !after.data.data?.some((d) => d.id === inviteeDevice.id)
    );
  }

  const archived = await api(`/api/members`, {
    method: "DELETE",
    body: JSON.stringify({ id: invitedId, pin: OWNER_PIN }),
  });
  ok("Lưu trữ thành viên được mời", archived.data.success, archived.data.error ?? "");
}

// 17. Xoá vĩnh viễn dữ liệu nhà (phải gõ đúng tên)
{
  const wrong = await api("/api/family", {
    method: "DELETE",
    body: JSON.stringify({ confirmName: "sai ten", pin: OWNER_PIN }),
  });
  ok("Xoá nhà với tên sai bị chặn", wrong.status === 400 && !wrong.data.success);

  const right = await api("/api/family", {
    method: "DELETE",
    body: JSON.stringify({ confirmName: "Gia đình Smoke Test", pin: OWNER_PIN }),
  });
  ok("Xoá nhà đúng tên thành công", right.data.success, right.data.error ?? "");

  const after = await api("/api/auth/me");
  ok("Sau khi xoá nhà, phiên đăng nhập bị huỷ", after.data.success && after.data.data === null);
}

console.log("\n" + (results.every((r) => r.pass) ? "TẤT CẢ ĐỀU ĐẠT" : "CÓ KIỂM THỬ THẤT BẠI"));
console.log(`FAMILY_ID=${familyId}`);
