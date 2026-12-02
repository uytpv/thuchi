import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

    const existingTx = await prisma.transaction.findUnique({
      where: { id },
    });

    if (!existingTx) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy giao dịch" },
        { status: 404 }
      );
    }

    const {
      title,
      type,
      amount,
      currency,
      payer,
      beneficiary,
      expectedDate,
      actualDate,
      status,
      accountId,
      categoryId,
      notes,
      iban,
      viite,
      virtualBarcode,
    } = body;

    const setting = (await prisma.setting.findFirst()) || { eurVndRate: 27000 };
    const parsedAmount = amount !== undefined ? parseFloat(amount) : existingTx.amount;
    const curr = currency || existingTx.currency;
    const amountInEur = curr === "VND" ? parsedAmount / setting.eurVndRate : parsedAmount;

    // Kiểm tra thay đổi trạng thái hoàn thành để cập nhật số dư
    const isNowCompleted = status === "COMPLETED" && existingTx.status !== "COMPLETED";
    const isNowUncompleted = status !== "COMPLETED" && existingTx.status === "COMPLETED";

    const updated = await prisma.transaction.update({
      where: { id },
      data: {
        title: title ?? existingTx.title,
        type: type ?? existingTx.type,
        amount: parsedAmount,
        currency: curr,
        amountInEur,
        payer: payer ?? existingTx.payer,
        beneficiary: beneficiary ?? existingTx.beneficiary,
        expectedDate: expectedDate ? new Date(expectedDate) : existingTx.expectedDate,
        actualDate: actualDate
          ? /^\d{4}-\d{2}-\d{2}$/.test(String(actualDate).slice(0, 10)) && String(actualDate).length <= 10
            ? new Date(`${String(actualDate).slice(0, 10)}T12:00:00`)
            : new Date(actualDate)
          : isNowCompleted
          ? new Date()
          : existingTx.actualDate,
        status: status ?? existingTx.status,
        accountId: accountId !== undefined ? accountId : existingTx.accountId,
        categoryId: categoryId !== undefined ? categoryId : existingTx.categoryId,
        notes: notes !== undefined ? notes : existingTx.notes,
        iban: iban !== undefined ? iban : existingTx.iban,
        viite: viite !== undefined ? viite : existingTx.viite,
        virtualBarcode: virtualBarcode !== undefined ? virtualBarcode : existingTx.virtualBarcode,
      },
      include: {
        account: true,
        category: true,
      },
    });

    // Cập nhật số dư tài khoản tương ứng
    const targetAccountId = updated.accountId;
    if (targetAccountId) {
      if (isNowCompleted) {
        const delta = updated.type === "INCOME" ? updated.amount : -updated.amount;
        await prisma.account.update({
          where: { id: targetAccountId },
          data: { currentBalance: { increment: delta } },
        });
      } else if (isNowUncompleted) {
        const rollbackDelta = existingTx.type === "INCOME" ? -existingTx.amount : existingTx.amount;
        await prisma.account.update({
          where: { id: existingTx.accountId || targetAccountId },
          data: { currentBalance: { increment: rollbackDelta } },
        });
      }
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update transaction error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi cập nhật giao dịch" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;

    const existingTx = await prisma.transaction.findUnique({
      where: { id },
    });

    if (!existingTx) {
      return NextResponse.json(
        { success: false, error: "Không tìm thấy giao dịch" },
        { status: 404 }
      );
    }

    // Nếu đã completed, rollback số dư tài khoản
    if (existingTx.status === "COMPLETED" && existingTx.accountId) {
      const rollbackDelta = existingTx.type === "INCOME" ? -existingTx.amount : existingTx.amount;
      await prisma.account.update({
        where: { id: existingTx.accountId },
        data: { currentBalance: { increment: rollbackDelta } },
      });
    }

    await prisma.transaction.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: "Đã xóa giao dịch thành công" });
  } catch (error) {
    console.error("Delete transaction error:", error);
    return NextResponse.json(
      { success: false, error: "Lỗi xóa giao dịch" },
      { status: 500 }
    );
  }
}
