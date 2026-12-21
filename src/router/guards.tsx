import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { roleLabel } from "@/auth/permissions";

interface Props {
  children: React.ReactNode;
}

export function RequireAuth({ children }: Props) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullscreenSpinner />;
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/auth/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }
  return <>{children}</>;
}

/** Vào khu /admin: cần đăng nhập và có ít nhất một quyền quản trị. */
export function RequireAdmin({ children }: Props) {
  const { isAuthenticated, isStaff, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullscreenSpinner />;
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/auth/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }
  if (!isStaff) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/** Chặn một trang quản trị theo quyền: cần ÍT NHẤT MỘT trong các quyền. */
export function RequirePermission({ any, children }: { any: readonly string[]; children: React.ReactNode }) {
  const { hasPermission, loading } = useAuth();
  if (loading) return <FullscreenSpinner />;
  if (!hasPermission(any)) return <ForbiddenPanel />;
  return <>{children}</>;
}

export function ForbiddenPanel() {
  const { roleCode, user } = useAuth();
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-orange-400">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 1l9 4v6c0 5.55-3.84 10.74-9 12-5.16-1.26-9-6.45-9-12V5l9-4z" />
            <path d="M12 8v4M12 16h.01" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">Không có quyền truy cập</h2>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
          Vai trò <b>{roleLabel(roleCode, user?.role)}</b> chưa được cấp quyền cho trang này.
          Liên hệ quản trị viên nếu bạn cần truy cập.
        </p>
        <Link
          to="/admin"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-lg bg-brand-500 px-4 text-sm font-medium text-white hover:bg-brand-600"
        >
          Về trang quản trị
        </Link>
      </div>
    </div>
  );
}

function FullscreenSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-gray-200 border-t-brand-500 dark:border-gray-700 dark:border-t-brand-400" />
    </div>
  );
}
