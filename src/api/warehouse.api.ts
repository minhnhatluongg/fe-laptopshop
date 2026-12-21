import { apiClient, API_V1, unwrap } from "./client";
import type { ApiResponse, PagedResult } from "./types";

// =============================================================
// Tồn kho + kiểm kho — khớp InventoryController / StocktakesController
// (DTO: E-LaptopShop.Application/DTOs/WarehouseDtos.cs).
// Lưu ý: backend bỏ qua field null khi serialize (WhenWritingNull),
// nên mọi field nullable đều khai báo optional.
// =============================================================

// ---------- Tồn kho ----------
export type InventoryStatus = "InStock" | "LowStock" | "OutOfStock" | "Discontinued";
export type InventoryStatusFilter = "all" | "in" | "low" | "out" | "reorder";
export type InventorySortBy = "name" | "stock" | "value" | "sold" | "updated";

export interface InventoryQuery {
  search?: string;
  categoryId?: number;
  brandId?: number;
  status?: InventoryStatusFilter;
  /** Bỏ trống = mặc định của server (hết → sắp hết → còn, rồi theo tên). */
  sortBy?: InventorySortBy;
  desc?: boolean;
  page?: number;
  pageSize?: number;
}

export interface InventoryItem {
  inventoryId: number;
  productId: number;
  productName: string;
  slug?: string | null;
  imageUrl?: string | null;
  categoryName?: string | null;
  brandName?: string | null;
  productActive: boolean;
  price: number;
  currentStock: number;
  minimumStock: number;
  reorderPoint: number;
  averageCost: number;
  lastPurchasePrice: number;
  stockValue: number;
  location?: string | null;
  status: InventoryStatus;
  /** Bán ròng 30 ngày gần nhất. */
  sold30Days: number;
  /** Đang chờ nhận từ các phiếu nhập chưa hoàn tất. */
  incomingQuantity: number;
  lastUpdated: string;
}

export interface InventorySummary {
  totalProducts: number;
  totalUnits: number;
  stockValue: number;
  lowStockCount: number;
  outOfStockCount: number;
  reorderCount: number;
  openPurchaseOrders: number;
  incomingUnits: number;
  stocktakesInProgress: number;
  stocktakesWaitingApproval: number;
}

/** delta = cộng/trừ (có thể âm); set = đặt số tồn mới. */
export type AdjustMode = "delta" | "set";
export type AdjustReason = "Adjustment" | "Damaged" | "Return" | "Transfer" | "Expired";

export interface AdjustStockRequest {
  mode: AdjustMode;
  quantity: number;
  reason: AdjustReason;
  /** Bắt buộc, tối thiểu 5 ký tự. */
  note: string;
}

export interface UpdateInventorySettingsRequest {
  minimumStock: number;
  /** Phải ≥ minimumStock. */
  reorderPoint: number;
  location?: string | null;
}

// ---------- Lịch sử xuất nhập ----------
export type MovementType =
  | "Sale"
  | "Purchase"
  | "Adjustment"
  | "Damaged"
  | "Return"
  | "Transfer"
  | "Expired";

/** "Order" | "SupplierOrder" | "Stocktake" | "Manual" */
export type MovementReferenceType = "Order" | "SupplierOrder" | "Stocktake" | "Manual";

export interface InventoryMovement {
  id: number;
  productId: number;
  productName: string;
  transactionType: MovementType | string;
  /** Có dấu: + nhập, − xuất. */
  quantity: number;
  unitCost: number;
  transactionDate: string;
  referenceType?: MovementReferenceType | string | null;
  referenceId?: number | null;
  /** Mã chứng từ: số đơn, số phiếu nhập, mã phiếu kiểm kho. */
  referenceCode?: string | null;
  notes?: string | null;
  createdBy?: string | null;
}

