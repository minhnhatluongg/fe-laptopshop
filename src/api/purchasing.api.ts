import { apiClient, API_V1, unwrap } from "./client";
import type { ApiResponse, PagedResult } from "./types";

// =============================================================
// Nhà cung cấp & phiếu nhập hàng — khớp với
// E-LaptopShop/Controllers/PurchasingController.cs + DTOs/WarehouseDtos.cs
// =============================================================

// ---------- Nhà cung cấp ----------
export interface SupplierDto {
  id: number;
  name: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  website?: string | null;
  notes?: string | null;
  isActive: boolean;
  createdAt: string;
  orderCount: number;
  totalPurchased: number;
  lastOrderDate?: string | null;
}

export interface UpsertSupplierRequest {
  name: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  website?: string | null;
  notes?: string | null;
  isActive: boolean;
}

export interface SupplierQuery {
  search?: string;
  active?: boolean;
}

// ---------- Phiếu nhập ----------
export type PurchaseStatus = "Pending" | "Partial" | "Received" | "Closed" | "Cancelled";

/** Bộ lọc trạng thái: một trạng thái cụ thể hoặc "open" (= Pending + Partial). */
export type PurchaseStatusFilter = PurchaseStatus | "open";

/** Nhãn + màu Badge (components/ui/Badge) cho từng trạng thái phiếu nhập. */
export const PURCHASE_STATUS_META: Record<
  PurchaseStatus,
  { label: string; color: "warning" | "info" | "success" | "light" | "error" }
> = {
  Pending:   { label: "Chờ giao",             color: "warning" },
  Partial:   { label: "Nhận một phần",        color: "info" },
  Received:  { label: "Đã nhận đủ",           color: "success" },
  Closed:    { label: "Đã đóng – thiếu hàng", color: "light" },
  Cancelled: { label: "Đã hủy",               color: "error" },
};

export const purchaseStatusMeta = (s: string) =>
  PURCHASE_STATUS_META[s as PurchaseStatus] ?? { label: s, color: "light" as const };

export const isOpenPurchaseStatus = (s: string) => s === "Pending" || s === "Partial";

