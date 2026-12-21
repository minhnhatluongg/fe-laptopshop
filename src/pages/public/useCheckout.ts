import { useRef, useState } from "react";
import { isAxiosError } from "axios";
import type { Order } from "@/api/types";
import { getApiErrorMessage } from "@/utils/apiError";

interface CommerceError {
  errorCode?: string;
  context?: { available?: number; productId?: number };
}

export function commerceError(error: unknown) {
  const data = isAxiosError<CommerceError>(error) ? error.response?.data : undefined;
  const code = data?.errorCode;
  const available = data?.context?.available;
  const refresh = code === "OUT_OF_STOCK" || code === "NotPurchasable";
  const product = data?.context?.productId ? "Sản phẩm #" + data.context.productId : "Sản phẩm";
  const message = code === "OUT_OF_STOCK" && available != null
    ? product + (available > 0 ? " chỉ còn " + available + " sản phẩm." : " đã hết hàng.") + " Vui lòng cập nhật giỏ hàng."
    : getApiErrorMessage(error, code === "NotPurchasable" ? "Sản phẩm không còn bán. Vui lòng cập nhật giỏ hàng." :
      "Chưa thể xác nhận đơn hàng. Vui lòng thử lại.");
  return { code, refresh, message };
}

export function useCheckout() {
  const [placing, setPlacing] = useState(false);
  const inFlight = useRef(false);
  const attempt = useRef<{ snapshot: string; key: string } | null>(null);

  async function submit<T>(send: (body: T, key: string) => Promise<Order>, body: T, cart?: unknown) {
    if (inFlight.current) return;
    const snapshot = JSON.stringify([body, cart]);
    // A timeout may happen after the server commits. Keep the key for the same request.
    if (attempt.current?.snapshot !== snapshot) {
      attempt.current = { snapshot, key: crypto.randomUUID() };
    }
    const { key } = attempt.current;
    inFlight.current = true;
    setPlacing(true);
    try {
      const result = await send(body, key).catch(error => {
        if (commerceError(error).code === "DEADLOCK") return send(body, key);
        throw error;
      });
      attempt.current = null;
      return result;
    } finally {
      inFlight.current = false;
      setPlacing(false);
    }
  }

  return { placing, submit };
}