export interface MovementQuery {
  productId?: number;
  type?: MovementType;
  /** yyyy-MM-dd */
  from?: string;
  /** yyyy-MM-dd (server lấy hết ngày này) */
  to?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

// ---------- Gợi ý nhập hàng ----------
export interface ReorderSuggestion {
  productId: number;
  productName: string;
  imageUrl?: string | null;
  currentStock: number;
  reorderPoint: number;
  incomingQuantity: number;
  sold30Days: number;
  suggestedQuantity: number;
  lastPurchasePrice: number;
}

/** Dữ liệu truyền sang /admin/purchase-orders/new qua router state `{ prefill }`. */
export interface PurchaseOrderPrefillLine {
  productId: number;
  productName: string;
  quantity: number;
  unitCost: number;
}

// ---------- Kiểm kho ----------
export type StocktakeStatus = "Counting" | "Submitted" | "Approved" | "Cancelled";

export interface StocktakeListItem {
  id: number;
  code: string;
  title: string;
  status: StocktakeStatus;
  scope?: string | null;
  itemCount: number;
  countedCount: number;
  discrepancyCount: number;
  /** Tổng chênh lệch có dấu (đếm − hệ thống). */
  discrepancyUnits: number;
  discrepancyValue: number;
  createdByName?: string | null;
  createdAt: string;
  submittedByName?: string | null;
  submittedAt?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
}

export interface StocktakeItem {
  id: number;
  inventoryId: number;
  productId: number;
  productName: string;
  imageUrl?: string | null;
  location?: string | null;
  systemQuantity: number;
  /** Tồn hiện tại — có thể khác systemQuantity nếu có bán/nhập trong lúc đếm. */
  currentStock: number;
  countedQuantity?: number | null;
  difference?: number | null;
  /** Số thực tế đã cân bằng khi duyệt. */
  adjustedQuantity?: number | null;
  unitCost: number;
  note?: string | null;
  countedByName?: string | null;
  countedAt?: string | null;
}

export interface StocktakeDetail extends StocktakeListItem {
  notes?: string | null;
  reviewNote?: string | null;
  items: StocktakeItem[];
}

export interface StocktakeQuery {
  status?: StocktakeStatus;
  page?: number;
  pageSize?: number;
}

export interface CreateStocktakeRequest {
  title: string;
  notes?: string | null;
  categoryId?: number | null;
  brandId?: number | null;
  /** Tiền tố vị trí kho (StartsWith). */
  location?: string | null;
  onlyLowStock?: boolean;
  /** Chọn đích danh sản phẩm (bỏ qua các bộ lọc khác). */
  productIds?: number[] | null;
}

export interface StocktakeCountInput {
  itemId: number;
  /** null = xóa số đếm. */
  countedQuantity: number | null;
  note?: string | null;
}

export interface SaveStocktakeCountsRequest {
  items: StocktakeCountInput[];
}

export interface ReviewStocktakeRequest {
  note?: string | null;
}

/** Giới hạn số sản phẩm mỗi phiếu kiểm kho (MaxStocktakeItems ở server). */
export const MAX_STOCKTAKE_ITEMS = 500;

// ---------- Nhãn hiển thị ----------
export const ADJUST_REASONS: { value: AdjustReason; label: string }[] = [
  { value: "Adjustment", label: "Điều chỉnh" },
  { value: "Damaged", label: "Hàng hỏng" },
  { value: "Return", label: "Khách trả hàng" },
  { value: "Transfer", label: "Chuyển kho" },
  { value: "Expired", label: "Hết hạn" },
];

export const MOVEMENT_TYPES: { value: MovementType; label: string }[] = [
  { value: "Sale", label: "Bán hàng" },
  { value: "Purchase", label: "Nhập hàng" },
  { value: "Adjustment", label: "Điều chỉnh" },
  { value: "Damaged", label: "Hàng hỏng" },
  { value: "Return", label: "Trả hàng" },
  { value: "Transfer", label: "Chuyển kho" },
  { value: "Expired", label: "Hết hạn" },
];

export const STOCKTAKE_STATUSES: { value: StocktakeStatus; label: string; cls: string }[] = [
  { value: "Counting", label: "Đang kiểm", cls: "bg-blue-light-50 text-blue-light-600 dark:bg-blue-light-500/15 dark:text-blue-light-400" },
  { value: "Submitted", label: "Chờ duyệt", cls: "bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-400" },
  { value: "Approved", label: "Đã duyệt", cls: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500" },
  { value: "Cancelled", label: "Đã hủy", cls: "bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-gray-400" },
];

export const stocktakeStatusMeta = (status: string) =>
  STOCKTAKE_STATUSES.find((s) => s.value === status) ?? {
    value: status as StocktakeStatus,
    label: status,
    cls: "bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-gray-400",
  };

// ---------- Helpers ----------
/**
 * Server lưu giờ UTC nhưng DateTime đọc từ EF không mang Kind → JSON có thể thiếu "Z".
 * Thêm "Z" khi chuỗi không có múi giờ để trình duyệt đổi đúng sang giờ địa phương.
 */
export function utcDate(iso?: string | null): Date | null {
  if (!iso) return null;
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso);
  const d = new Date(hasZone || !iso.includes("T") ? iso : `${iso}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

// =============================================================
// API
// =============================================================
const INV = `${API_V1}/inventory`;
const ST = `${API_V1}/stocktakes`;

export const warehouseApi = {
  // ----- Tồn kho -----
  getInventory: (query: InventoryQuery = {}) =>
    unwrap(apiClient.get<ApiResponse<PagedResult<InventoryItem>>>(INV, { params: query })),

  getSummary: () =>
    unwrap(apiClient.get<ApiResponse<InventorySummary>>(`${INV}/summary`)),

  getMovements: (query: MovementQuery = {}) =>
    unwrap(
      apiClient.get<ApiResponse<PagedResult<InventoryMovement>>>(`${INV}/movements`, { params: query }),
    ),

  getReorderSuggestions: (take = 50) =>
    unwrap(
      apiClient.get<ApiResponse<ReorderSuggestion[]>>(`${INV}/reorder-suggestions`, { params: { take } }),
    ),

  adjust: (productId: number, body: AdjustStockRequest) =>
    unwrap(apiClient.post<ApiResponse<InventoryItem>>(`${INV}/products/${productId}/adjust`, body)),

  updateSettings: (productId: number, body: UpdateInventorySettingsRequest) =>
    unwrap(apiClient.put<ApiResponse<InventoryItem>>(`${INV}/products/${productId}/settings`, body)),

  // ----- Kiểm kho -----
  getStocktakes: (query: StocktakeQuery = {}) =>
    unwrap(apiClient.get<ApiResponse<PagedResult<StocktakeListItem>>>(ST, { params: query })),

  getStocktake: (id: number) =>
    unwrap(apiClient.get<ApiResponse<StocktakeDetail>>(`${ST}/${id}`)),

  createStocktake: (body: CreateStocktakeRequest) =>
    unwrap(apiClient.post<ApiResponse<StocktakeDetail>>(ST, body)),

  saveCounts: (id: number, body: SaveStocktakeCountsRequest) =>
    unwrap(apiClient.put<ApiResponse<StocktakeDetail>>(`${ST}/${id}/counts`, body)),

  submitStocktake: (id: number) =>
    unwrap(apiClient.post<ApiResponse<StocktakeDetail>>(`${ST}/${id}/submit`)),

  approveStocktake: (id: number, body: ReviewStocktakeRequest = {}) =>
    unwrap(apiClient.post<ApiResponse<StocktakeDetail>>(`${ST}/${id}/approve`, body)),

  rejectStocktake: (id: number, body: ReviewStocktakeRequest) =>
    unwrap(apiClient.post<ApiResponse<StocktakeDetail>>(`${ST}/${id}/reject`, body)),

  cancelStocktake: (id: number, body: ReviewStocktakeRequest = {}) =>
    unwrap(apiClient.post<ApiResponse<StocktakeDetail>>(`${ST}/${id}/cancel`, body)),
};
