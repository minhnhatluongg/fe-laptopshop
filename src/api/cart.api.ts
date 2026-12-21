import { apiClient, API_V1, unwrap } from "./client";
import type {
  ApiResponse,
  CartItem,
  CartSummary,
  ShoppingCart,
} from "./types";

const BASE = `${API_V1}/ShoppingCart`;

type CartLine = Pick<CartItem, "productId" | "variantId" | "quantity">;
export interface MergeIssue {
  productId: number;
  variantId?: number | null;
  requestedQuantity: number;
  acceptedQuantity: number;
  reason: string;
}
type MergeResult = { cart: ShoppingCart; issues: MergeIssue[] };

export const cartApi = {
  get: () => unwrap(apiClient.get<ApiResponse<ShoppingCart>>(BASE)),

  summary: () =>
    unwrap(apiClient.get<ApiResponse<CartSummary>>(`${BASE}/summary`)),

  count: () =>
    unwrap(apiClient.get<ApiResponse<number>>(`${BASE}/count`)),

  merge: (items: CartLine[]) =>
    unwrap(apiClient.post<ApiResponse<MergeResult>>(`${BASE}/merge`, items)),

  addItem: (productId: number, quantity: number, variantId?: number | null) =>
    unwrap(
      apiClient.post<ApiResponse<CartItem>>(`${BASE}/items`, {
        productId,
        variantId: variantId ?? null,
        quantity,
      }),
    ),

  updateItem: (itemId: number, quantity: number) =>
    unwrap(
      apiClient.put<ApiResponse<ShoppingCart>>(`${BASE}/items/${itemId}`, {
        quantity,
      }),
    ),

  removeItem: (itemId: number) =>
    unwrap(
      apiClient.delete<ApiResponse<ShoppingCart>>(`${BASE}/items/${itemId}`),
    ),

  clear: () =>
    unwrap(apiClient.delete<ApiResponse<void>>(`${BASE}/clear`)),
};
