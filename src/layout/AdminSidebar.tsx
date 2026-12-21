import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useSidebar } from "@/context/SidebarContext";
import { useAuth } from "@/context/AuthContext";
import { PERMS, roleLabel } from "@/auth/permissions";
import { cn } from "@/utils/cn";

interface NavItem {
  key: string;
  label: string;
  to: string;
  icon: ReactNode;
  /** Hiện mục này nếu user có ÍT NHẤT MỘT quyền trong danh sách. */
  perms: readonly string[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const Icon = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

export const adminNavGroups: NavGroup[] = [
  {
    title: "Tổng quan",
    items: [
      { key: "dashboard", label: "Dashboard", to: "/admin", perms: [PERMS.DashboardView],
        icon: <Icon d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" /> },
    ],
  },
  {
    title: "Bán hàng",
    items: [
      { key: "orders", label: "Đơn hàng", to: "/admin/orders", perms: [PERMS.OrdersView, PERMS.OrdersManage, PERMS.OrdersFulfill],
        icon: <Icon d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 1 1-8 0" /> },
      { key: "gifts", label: "Quà tặng", to: "/admin/gifts", perms: [PERMS.GiftsManage],
        icon: <Icon d="M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" /> },
    ],
  },
  {
    title: "Kho hàng",
    items: [
      { key: "inventory", label: "Tồn kho", to: "/admin/inventory", perms: [PERMS.InventoryView],
        icon: <Icon d="M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2zM7 7V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2" /> },
      { key: "purchase-orders", label: "Phiếu nhập hàng", to: "/admin/purchase-orders",
        perms: [PERMS.PurchasingView, PERMS.PurchasingManage, PERMS.PurchasingReceive],
        icon: <Icon d="M1 3h15v13H1zM16 8h4l3 3v5h-7M5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" /> },
      { key: "stocktakes", label: "Kiểm kho", to: "/admin/stocktakes", perms: [PERMS.InventoryStocktake, PERMS.InventoryAdjust],
        icon: <Icon d="M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /> },
      { key: "suppliers", label: "Nhà cung cấp", to: "/admin/suppliers",
        perms: [PERMS.SuppliersManage, PERMS.PurchasingManage],
        icon: <Icon d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" /> },
    ],
  },
  {
    title: "Sản phẩm & nội dung",
    items: [
      { key: "products", label: "Sản phẩm", to: "/admin/products", perms: [PERMS.ProductsView, PERMS.ProductsManage],
        icon: <Icon d="M20 7l-8-4-8 4 8 4 8-4zM4 7v10l8 4 8-4V7" /> },
      { key: "categories", label: "Danh mục", to: "/admin/categories", perms: [PERMS.CategoriesManage],
        icon: <Icon d="M4 6h16M4 12h16M4 18h7" /> },
      { key: "brands", label: "Thương hiệu", to: "/admin/brands", perms: [PERMS.BrandsManage],
        icon: <Icon d="M20.59 13.41L13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82zM7 7h.01" /> },
      { key: "banners", label: "Banner", to: "/admin/banners", perms: [PERMS.BannersManage],
        icon: <Icon d="M4 5a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1H4zM3 13h18M3 17h18" /> },
      { key: "posts", label: "Bài viết (Blog)", to: "/admin/posts", perms: [PERMS.PostsManage, PERMS.PostsPublish],
        icon: <Icon d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /> },
      { key: "showrooms", label: "Showroom", to: "/admin/showrooms", perms: [PERMS.ShowroomsManage],
        icon: <Icon d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z M12 10m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0" /> },
    ],
  },
  {
    title: "Khách hàng & marketing",
    items: [
      { key: "users", label: "Tài khoản", to: "/admin/users", perms: [PERMS.CustomersView, PERMS.UsersManage],
        icon: <Icon d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /> },
      { key: "notifications", label: "Thông báo", to: "/admin/notifications", perms: [PERMS.NotificationsSend],
        icon: <Icon d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" /> },
      { key: "wallet-codes", label: "Mã quà tặng", to: "/admin/wallet-codes", perms: [PERMS.WalletManage],
        icon: <Icon d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v2zM12 7v10M8 11h8" /> },
      { key: "loyalty", label: "Hạng thành viên", to: "/admin/loyalty", perms: [PERMS.LoyaltyManage],
        icon: <Icon d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /> },
    ],
  },
  {
    title: "Hệ thống",
    items: [
      { key: "roles", label: "Phân quyền", to: "/admin/roles", perms: [PERMS.RolesView, PERMS.RolesManage],
        icon: <Icon d="M12 1l9 4v6c0 5.55-3.84 10.74-9 12-5.16-1.26-9-6.45-9-12V5l9-4z" /> },
      { key: "audit-logs", label: "Nhật ký hệ thống", to: "/admin/audit-logs", perms: [PERMS.AuditView],
        icon: <Icon d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8" /> },
    ],
  },
];

/** Trang đầu tiên user được phép vào (dùng khi không có quyền xem Dashboard). */
export function firstAllowedAdminPath(hasPermission: (p: readonly string[]) => boolean): string | null {
  for (const g of adminNavGroups)
    for (const i of g.items)
      if (hasPermission(i.perms)) return i.to;
  return null;
}

export function AdminSidebar() {
  const { isExpanded, isMobileOpen, isHovered, setIsHovered, toggleMobileSidebar } = useSidebar();
  const { pathname } = useLocation();
  const { hasPermission, roleCode, user } = useAuth();
  const expanded = isExpanded || isHovered || isMobileOpen;
  const groups = adminNavGroups
    .map((g) => ({ ...g, items: g.items.filter((i) => hasPermission(i.perms)) }))
    .filter((g) => g.items.length > 0);

  return (
    <aside
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "fixed top-0 left-0 z-50 flex h-screen flex-col border-r border-gray-200 bg-white text-gray-900 transition-all duration-300 dark:border-gray-800 dark:bg-gray-900 dark:text-white",
        expanded ? "w-[290px]" : "w-[90px]",
        isMobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
      )}
    >
      {/* Logo */}
      <div className={cn("flex items-center gap-3 px-6 py-6", !expanded && "justify-center px-0")}>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-white">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="12" rx="2" />
            <path d="M2 20h20" />
          </svg>
        </div>
        {expanded && (
          <div className="flex flex-col">
            <span className="text-lg font-bold text-gray-900 dark:text-white">LaptopShop</span>
            <span className="text-theme-xs text-gray-500 dark:text-gray-400">Admin Panel</span>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto no-scrollbar px-4 pb-6">
        {groups.map((group) => (
          <div key={group.title} className="mb-6">
            {expanded && (
              <h4 className="mb-3 px-3 text-theme-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                {group.title}
              </h4>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const active =
                  pathname === item.to ||
                  (item.to !== "/admin" && pathname.startsWith(item.to));
                return (
                  <li key={item.key}>
                    <NavLink
                      to={item.to}
                      end={item.to === "/admin"}
                      onClick={() => isMobileOpen && toggleMobileSidebar()}
                      className={cn(
                        "menu-item",
                        active ? "menu-item-active" : "menu-item-inactive",
                        !expanded && "justify-center",
                      )}
                      title={!expanded ? item.label : undefined}
                    >
                      <span
                        className={cn(
                          "menu-item-icon",
                          active && "menu-item-icon-active",
                        )}
                      >
                        {item.icon}
                      </span>
                      {expanded && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Vai trò hiện tại */}
      {expanded && (
        <div className="mx-4 mb-6 rounded-2xl bg-gray-50 p-4 dark:bg-white/[0.03]">
          <p className="text-theme-xs text-gray-500 dark:text-gray-400">Đang đăng nhập với vai trò</p>
          <p className="mt-1 text-theme-sm font-semibold text-gray-800 dark:text-white/90">
            {roleLabel(roleCode, user?.role)}
          </p>
          <p className="mt-1 text-theme-xs text-gray-500 dark:text-gray-400">
            Menu chỉ hiện các mục bạn được cấp quyền.
          </p>
        </div>
      )}
    </aside>
  );
}
