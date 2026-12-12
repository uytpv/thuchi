// Nhật ký thao tác nhạy cảm trong nhà. Không bao giờ ghi PIN, token hay mật khẩu.

import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export type FamilyAuditAction =
  | "PIN_CHANGE"
  | "PIN_RESET"
  | "INVITE"
  | "MEMBER_CREATE"
  | "MEMBER_UPDATE"
  | "MEMBER_ARCHIVE"
  | "MEMBER_RESTORE"
  | "EXPORT"
  | "FAMILY_DELETE"
  | "SETTINGS_UPDATE";

export async function writeFamilyAudit(input: {
  familyId: string;
  actorId?: string | null;
  action: FamilyAuditAction;
  targetType?: string | null;
  targetId?: string | null;
  detail?: Prisma.InputJsonValue | null;
}): Promise<void> {
  try {
    await prisma.familyAudit.create({
      data: {
        familyId: input.familyId,
        actorId: input.actorId ?? null,
        action: input.action,
        targetType: input.targetType ?? null,
        targetId: input.targetId ?? null,
        detail: input.detail ?? undefined,
      },
    });
  } catch (error) {
    // Nhật ký lỗi không được làm hỏng thao tác chính, nhưng phải thấy trong log.
    console.error("Family audit failed:", error);
  }
}
