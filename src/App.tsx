import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useSearchParams } from "react-router-dom";
import { ThemeProvider } from "@/context/ThemeContext";
import { AuthProvider } from "@/context/AuthContext";
import { PopupProvider } from "@/context/PopupContext";
import { ConfirmProvider } from "@/components/ui/ConfirmModal";
import { PublicLayout } from "@/layout/PublicLayout";
import { AdminLayout } from "@/layout/AdminLayout";
import { AccountLayout, ProfileTab } from "@/pages/public/account/AccountPage";
import { RequireAdmin, RequirePermission, ForbiddenPanel } from "@/router/guards";
import { useAuth } from "@/context/AuthContext";
import { PERMS as P } from "@/auth/permissions";
import { firstAllowedAdminPath } from "@/layout/AdminSidebar";

const CatalogPage = lazy(() => import("@/pages/public/market/CatalogPage"));
const HomePage            = lazy(() => import("@/pages/public/Home"));
const AboutPage           = lazy(() => import("@/pages/public/AboutPage"));
const LoginPage           = lazy(() => import("@/pages/auth/Login"));
const RegisterPage        = lazy(() => import("@/pages/auth/Register"));
const VerifyEmailPage     = lazy(() => import("@/pages/auth/VerifyEmail"));
const NotFoundPage        = lazy(() => import("@/pages/NotFound"));
const AdminDashboardPage  = lazy(() => import("@/pages/admin/Dashboard"));
const AdminProductsList   = lazy(() => import("@/pages/admin/products/ProductsList"));
const AdminProductForm    = lazy(() => import("@/pages/admin/products/ProductForm"));
const AdminProductGifts   = lazy(() => import("@/pages/admin/products/ProductGiftsManager"));
const ChangePasswordTab   = lazy(() => import("@/pages/public/account/ChangePasswordTab"));
const WalletTab           = lazy(() => import("@/pages/public/account/WalletTab"));
const MyOrdersTab         = lazy(() => import("@/pages/public/account/MyOrdersTab"));
const AddressTab          = lazy(() => import("@/pages/public/account/AddressTab"));
const AdminOrdersPage     = lazy(() => import("@/pages/admin/orders/OrdersPage"));
const AdminBannersPage    = lazy(() => import("@/pages/admin/banners/BannersPage"));
const AdminUsersPage      = lazy(() => import("@/pages/admin/users/UsersPage"));
const AdminWalletCodes    = lazy(() => import("@/pages/admin/wallet/WalletCodesPage"));
const AdminLoyaltyTiers   = lazy(() => import("@/pages/admin/loyalty/LoyaltyTiersPage"));
const AdminShowroomsPage  = lazy(() => import("@/pages/admin/showrooms/ShowroomsPage"));
const AdminBrandsPage     = lazy(() => import("@/pages/admin/brands/BrandsPage"));
const AdminNotifications  = lazy(() => import("@/pages/admin/notifications/NotificationsPage"));
const AdminGiftsPage      = lazy(() => import("@/pages/admin/gifts/GiftsPage"));
const ProductsPage        = lazy(() => import("@/pages/public/ProductsPage"));
const ProductDetailPage   = lazy(() => import("@/pages/public/ProductDetailPage"));
const BrandsPage          = lazy(() => import("@/pages/public/BrandsPage"));
const CartPage            = lazy(() => import("@/pages/public/CartPage"));
const SalePage            = lazy(() => import("@/pages/public/SalePage"));
const ContactPage         = lazy(() => import("@/pages/public/ContactPage"));
const WarrantyPage        = lazy(() => import("@/pages/public/WarrantyPage"));
const BlogListPage        = lazy(() => import("@/pages/public/blog/BlogListPage"));
const BlogPostPage        = lazy(() => import("@/pages/public/blog/BlogPostPage"));
const AdminCategoriesPage = lazy(() => import("@/pages/admin/categories/CategoriesPage"));
const AdminInventoryPage  = lazy(() => import("@/pages/admin/inventory/InventoryPage"));
const AdminStocktakesPage = lazy(() => import("@/pages/admin/inventory/StocktakesPage"));
const AdminStocktakeDetail = lazy(() => import("@/pages/admin/inventory/StocktakeDetailPage"));
const AdminSuppliersPage  = lazy(() => import("@/pages/admin/purchasing/SuppliersPage"));
const AdminPurchaseOrders = lazy(() => import("@/pages/admin/purchasing/PurchaseOrdersPage"));
const AdminPurchaseOrderForm = lazy(() => import("@/pages/admin/purchasing/PurchaseOrderFormPage"));
const AdminPurchaseOrderDetail = lazy(() => import("@/pages/admin/purchasing/PurchaseOrderDetailPage"));
const AdminPostsPage      = lazy(() => import("@/pages/admin/blog/PostsPage"));
const AdminPostEditor     = lazy(() => import("@/pages/admin/blog/PostEditorPage"));
const AdminRolesPage      = lazy(() => import("@/pages/admin/roles/RolesPermissionsPage"));
const AdminAuditLogsPage  = lazy(() => import("@/pages/admin/audit/AuditLogsPage"));

/** /admin: Dashboard nếu được xem, ngược lại chuyển tới trang đầu tiên được phép. */
function AdminHome() {
  const { hasPermission } = useAuth();
  if (hasPermission(P.DashboardView)) return <AdminDashboardPage />;
  const first = firstAllowedAdminPath(hasPermission);
  return first && first !== "/admin" ? <Navigate to={first} replace /> : <ForbiddenPanel />;
}

