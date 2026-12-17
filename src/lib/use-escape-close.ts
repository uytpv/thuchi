"use client";

import { useEffect, useRef } from "react";

/**
 * Đóng lớp phủ khi người dùng bấm Esc.
 * Tách listener qua ref để không phải gắn/gỡ mỗi lần component render lại.
 * Khi `disabled` (ví dụ đang lưu) thì bỏ qua Esc, giống như nút ×.
 */
export function useEscapeClose(active: boolean, onEscape: () => void, disabled = false) {
  const handlerRef = useRef(onEscape);

  useEffect(() => {
    handlerRef.current = onEscape;
  });

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (disabled) return;
      handlerRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, disabled]);
}
