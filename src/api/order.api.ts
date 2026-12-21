import { apiClient, API_V1, unwrap } from "./client";
import type {
  ApiResponse,
  CreateOrderRequest,
  Order,
  OrderStatus,
  PagedResult,
  UpdateOrderStatusRequest,
} from "./types";

const BASE = `${API_V1}/orders`;

// Guest checkout payload — backend tự tính giá từ DB.
export interface CreateGuestOrderRequest {
  fullName: string;
  phone: string;
  email?: string | null;
  address: string;
  ward?: string | null;
  district?: string | null;
  city?: string | null;
  paymentMethod: string;     // "COD" | "bank" | ...
  shippingMethod?: string | null;
  discountCode?: string | null;
  notes?: string | null;
  items: CreateOrderRequest["items"];
}

export const orderApi = {
  // ----- Customer -----
  create: (body: CreateOrderRequest, key: string) =>
    unwrap(apiClient.post<ApiResponse<Order>>(BASE, body, { headers: { "Idempotency-Key": key } })),

  /** 🔓 Guest checkout — không cần token. */
  createGuest: (body: CreateGuestOrderRequest, key: string) =>
    unwrap(apiClient.post<ApiResponse<Order>>(`${BASE}/guest`, body, { headers: { "Idempotency-Key": key } })),

  myOrders: (params?: { status?: OrderStatus; page?: number; pageSize?: number }) =>
    unwrap(
      apiClient.get<ApiResponse<PagedResult<Order>>>(`${BASE}/my-orders`, {
        params: params ?? undefined,
      }),
    ),

  getById: (orderId: number) =>
    unwrap(apiClient.get<ApiResponse<Order>>(`${BASE}/${orderId}`)),

  cancel: (orderId: number, reason?: string | null) =>
    unwrap(
      apiClient.post<ApiResponse<Order>>(`${BASE}/${orderId}/cancel`, { reason }),
    ),

  // ----- Admin -----
  adminGetAll: (
    query: { status?: OrderStatus; search?: string; fromDate?: string; toDate?: string; page?: number; pageSize?: number } = {},
  ) =>
    unwrap(
      apiClient.get<ApiResponse<PagedResult<Order>>>(`${BASE}/admin/all`, {
        params: query,
      }),
    ),

  adminUpdateStatus: (orderId: number, body: UpdateOrderStatusRequest) =>
    unwrap(
      apiClient.put<ApiResponse<Order>>(`${BASE}/admin/${orderId}/status`, body),
    ),

  adminCancel: (orderId: number, reason?: string | null) =>
    unwrap(
      apiClient.post<ApiResponse<Order>>(`${BASE}/admin/${orderId}/cancel`, {
        reason,
      }),
    ),

  adminGetById: (orderId: number) =>
    unwrap(apiClient.get<ApiResponse<Order>>(`${BASE}/admin/${orderId}`)),
};