// =============================================================
// Ngày giờ
// Backend trả DateTime UTC nhưng có thể thiếu hậu tố "Z" → ép hiểu là UTC
// rồi hiển thị theo giờ địa phương. Ngày dự kiến (expectedDate) là ngày thuần
// (người dùng chọn theo lịch) → chỉ lấy phần yyyy-MM-dd, không đổi múi giờ.
// =============================================================
export function parseServerDate(s?: string | null): Date | null {
  if (!s) return null;
  const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  const d = new Date(s.includes("T") && !hasTz ? `${s}Z` : s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "2026-12-25T00:00:00" → "2026-12-25" */
export const toDateOnly = (s?: string | null) => (s ? s.slice(0, 10) : "");

/** "2026-12-25" → "25/12/2026" */
export function formatDateOnly(s?: string | null): string {
  const d = toDateOnly(s);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return "";
  const [y, m, day] = d.split("-");
  return `${day}/${m}/${y}`;
}

/** Ngày hôm nay theo giờ địa phương, dạng yyyy-MM-dd. */
export function todayLocalIso(): string {
  const now = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Phiếu còn mở và ngày dự kiến đã qua (trước hôm nay). */
export const isPurchaseOverdue = (status: string, expectedDate?: string | null) =>
  isOpenPurchaseStatus(status) && !!expectedDate && toDateOnly(expectedDate) < todayLocalIso();

// =============================================================
// Ô nhập tiền VND có dấu phân cách hàng nghìn
// =============================================================
export const formatThousands = (n: number | null | undefined) =>
  n === null || n === undefined || Number.isNaN(n) ? "" : Math.round(n).toLocaleString("vi-VN");

/** "1.250.000" → 1250000; chuỗi rỗng → null */
export function parseThousands(raw: string): number | null {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  return Number(digits.slice(0, 13));
}

export interface PurchaseOrderQuery {
  search?: string;
  supplierId?: number;
  status?: PurchaseStatusFilter;
  /** yyyy-MM-dd */
  from?: string;
  /** yyyy-MM-dd (bao gồm cả ngày này) */
  to?: string;
  page?: number;
  pageSize?: number;
}

export interface PurchaseOrderListItemDto {
  id: number;
  purchaseNumber: string;
  supplierId: number;
  supplierName: string;
  orderDate: string;
  expectedDate?: string | null;
  status: PurchaseStatus;
  totalAmount: number;
  itemCount: number;
  totalQuantity: number;
  receivedQuantity: number;
  createdBy?: string | null;
  notes?: string | null;
}

export interface PurchaseOrderItemDto {
  id: number;
  productId: number;
  productName: string;
  imageUrl?: string | null;
  quantity: number;
  unitCost: number;
  totalCost: number;
  receivedQuantity: number;
  remainingQuantity: number;
  currentStock: number;
  notes?: string | null;
}

export interface PurchaseReceiptLineDto {
  productName: string;
  quantity: number;
}

export interface PurchaseReceiptDto {
  receivedAt: string;
  receivedBy?: string | null;
  note?: string | null;
  totalQuantity: number;
  lines: PurchaseReceiptLineDto[];
}

export interface PurchaseOrderDetailDto extends PurchaseOrderListItemDto {
  supplierPhone?: string | null;
  supplierEmail?: string | null;
  items: PurchaseOrderItemDto[];
  receipts: PurchaseReceiptDto[];
}

export interface PurchaseOrderLineInput {
  productId: number;
  quantity: number;
  unitCost: number;
  notes?: string | null;
}

export interface UpsertPurchaseOrderRequest {
  supplierId: number;
  /** ISO date-time hoặc null */
  expectedDate?: string | null;
  notes?: string | null;
  items: PurchaseOrderLineInput[];
}

export interface ReceivePurchaseOrderRequest {
  items: { itemId: number; quantity: number }[];
  note?: string | null;
}

/** Dòng gợi ý nhập hàng truyền sang form qua location.state.prefill. */
export interface PurchasePrefillLine {
  productId: number;
  productName: string;
  quantity: number;
  unitCost: number;
}

// ---------- Tồn kho (chỉ phần cần cho form phiếu nhập) ----------
export interface InventoryLookupItem {
  inventoryId: number;
  productId: number;
  productName: string;
  imageUrl?: string | null;
  currentStock: number;
  minimumStock: number;
  reorderPoint: number;
  averageCost: number;
  lastPurchasePrice: number;
  incomingQuantity: number;
  status: string;
}

// =============================================================
const SUPPLIERS = `${API_V1}/suppliers`;
const PURCHASE_ORDERS = `${API_V1}/purchase-orders`;
const INVENTORY = `${API_V1}/inventory`;

export const supplierApi = {
  getAll: (query: SupplierQuery = {}) =>
    unwrap(apiClient.get<ApiResponse<SupplierDto[]>>(SUPPLIERS, { params: query })),

  create: (body: UpsertSupplierRequest) =>
    unwrap(apiClient.post<ApiResponse<SupplierDto>>(SUPPLIERS, body)),

  update: (id: number, body: UpsertSupplierRequest) =>
    unwrap(apiClient.put<ApiResponse<SupplierDto>>(`${SUPPLIERS}/${id}`, body)),
};

export const purchaseOrderApi = {
  getAll: (query: PurchaseOrderQuery = {}) =>
    unwrap(
      apiClient.get<ApiResponse<PagedResult<PurchaseOrderListItemDto>>>(PURCHASE_ORDERS, { params: query }),
    ),

  getById: (id: number) =>
    unwrap(apiClient.get<ApiResponse<PurchaseOrderDetailDto>>(`${PURCHASE_ORDERS}/${id}`)),

  create: (body: UpsertPurchaseOrderRequest) =>
    unwrap(apiClient.post<ApiResponse<PurchaseOrderDetailDto>>(PURCHASE_ORDERS, body)),

  update: (id: number, body: UpsertPurchaseOrderRequest) =>
    unwrap(apiClient.put<ApiResponse<PurchaseOrderDetailDto>>(`${PURCHASE_ORDERS}/${id}`, body)),

  receive: (id: number, body: ReceivePurchaseOrderRequest) =>
    unwrap(apiClient.post<ApiResponse<PurchaseOrderDetailDto>>(`${PURCHASE_ORDERS}/${id}/receive`, body)),

  /** Hủy phiếu chưa nhận gì (→ Cancelled) hoặc đóng phiếu đã nhận một phần (→ Closed). */
  cancel: (id: number, reason?: string | null) =>
    unwrap(
      apiClient.post<ApiResponse<PurchaseOrderDetailDto>>(`${PURCHASE_ORDERS}/${id}/cancel`, {
        reason: reason ?? null,
      }),
    ),
};

/** Tra cứu tồn kho (cần quyền inventory.view). */
export const purchasingInventoryApi = {
  search: (query: { search?: string; status?: string; page?: number; pageSize?: number } = {}) =>
    unwrap(
      apiClient.get<ApiResponse<PagedResult<InventoryLookupItem>>>(INVENTORY, { params: query }),
    ),
};
