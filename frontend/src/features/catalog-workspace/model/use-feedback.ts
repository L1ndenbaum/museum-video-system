import { useCallback, useEffect, useState } from "react";
import type { ToastState, ToastTone } from "./contracts";
export function useFeedback() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const notify = useCallback(
    (message: string, tone: ToastTone = "success") => setToast({ id: Date.now(), message, tone }),
    [],
  );
  const dismissToast = useCallback(() => setToast(null), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  return { toast, notify, dismissToast };
}