/** Bọc trang quản trị bằng kiểm tra quyền (ít nhất một quyền trong danh sách). */
const guard = (perms: readonly string[], el: React.ReactNode) => (
  <RequirePermission any={perms}>{el}</RequirePermission>
);

function Loading() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-brand-500 dark:border-gray-700 dark:border-t-brand-400" />
    </div>
  );
}

function ProductListing() {
  const [params] = useSearchParams();
  const group = params.get("group");
  return group && group !== "laptop" ? <CatalogPage /> : <ProductsPage />;
}

export default function App() {
  return (
    <ThemeProvider>
      <PopupProvider>
      <ConfirmProvider>
      <AuthProvider>
        <Suspense fallback={<Loading />}>
          <Routes>
            {/* Public storefront */}
            <Route element={<PublicLayout />}>
              <Route index element={<HomePage />} />
              <Route path="about" element={<AboutPage />} />
              <Route path="gear/:group?" element={<CatalogPage />} />
              <Route path="products" element={<ProductListing />} />
              <Route path="products/:slug" element={<ProductDetailPage />} />
              <Route path="brands" element={<BrandsPage />} />
              <Route path="sale"     element={<SalePage />} />
              <Route path="contact"  element={<ContactPage />} />
              <Route path="warranty" element={<WarrantyPage />} />
              <Route path="blog" element={<BlogListPage />} />
              <Route path="blog/:slug" element={<BlogPostPage />} />
              <Route path="cart" element={<CartPage />} />

              {/* Account — nested tabs */}
              <Route path="account" element={<AccountLayout />}>
                <Route index element={<ProfileTab />} />
                <Route path="password" element={<ChangePasswordTab />} />
                <Route path="wallet"   element={<WalletTab />} />
                <Route path="addresses" element={<AddressTab />} />
                <Route path="orders"   element={<MyOrdersTab />} />
              </Route>
            </Route>

            {/* Auth */}
            <Route path="/auth/login"        element={<LoginPage />} />
            <Route path="/auth/register"     element={<RegisterPage />} />
            <Route path="/auth/verify-email" element={<VerifyEmailPage />} />

            {/* Admin panel */}
            <Route
              path="/admin"
              element={
                <RequireAdmin>
                  <AdminLayout />
                </RequireAdmin>
              }
            >
              <Route index        element={<AdminHome />} />
              <Route path="products"     element={guard([P.ProductsView, P.ProductsManage], <AdminProductsList />)} />
              <Route path="products/new" element={guard([P.ProductsManage], <AdminProductForm />)} />
              <Route path="products/:id" element={guard([P.ProductsView, P.ProductsManage], <AdminProductForm />)} />
              <Route path="products/:id/gifts" element={guard([P.ProductsManage, P.GiftsManage], <AdminProductGifts />)} />
              <Route path="categories"   element={guard([P.CategoriesManage], <AdminCategoriesPage />)} />
              <Route path="brands"       element={guard([P.BrandsManage], <AdminBrandsPage />)} />
              <Route path="inventory"    element={guard([P.InventoryView], <AdminInventoryPage />)} />
              <Route path="stocktakes"   element={guard([P.InventoryStocktake, P.InventoryAdjust, P.InventoryView], <AdminStocktakesPage />)} />
              <Route path="stocktakes/:id" element={guard([P.InventoryStocktake, P.InventoryAdjust, P.InventoryView], <AdminStocktakeDetail />)} />
              <Route path="suppliers"    element={guard([P.SuppliersManage, P.PurchasingManage, P.PurchasingView], <AdminSuppliersPage />)} />
              <Route path="purchase-orders" element={guard([P.PurchasingView, P.PurchasingManage, P.PurchasingReceive], <AdminPurchaseOrders />)} />
              <Route path="purchase-orders/new" element={guard([P.PurchasingManage], <AdminPurchaseOrderForm />)} />
              <Route path="purchase-orders/:id/edit" element={guard([P.PurchasingManage], <AdminPurchaseOrderForm />)} />
              <Route path="purchase-orders/:id" element={guard([P.PurchasingView, P.PurchasingManage, P.PurchasingReceive], <AdminPurchaseOrderDetail />)} />
              <Route path="orders"       element={guard([P.OrdersView, P.OrdersManage, P.OrdersFulfill], <AdminOrdersPage />)} />
              <Route path="users"        element={guard([P.CustomersView, P.UsersManage], <AdminUsersPage />)} />
              <Route path="notifications" element={guard([P.NotificationsSend], <AdminNotifications />)} />
              <Route path="wallet-codes" element={guard([P.WalletManage], <AdminWalletCodes />)} />
              <Route path="loyalty"      element={guard([P.LoyaltyManage], <AdminLoyaltyTiers />)} />
              <Route path="roles"        element={guard([P.RolesView, P.RolesManage], <AdminRolesPage />)} />
              <Route path="audit-logs"   element={guard([P.AuditView], <AdminAuditLogsPage />)} />
              <Route path="gifts"        element={guard([P.GiftsManage], <AdminGiftsPage />)} />
              <Route path="banners"      element={guard([P.BannersManage], <AdminBannersPage />)} />
              <Route path="showrooms"    element={guard([P.ShowroomsManage], <AdminShowroomsPage />)} />
              <Route path="posts"        element={guard([P.PostsManage, P.PostsPublish], <AdminPostsPage />)} />
              <Route path="posts/new"    element={guard([P.PostsManage, P.PostsPublish], <AdminPostEditor />)} />
              <Route path="posts/:id"    element={guard([P.PostsManage, P.PostsPublish], <AdminPostEditor />)} />
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </AuthProvider>
      </ConfirmProvider>
      </PopupProvider>
    </ThemeProvider>
  );
}
