import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { permissionApi } from "@/api/permission.api";
import { userApi } from "@/api/user.api";
import { roleApi } from "@/api/role.api";
import { walletApi } from "@/api/wallet.api";
import { PERMS, roleLabel } from "@/auth/permissions";
import { useConfirm } from "@/components/ui/ConfirmModal";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { getApiErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import type { Role, User, WalletDto } from "@/api/types";

/* ──────────────────────────────────────────────────────────────────────────
 * Admin / Users — quản lý người dùng + thao tác ví
 *
 * Tính năng:
 *  - List users (search by email/tên, lọc theo vai trò — hỗ trợ ?role=CODE)
 *  - Khoá / mở khoá account (changeStatus) — cần users.manage
 *  - Đổi vai trò — cần users.manage (vai trò đặc quyền cần thêm roles.manage)
 *  - Xem chi tiết ví user + nạp tiền / điều chỉnh / khoá ví — cần wallet.manage
 *  - Chỉ có customers.view → chế độ chỉ xem
 *
 * Server là nguồn chuẩn: trả 403 kèm thông điệp tiếng Việt khi thao tác không được phép
 * (gán Super Admin, tự đổi vai trò/khoá mình, sửa tài khoản đặc quyền khi thiếu roles.manage).
 * UI chặn trước các trường hợp biết chắc, và luôn hoàn tác cập nhật lạc quan khi server từ chối.
 * ────────────────────────────────────────────────────────────────────────── */
// ── Role config — dot color + badge style dùng inline style để tránh Tailwind purge ──
interface RoleCfg { dot: string; badge: string; badgeDark: string; }
const ROLE_CFG: Record<string, RoleCfg> = {
  SUPER_ADMIN:   { dot: "#ef4444", badge: "background:#fee2e2;color:#b91c1c",  badgeDark: "background:rgba(239,68,68,.18);color:#fca5a5" },
  ADMIN:         { dot: "#a855f7", badge: "background:#f3e8ff;color:#7e22ce",  badgeDark: "background:rgba(168,85,247,.18);color:#d8b4fe" },
  MANAGER:       { dot: "#3b82f6", badge: "background:#dbeafe;color:#1d4ed8",  badgeDark: "background:rgba(59,130,246,.18);color:#93c5fd" },
  IT:            { dot: "#0ea5e9", badge: "background:#e0f2fe;color:#0369a1",  badgeDark: "background:rgba(14,165,233,.18);color:#7dd3fc" },
  SALES:         { dot: "#06b6d4", badge: "background:#cffafe;color:#0e7490",  badgeDark: "background:rgba(6,182,212,.18);color:#67e8f9"  },
  WAREHOUSE:     { dot: "#f97316", badge: "background:#ffedd5;color:#c2410c",  badgeDark: "background:rgba(249,115,22,.18);color:#fdba74" },
  STOCK_AUDITOR: { dot: "#84cc16", badge: "background:#ecfccb;color:#4d7c0f",  badgeDark: "background:rgba(132,204,22,.18);color:#bef264" },
  SUPPORT:       { dot: "#eab308", badge: "background:#fef9c3;color:#854d0e",  badgeDark: "background:rgba(234,179,8,.18);color:#fde047"  },
  MODERATOR:     { dot: "#6366f1", badge: "background:#e0e7ff;color:#3730a3",  badgeDark: "background:rgba(99,102,241,.18);color:#a5b4fc" },
  VIP:           { dot: "#f59e0b", badge: "background:#fef3c7;color:#92400e",  badgeDark: "background:rgba(245,158,11,.18);color:#fcd34d" },
  PARTNER:       { dot: "#14b8a6", badge: "background:#ccfbf1;color:#115e59",  badgeDark: "background:rgba(20,184,166,.18);color:#5eead4" },
  CUSTOMER:      { dot: "#9ca3af", badge: "background:#f3f4f6;color:#4b5563",  badgeDark: "background:rgba(156,163,175,.18);color:#9ca3af" },
};
const toRoleCode = (s?: string | null) => (s ?? "").trim().toUpperCase().replace(/\s+/g, "_");
function getRoleCfg(code: string): RoleCfg {
  return ROLE_CFG[toRoleCode(code)] ?? ROLE_CFG.CUSTOMER;
}
const badgeStyle = (cfg: RoleCfg) => ({
  background: cfg.badge.split(";")[0].replace("background:", "").trim(),
  color: cfg.badge.split(";")[1].replace("color:", "").trim(),
});

const SUPER_ADMIN = "SUPER_ADMIN";

/** Thông tin vai trò đã chuẩn hoá. RoleDto của backend không có Code → lấy từ ma trận phân quyền nếu xem được, không thì suy từ tên. */
interface RoleMeta {
  id: number;
  code: string;
  label: string;
  active: boolean;
  /** true nếu vai trò có users.manage / roles.manage (hoặc là Super Admin); null = không biết. */
  privileged: boolean | null;
}

/** UpdateUser yêu cầu id + họ/tên (validator) → gửi đủ trường hiện có, chỉ đổi roleId. */
const toUpdatePayload = (u: User, roleId: number): Partial<User> => ({
  id: u.id,
  firstName: u.firstName,
  lastName: u.lastName,
  email: u.email,
  phone: u.phone ?? null,
  gender: u.gender ?? null,
  dateOfBirth: u.dateOfBirth ?? null,
  avatarUrl: u.avatarUrl ?? null,
  roleId,
  isActive: u.isActive,
});

const fullName = (u: User) => `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim();

// ── Badge vai trò (chỉ hiển thị) ──────────────────────────────────────────────
function RoleBadge({ meta, fallbackName, title }: { meta?: RoleMeta; fallbackName?: string | null; title?: string }) {
  const code = meta?.code || toRoleCode(fallbackName) || "CUSTOMER";
  const cfg = getRoleCfg(code);
  return (
    <span title={title}
      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-theme-xs font-semibold"
      style={badgeStyle(cfg)}>
      <span className="h-2 w-2 rounded-full" style={{ background: cfg.dot }} />
      {meta?.label ?? (roleLabel(code, fallbackName) || "—")}
    </span>
  );
}

// ── Inline role selector ──────────────────────────────────────────────────────
function RoleSelector({ user, meta, options, busy, disabledReason, onPick }: {
  user: User;
  meta?: RoleMeta;
  /** Vai trò được phép chọn; `blocked` = lý do không chọn được (hiển thị mờ). */
  options: { meta: RoleMeta; blocked: string | null }[];
  busy: boolean;
  disabledReason: string | null;
  onPick: (role: RoleMeta) => void;
}) {
  const [open, setOpen]   = useState(false);
  const [pos, setPos]     = useState({ top: 0, left: 0 });
  const btnRef            = useRef<HTMLButtonElement>(null);
  const dropRef           = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (
        !btnRef.current?.contains(e.target as Node) &&
        !dropRef.current?.contains(e.target as Node)
      ) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  // Bị khoá (tự sửa mình, Super Admin…) → chỉ hiển thị badge kèm lý do
  if (disabledReason) {
    return <RoleBadge meta={meta} fallbackName={user.roleName} title={disabledReason} />;
  }

  const openDropdown = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (open) { setOpen(false); return; }
    const r = btnRef.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 6, left: r.left });
    setOpen(true);
  };

  const pick = (role: RoleMeta, blocked: string | null, e: React.MouseEvent) => {
    e.stopPropagation();
    if (blocked) return;
    setOpen(false);
    if (role.id === user.roleId) return;
    onPick(role);
  };

  const cfg = getRoleCfg(meta?.code ?? toRoleCode(user.roleName));

  return (
    <>
      {/* Badge button */}
      <button
        ref={btnRef}
        type="button"
        disabled={busy}
        onClick={openDropdown}
        title="Đổi vai trò"
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-theme-xs font-semibold transition-opacity hover:opacity-75 disabled:cursor-wait"
        style={badgeStyle(cfg)}
      >
        <span className="h-2 w-2 rounded-full" style={{ background: cfg.dot }} />
        {meta?.label ?? roleLabel(toRoleCode(user.roleName), user.roleName ?? `Vai trò #${user.roleId}`)}
        {busy
          ? <svg className="h-3 w-3 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
            </svg>
          : <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
        }
      </button>

      {/* Dropdown — fixed to escape overflow:hidden */}
      {open && (
        <div
          ref={dropRef}
          style={{ position: "fixed", top: pos.top, left: pos.left, zIndex: 9999 }}
          className="w-60 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl dark:border-gray-700 dark:bg-gray-900"
          onClick={e => e.stopPropagation()}
        >
          <div className="border-b border-gray-100 px-3 py-2 dark:border-gray-800">
            <p className="text-theme-xs font-semibold text-gray-500">Chọn vai trò</p>
          </div>
          <div className="max-h-64 overflow-y-auto">
            {options.map(({ meta: r, blocked }) => {
              const rcfg = getRoleCfg(r.code);
              const isCurrent = r.id === user.roleId;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={e => pick(r, blocked, e)}
                  disabled={!!blocked}
                  title={blocked ?? undefined}
                  className={cn(
                    "flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45",
                    isCurrent ? "bg-gray-50 dark:bg-white/5" : "hover:bg-gray-50 dark:hover:bg-white/5",
                  )}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: rcfg.dot }} />
                  <span className="flex-1 text-theme-xs font-medium text-gray-700 dark:text-gray-300">
                    {r.label}
                  </span>
                  {isCurrent && (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-brand-500 shrink-0">
                      <polyline points="20 6 9 17 4 12"/>
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function AdminUsersPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const { user: me, hasPermission, isSuperAdmin } = useAuth();
  const canManage = hasPermission(PERMS.UsersManage);
  const canManageRoles = hasPermission(PERMS.RolesManage);
  const canWallet = hasPermission(PERMS.WalletManage);
  const canViewMatrix = hasPermission([PERMS.RolesView, PERMS.RolesManage]);

  const [searchParams, setSearchParams] = useSearchParams();
  const roleFilter = toRoleCode(searchParams.get("role"));

  const [users, setUsers]     = useState<User[]>([]);
  const [roles, setRoles]     = useState<Role[]>([]);
  const [matrixCodes, setMatrixCodes] = useState<Map<number, { code: string; name: string; privileged: boolean }> | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch]   = useState("");
  const [selected, setSelected] = useState<User | null>(null);
  const [busyIds, setBusyIds] = useState<ReadonlySet<number>>(new Set());

  const reload = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [list, roleList, matrix] = await Promise.allSettled([
        userApi.getAll(),
        roleApi.getAll(),
        canViewMatrix ? permissionApi.roles() : Promise.resolve(null),
      ]);
      if (list.status === "fulfilled") setUsers(list.value);
      else toast.error("Không tải được danh sách tài khoản", getApiErrorMessage(list.reason));
      if (roleList.status === "fulfilled") setRoles(roleList.value);
      if (matrix.status === "fulfilled" && matrix.value) {
        setMatrixCodes(new Map(matrix.value.map((r) => [r.roleId, {
          code: r.roleCode,
          name: r.roleName,
          privileged: r.isLocked || r.permissions.includes(PERMS.UsersManage) || r.permissions.includes(PERMS.RolesManage),
        }])));
      }
    } finally {
      setLoading(false);
    }
  }, [toast, canViewMatrix]);

  useEffect(() => { void reload(); }, [reload]);

  /** roleId → thông tin vai trò đã chuẩn hoá (mã, nhãn tiếng Việt, đặc quyền). */
  const roleMeta = useMemo(() => {
    const map = new Map<number, RoleMeta>();
    for (const r of roles) {
      const fromMatrix = matrixCodes?.get(r.id);
      const code = toRoleCode(fromMatrix?.code || r.code || r.name);
      map.set(r.id, {
        id: r.id,
        code,
        label: roleLabel(code, r.name),
        active: (r as Role & { isActive?: boolean }).isActive !== false,
        privileged: code === SUPER_ADMIN ? true : fromMatrix ? fromMatrix.privileged : null,
      });
    }
    // Vai trò có trong ma trận nhưng không có trong /roles (phòng hờ)
    matrixCodes?.forEach((m, id) => {
      if (!map.has(id)) {
        const code = toRoleCode(m.code);
        map.set(id, { id, code, label: roleLabel(code, m.name), active: true, privileged: m.privileged });
      }
    });
    return map;
  }, [roles, matrixCodes]);

  const metaOf = (u: User) => roleMeta.get(u.roleId);

  /** Lý do không được đổi vai trò / khoá tài khoản này (null = được). Server vẫn kiểm tra lại. */
  const blockReason = (u: User): string | null => {
    if (!canManage) return "Chế độ chỉ xem: cần quyền “Quản lý tài khoản”.";
    if (me && u.id === me.id) return "Không thể tự đổi vai trò hoặc khoá tài khoản của chính mình.";
    const m = metaOf(u);
    if (m?.code === SUPER_ADMIN && !isSuperAdmin) return "Chỉ Super Admin được sửa tài khoản Super Admin.";
    if (m?.privileged && !canManageRoles && !isSuperAdmin)
      return "Tài khoản này có quyền quản trị; cần quyền “Chỉnh phân quyền” để sửa.";
    return null;
  };

  const roleOptions = useMemo(() => [...roleMeta.values()]
    .filter((r) => r.active && (isSuperAdmin || r.code !== SUPER_ADMIN))
    .map((r) => ({
      meta: r,
      blocked: r.privileged && !canManageRoles && !isSuperAdmin
        ? "Vai trò có quyền quản trị tài khoản/phân quyền; cần quyền “Chỉnh phân quyền” để gán."
        : null,
    })), [roleMeta, isSuperAdmin, canManageRoles]);

  const setBusy = (id: number, on: boolean) =>
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id); else next.delete(id);
      return next;
    });

  /** Cập nhật lạc quan một user trong danh sách (gọi lại với giá trị cũ để hoàn tác). */
  const patchUser = (id: number, patch: Partial<User>) =>
    setUsers((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  const changeRole = async (u: User, role: RoleMeta) => {
    const from = metaOf(u)?.label ?? roleLabel(toRoleCode(u.roleName), u.roleName);
    const ok = await confirm({
      title: "Đổi vai trò?",
      message: `${fullName(u) || u.email}: ${from} → ${role.label}. Quyền mới có hiệu lực ngay.`,
      confirmLabel: "Đổi vai trò",
      variant: "warning",
    });
    if (!ok) return;

    const before = { roleId: u.roleId, roleName: u.roleName };
    patchUser(u.id, { roleId: role.id, roleName: role.label });
    setBusy(u.id, true);
    try {
      await userApi.update(u.id, toUpdatePayload(u, role.id));
      toast.success(`Đã đổi vai trò → ${role.label}`, u.email);
      void reload(true);
    } catch (err) {
      patchUser(u.id, before);
      toast.error("Đổi vai trò thất bại", getApiErrorMessage(err));
    } finally {
      setBusy(u.id, false);
    }
  };

  const toggleActive = async (u: User) => {
    const next = !u.isActive;
    if (!next) {
      const ok = await confirm({
        title: "Khoá tài khoản?",
        message: `${fullName(u) || u.email} sẽ không đăng nhập được cho tới khi được mở khoá.`,
        confirmLabel: "Khoá",
        variant: "danger",
      });
      if (!ok) return;
    }
    patchUser(u.id, { isActive: next });
    setBusy(u.id, true);
    try {
      await userApi.changeStatus(u.id, next);
      toast.success(next ? "Đã mở khoá tài khoản" : "Đã khoá tài khoản", u.email);
      void reload(true);
    } catch (e) {
      patchUser(u.id, { isActive: u.isActive });
      toast.error("Thao tác thất bại", getApiErrorMessage(e));
    } finally {
      setBusy(u.id, false);
    }
  };

  const setRoleFilter = (code: string) => {
    const next = new URLSearchParams(searchParams);
    if (code) next.set("role", code); else next.delete("role");
    setSearchParams(next, { replace: true });
  };

  const filtered = users.filter((u) => {
    if (roleFilter && metaOf(u)?.code !== roleFilter && toRoleCode(u.roleName) !== roleFilter) return false;
    if (!search.trim()) return true;
    const s = search.toLowerCase();
    return (
      (u.email ?? "").toLowerCase().includes(s) ||
      (u.firstName ?? "").toLowerCase().includes(s) ||
      (u.lastName ?? "").toLowerCase().includes(s) ||
      (u.phone ?? "").includes(s)
    );
  });

  const filterOptions = [...roleMeta.values()].sort((a, b) => a.label.localeCompare(b.label, "vi"));
  const showActions = canManage || canWallet;
  const colCount = showActions ? 7 : 6;

  return (
    <div className="space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Quản lý người dùng</h1>
          <p className="text-theme-sm text-gray-500 dark:text-gray-400">
            Tổng {users.length} tài khoản{roleFilter ? ` · đang lọc ${filtered.length}` : ""}
            {canWallet && " · Click “Ví” để thao tác số dư"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Lọc theo vai trò"
            className="h-10 rounded-lg border border-gray-200 bg-white px-3 text-theme-sm text-gray-700 focus:border-brand-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
            <option value="">Tất cả vai trò</option>
            {filterOptions.map((r) => <option key={r.id} value={r.code}>{r.label}</option>)}
            {roleFilter && !filterOptions.some((r) => r.code === roleFilter) && (
              <option value={roleFilter}>{roleLabel(roleFilter)}</option>
            )}
          </select>
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo email / tên / SĐT..."
            className="h-10 w-72 rounded-lg border border-gray-200 bg-white px-3 text-theme-sm text-gray-700 focus:border-brand-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200" />
        </div>
      </div>

      {!canManage && (
        <div className="rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-theme-sm text-warning-700 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-400">
          Chế độ chỉ xem. Cần quyền “Quản lý tài khoản” để khoá/mở khoá hoặc đổi vai trò.
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        <div className="overflow-x-auto">
          <table className="w-full text-theme-sm">
            <thead className="bg-gray-50 text-left text-theme-xs uppercase text-gray-500 dark:bg-gray-800/50 dark:text-gray-400">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Họ tên</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">SĐT</th>
                <th className="px-4 py-3">Vai trò</th>
                <th className="px-4 py-3">Trạng thái</th>
                {showActions && <th className="px-4 py-3 text-right">Hành động</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={colCount} className="p-8 text-center text-gray-400">Đang tải...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={colCount} className="p-8 text-center text-gray-400">Không có tài khoản nào</td></tr>
              ) : filtered.map((u) => {
                const isMe = !!me && u.id === me.id;
                const reason = blockReason(u);
                const busy = busyIds.has(u.id);
                return (
                  <tr key={u.id} className="border-t border-gray-100 dark:border-gray-800">
                    <td className="px-4 py-3 text-gray-500">{u.id}</td>
                    <td className="px-4 py-3 font-medium text-gray-800 dark:text-white/90">
                      {fullName(u) || "—"}
                      {isMe && (
                        <span className="ml-1.5 rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
                          Bạn
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-300">{u.email}</td>
                    <td className="px-4 py-3 text-gray-500">{u.phone ?? "—"}</td>
                    <td className="px-4 py-3">
                      {canManage ? (
                        <RoleSelector
                          user={u}
                          meta={metaOf(u)}
                          options={roleOptions}
                          busy={busy}
                          disabledReason={reason}
                          onPick={(role) => void changeRole(u, role)}
                        />
                      ) : (
                        <RoleBadge meta={metaOf(u)} fallbackName={u.roleName} />
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {u.isActive ? (
                        <span className="rounded bg-success-50 px-2 py-0.5 text-theme-xs text-success-600 dark:bg-success-500/15 dark:text-success-500">Hoạt động</span>
                      ) : (
                        <span className="rounded bg-error-50 px-2 py-0.5 text-theme-xs text-error-600 dark:bg-error-500/15 dark:text-error-500">Đã khoá</span>
                      )}
                    </td>
                    {showActions && (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {canWallet && (
                          <button type="button" onClick={() => setSelected(u)}
                            className="rounded-lg border border-gray-200 px-3 py-1 text-theme-xs text-gray-700 hover:border-brand-300 hover:text-brand-500 dark:border-gray-700 dark:text-gray-300">
                            Ví
                          </button>
                        )}
                        {canManage && (
                          <span title={reason ?? undefined} className="ml-2 inline-block">
                            <button type="button" onClick={() => void toggleActive(u)}
                              disabled={!!reason || busy}
                              className={`rounded-lg px-3 py-1 text-theme-xs text-white disabled:cursor-not-allowed disabled:opacity-40 ${u.isActive ? "bg-error-500 hover:bg-error-600" : "bg-success-500 hover:bg-success-600"}`}>
                              {u.isActive ? "Khoá" : "Mở khoá"}
                            </button>
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {selected && canWallet && (
        <WalletDrawer user={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}

/* ──────── WalletDrawer: panel nạp/điều chỉnh ví user ───────── */
function WalletDrawer({ user, onClose }: { user: User; onClose: () => void }) {
  const toast = useToast();
  const [wallet, setWallet] = useState<WalletDto | null>(null);
  const [topupAmount, setTopupAmount]   = useState("");
  const [topupNote, setTopupNote]       = useState("");
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustNote, setAdjustNote]     = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setWallet(await walletApi.getUserWallet(user.id));
    } catch (e) {
      toast.error("Không tải được ví", getApiErrorMessage(e));
    }
  };
  useEffect(() => { void load(); }, [user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const fmt = (v: number) => v.toLocaleString("vi-VN") + " ₫";

  const onTopup = async () => {
    const amt = Number(topupAmount);
    if (!amt || amt <= 0) { toast.warning("Số tiền > 0"); return; }
    setBusy(true);
    try {
      await walletApi.topUp({ userId: user.id, amount: amt, note: topupNote || undefined });
      toast.success("Đã nạp", `+${fmt(amt)} cho ${user.email}`);
      setTopupAmount(""); setTopupNote("");
      void load();
    } catch (e) { toast.error("Nạp thất bại", getApiErrorMessage(e)); }
    finally { setBusy(false); }
  };

  const onAdjust = async () => {
    const amt = Number(adjustAmount);
    if (!amt) { toast.warning("Số tiền khác 0"); return; }
    if (!adjustNote.trim()) { toast.warning("Phải có lý do điều chỉnh"); return; }
    setBusy(true);
    try {
      await walletApi.adjust({ userId: user.id, amount: amt, note: adjustNote.trim() });
      toast.success("Đã điều chỉnh", `${amt > 0 ? "+" : ""}${fmt(amt)}`);
      setAdjustAmount(""); setAdjustNote("");
      void load();
    } catch (e) { toast.error("Điều chỉnh thất bại", getApiErrorMessage(e)); }
    finally { setBusy(false); }
  };

  const onLock = async (isLocked: boolean) => {
    setBusy(true);
    try {
      await walletApi.setLock(user.id, { isLocked, reason: isLocked ? "Admin lock" : undefined });
      toast.success(isLocked ? "Đã khoá ví" : "Đã mở khoá ví");
      void load();
    } catch (e) { toast.error("Thao tác thất bại", getApiErrorMessage(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="flex-1 bg-black/40" onClick={onClose} />
      <div className="w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl dark:bg-gray-900">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Ví của {user.email}</h2>
            <p className="text-theme-xs text-gray-500">{fullName(user)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="text-2xl text-gray-400 hover:text-gray-700 dark:hover:text-white">×</button>
        </div>

        <div className="mt-5 rounded-2xl bg-gradient-to-br from-brand-500 to-purple-600 p-5 text-white">
          <p className="text-theme-xs opacity-80">Số dư hiện tại</p>
          <p className="mt-1 text-3xl font-bold">{wallet ? fmt(wallet.balance) : "..."}</p>
          <div className="mt-3 flex gap-4 text-theme-xs opacity-90">
            <span>Tổng nạp: {wallet ? fmt(wallet.lifetimeTopUp) : "—"}</span>
            <span>Tổng chi: {wallet ? fmt(wallet.lifetimeSpent) : "—"}</span>
          </div>
          {wallet?.isLocked && <p className="mt-2 text-theme-xs bg-error-600/40 px-2 py-1 rounded">🔒 Đang khoá: {wallet.lockReason}</p>}
        </div>

        {/* Top-up */}
        <div className="mt-5 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
          <h3 className="font-semibold">Nạp trực tiếp</h3>
          <p className="text-theme-xs text-gray-500">Cộng tiền vào ví — ghi log như giao dịch nạp thật.</p>
          <input value={topupAmount} onChange={(e) => setTopupAmount(e.target.value)}
            type="number" placeholder="Số tiền (đ)"
            className="mt-2 h-9 w-full rounded-lg border border-gray-200 px-3 text-theme-sm dark:border-gray-700 dark:bg-gray-800" />
          <input value={topupNote} onChange={(e) => setTopupNote(e.target.value)}
            placeholder="Ghi chú (tuỳ chọn)"
            className="mt-2 h-9 w-full rounded-lg border border-gray-200 px-3 text-theme-sm dark:border-gray-700 dark:bg-gray-800" />
          <button type="button" onClick={() => void onTopup()} disabled={busy}
            className="mt-2 h-9 w-full rounded-lg bg-brand-500 text-theme-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
            Nạp tiền
          </button>
        </div>

        {/* Adjust */}
        <div className="mt-4 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
          <h3 className="font-semibold">Điều chỉnh số dư</h3>
          <p className="text-theme-xs text-gray-500">Số dương = cộng · Số âm = trừ. Phải có lý do.</p>
          <input value={adjustAmount} onChange={(e) => setAdjustAmount(e.target.value)}
            type="number" placeholder="Số tiền ± (đ)"
            className="mt-2 h-9 w-full rounded-lg border border-gray-200 px-3 text-theme-sm dark:border-gray-700 dark:bg-gray-800" />
          <input value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)}
            placeholder="Lý do *"
            className="mt-2 h-9 w-full rounded-lg border border-gray-200 px-3 text-theme-sm dark:border-gray-700 dark:bg-gray-800" />
          <button type="button" onClick={() => void onAdjust()} disabled={busy}
            className="mt-2 h-9 w-full rounded-lg bg-warning-500 text-theme-sm font-semibold text-white hover:bg-warning-600 disabled:opacity-50">
            Điều chỉnh
          </button>
        </div>

        {/* Lock */}
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => void onLock(!wallet?.isLocked)} disabled={busy || !wallet}
            className={`flex-1 h-9 rounded-lg text-theme-sm font-semibold text-white ${wallet?.isLocked ? "bg-success-500 hover:bg-success-600" : "bg-error-500 hover:bg-error-600"} disabled:opacity-50`}>
            {wallet?.isLocked ? "🔓 Mở khoá ví" : "🔒 Khoá ví"}
          </button>
        </div>
      </div>
    </div>
  );
}
