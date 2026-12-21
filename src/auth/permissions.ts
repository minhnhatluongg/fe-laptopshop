/**
 * Mã quyền — khớp với E_LaptopShop.Domain.Constants.Permissions (backend).
 * Backend là nguồn chuẩn: FE chỉ dùng để ẩn/hiện menu, nút. Mọi API quản trị đều được kiểm tra lại ở server.
 */
export const PERMS = {
  DashboardView: "dashboard.view",

  ProductsView: "products.view",
  ProductsManage: "products.manage",
  CategoriesManage: "categories.manage",
  BrandsManage: "brands.manage",
  BannersManage: "banners.manage",
  ShowroomsManage: "showrooms.manage",
  ReviewsModerate: "reviews.moderate",
  PostsManage: "posts.manage",
  PostsPublish: "posts.publish",

  InventoryView: "inventory.view",
  InventoryAdjust: "inventory.adjust",
  InventoryStocktake: "inventory.stocktake",
  SuppliersManage: "suppliers.manage",
  PurchasingView: "purchasing.view",
  PurchasingManage: "purchasing.manage",
  PurchasingReceive: "purchasing.receive",

  OrdersView: "orders.view",
  OrdersManage: "orders.manage",
  OrdersFulfill: "orders.fulfill",
  ReturnsManage: "returns.manage",
  CouponsManage: "coupons.manage",
  GiftsManage: "gifts.manage",

  CustomersView: "customers.view",
  LoyaltyManage: "loyalty.manage",
  WalletManage: "wallet.manage",
  NotificationsSend: "notifications.send",

  UsersManage: "users.manage",
  RolesView: "roles.view",
  RolesManage: "roles.manage",
  SystemManage: "system.manage",
  AuditView: "audit.view",
} as const;

export type Permission = (typeof PERMS)[keyof typeof PERMS];

/** Tên vai trò hiển thị (theo mã vai trò). */
export const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Quản trị viên",
  MANAGER: "Quản lý cửa hàng",
  IT: "IT / Quản trị hệ thống",
  SALES: "Nhân viên bán hàng",
  WAREHOUSE: "Thủ kho",
  STOCK_AUDITOR: "Kiểm kho",
  MODERATOR: "Nhập liệu / Nội dung",
  SUPPORT: "Chăm sóc khách hàng",
  CUSTOMER: "Khách hàng",
  VIP: "Khách VIP",
  PARTNER: "Đối tác",
};

export function roleLabel(code?: string | null, fallback?: string | null): string {
  if (!code) return fallback ?? "";
  return ROLE_LABELS[code.toUpperCase()] ?? fallback ?? code;
}
