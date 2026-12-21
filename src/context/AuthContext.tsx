import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { authApi } from "@/api/auth.api";
import { cartApi, type MergeIssue } from "@/api/cart.api";
import { guestCart } from "@/utils/guestCart";
import { Modal } from "@/components/ui/Modal";
import { authStorage } from "@/api/client";
import { permissionApi, type MyPermissions } from "@/api/permission.api";
import { useToast } from "@/context/ToastContext";
import type {
  AuthResponse,
  LoginRequest,
  UserSummary,
} from "@/api/types";

// ── Phân quyền ──────────────────────────────────────────────────────────────
// Quyền lấy từ server (GET /api/v1/permissions/me — bảng RolePermissions, chỉnh ở trang "Phân quyền").
// FE chỉ dùng để ẩn/hiện menu & nút; mọi API quản trị đều được server kiểm tra lại.
export type { Permission } from "@/auth/permissions";

interface AuthCtx {
  user: UserSummary | null;
  isAuthenticated: boolean;
  /** Nhân viên có ít nhất một quyền quản trị (được vào /admin). Giữ tên cũ để tương thích. */
  isAdmin: boolean;
  isStaff: boolean;
  isSuperAdmin: boolean;
  roleCode: string | null;
  permissions: ReadonlySet<string>;
  loading: boolean;
  /** true nếu có ÍT NHẤT MỘT trong các quyền truyền vào. */
  hasPermission: (p: string | readonly string[]) => boolean;
  /** Tải lại quyền từ server (sau khi đổi phân quyền). */
  reloadPermissions: () => Promise<void>;
  /** Trả về user kèm isStaff để trang đăng nhập biết có chuyển vào /admin không. */
  login: (body: LoginRequest) => Promise<UserSummary & { isStaff: boolean }>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthCtx | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [access, setAccess] = useState<MyPermissions | null>(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();
  const [issues, setIssues] = useState<MergeIssue[]>([]);

  const loadPermissions = useCallback(async () => {
    try {
      setAccess(await permissionApi.me());
    } catch {
      setAccess(null);
    }
  }, []);

  // Quyền có thể bị đổi trên trang "Phân quyền" → tải lại khi quay lại tab
  useEffect(() => {
    if (!user) return;
    const onFocus = () => { void loadPermissions(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [user, loadPermissions]);

  // Lắng nghe auth:session-expired — hiện Toast thay vì hard redirect
  useEffect(() => {
    const handler = () => {
      setUser(null);
      toast.warning(
        "Phiên đăng nhập hết hạn",
        "Vui lòng đăng nhập lại để tiếp tục.",
      );
    };
    window.addEventListener("auth:session-expired", handler);
    return () => window.removeEventListener("auth:session-expired", handler);
  }, [toast]);

  // On mount: if we have a token, fetch /me to hydrate the user.
  useEffect(() => {
    const stored = authStorage.get();
    if (!stored?.accessToken) {
      setLoading(false);
      return;
    }
    authApi
      .me()
      .then(async (me) => {
        setUser(me);
        await loadPermissions();
      })
      .catch(() => {
        authStorage.clear();
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [loadPermissions]);

  const mergeGuestCart = async () => {
    const items = guestCart.get();
    if (!items.length) return;
    try {
      const result = await cartApi.merge(items.map(({productId, variantId, quantity}) => ({
        productId, variantId: variantId ?? null, quantity,
      })));
      guestCart.clear();
      setIssues(result.issues ?? []);
    } catch {
      toast.warning("Chưa thể gộp giỏ hàng", "Giỏ khách vẫn được lưu trên thiết bị. Đăng nhập lại để thử gộp.");
    }
  };

  const persistAuth = async (res: AuthResponse) => {
    authStorage.set({
      accessToken: res.accessToken,
      refreshToken: res.refreshToken,
      accessTokenExpiration: res.accessTokenExpiration,
    });
    await mergeGuestCart();
    setUser(res.user);
    return res.user;
  };

  const login = useCallback(async (body: LoginRequest) => {
    const res = await authApi.login(body);
    const u = await persistAuth(res);
    const perms = await permissionApi.me().catch(() => null);
    setAccess(perms);
    return { ...u, isStaff: !!perms?.isStaff };
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      /* still clear local */
    }
    authStorage.clear();
    setUser(null);
    setAccess(null);
  }, []);

  const refresh = useCallback(async () => {
    const me = await authApi.me();
    setUser(me);
    await loadPermissions();
  }, [loadPermissions]);

  const permissions = useMemo<ReadonlySet<string>>(
    () => new Set(user ? access?.permissions ?? [] : []),
    [user, access],
  );

  const hasPermission = useCallback((p: string | readonly string[]): boolean => {
    const list = typeof p === "string" ? [p] : p;
    return list.some((x) => permissions.has(x));
  }, [permissions]);

  const value = useMemo<AuthCtx>(
    () => {
      const isStaff = !!user && !!access?.isStaff;
      return {
        user,
        isAuthenticated: !!user,
        isAdmin: isStaff,
        isStaff,
        isSuperAdmin: !!user && !!access?.isSuperAdmin,
        roleCode: user ? access?.roleCode ?? null : null,
        permissions,
        loading,
        hasPermission,
        reloadPermissions: loadPermissions,
        login,
        logout,
        refresh,
      };
    },
    [user, access, permissions, loading, hasPermission, loadPermissions, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>
    {children}
    <Modal open={issues.length > 0} onClose={() => setIssues([])} title="Một số sản phẩm chưa được gộp đủ"
      footer={<button type="button" onClick={() => setIssues([])} className="rounded-lg bg-brand-600 px-4 py-2 text-white">Đã hiểu</button>}>
      <ul className="space-y-3 text-sm dark:text-gray-100">
        {issues.map((issue, i) => <li key={i}>
          <strong>Sản phẩm #{issue.productId}{issue.variantId != null && " · Phiên bản #" + issue.variantId}</strong>
          <p>Đã thêm {issue.acceptedQuantity}/{issue.requestedQuantity}. {issue.reason}</p>
        </li>)}
      </ul>
    </Modal>
  </AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
