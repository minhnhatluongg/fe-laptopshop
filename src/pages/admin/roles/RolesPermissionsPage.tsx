import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Check, ExternalLink, Info, Lock, RefreshCw, RotateCcw, Save, Search, ShieldCheck, Undo2, Users, X,
} from "lucide-react";
import {
  permissionApi, type PermissionGroup, type RolePermissions,
} from "@/api/permission.api";
import { PERMS, roleLabel } from "@/auth/permissions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmModal";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { getApiErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";

/* ──────────────────────────────────────────────────────────────────────────
 * Admin / Phân quyền — ma trận vai trò × quyền
 *  GET  /api/v1/permissions/catalog   (roles.view | roles.manage)
 *  GET  /api/v1/permissions/roles     (roles.view | roles.manage)
 *  PUT  /api/v1/permissions/roles/:id (roles.manage) — thay toàn bộ tập quyền của vai trò
 * Server là nguồn chuẩn: mọi ràng buộc ở đây chỉ để giao diện dễ hiểu, server kiểm tra lại.
 * ────────────────────────────────────────────────────────────────────────── */

const OWN_ROLE_MSG = "Không thể tự chỉnh quyền vai trò của mình";
const NOT_HELD_MSG = "Bạn không có quyền này nên không thể bật/tắt";

/** Mô tả vai trò bằng lời thường (hiển thị trong bảng chi tiết). */
const ROLE_SUMMARY: Record<string, string> = {
  SUPER_ADMIN: "Toàn quyền hệ thống. Luôn có mọi quyền và không thể chỉnh.",
  ADMIN: "Quản trị toàn bộ cửa hàng, mặc định có mọi quyền.",
  MANAGER: "Quản lý vận hành cửa hàng; mặc định không chỉnh phân quyền và cấu hình hệ thống.",
  IT: "Quản lý tài khoản và hệ thống, xem nhật ký; mặc định chỉ xem phân quyền.",
  SALES: "Bán hàng: xử lý đơn, chăm sóc khách, mã giảm giá và quà tặng.",
  WAREHOUSE: "Thủ kho: tồn kho, nhà cung cấp, phiếu nhập, nhận hàng, đóng gói giao hàng và duyệt phiếu kiểm kho.",
  STOCK_AUDITOR: "Kiểm kho: đếm hàng, lập và gửi phiếu kiểm kho. Không tự điều chỉnh tồn kho — Thủ kho hoặc Quản lý duyệt phiếu.",
  MODERATOR: "Nhập liệu & nội dung: sản phẩm, danh mục, thương hiệu, banner, showroom, bài viết.",
  SUPPORT: "Chăm sóc khách hàng: xem đơn, xử lý đổi trả, kiểm duyệt đánh giá, gửi thông báo.",
  CUSTOMER: "Tài khoản khách mua hàng, không có quyền quản trị.",
  VIP: "Khách hàng thân thiết, không có quyền quản trị.",
  PARTNER: "Đối tác, không có quyền quản trị.",
};

const fold = (s?: string | null) =>
  (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>) {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}

interface RoleView {
  role: RolePermissions;
  label: string;
  saved: Set<string>;
  draft: Set<string>;
  defaults: Set<string>;
  dirty: boolean;
  isOwn: boolean;
  /** Cột có chỉnh được không (chưa xét từng quyền). */
  editable: boolean;
  /** Lý do cột bị khoá (tooltip). */
  lockReason: string | null;
}

// ── Checkbox 3 trạng thái cho hàng nhóm ───────────────────────────────────────
function TriCheckbox({ checked, indeterminate, disabled, onChange, title, ariaLabel }: {
  checked: boolean;
  indeterminate: boolean;
  disabled?: boolean;
  onChange: () => void;
  title?: string;
  ariaLabel: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      title={title}
      aria-label={ariaLabel}
      className="h-4 w-4 cursor-pointer accent-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
    />
  );
}

// ── Bảng chi tiết vai trò (panel bên phải) ────────────────────────────────────
function RoleDetailPanel({ role, catalog, dirty, canViewUsers, onClose }: {
  role: RolePermissions;
  catalog: PermissionGroup[];
  dirty: boolean;
  canViewUsers: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const has = new Set(role.permissions);
  const total = catalog.reduce((n, g) => n + g.permissions.length, 0);
  const code = role.roleCode?.toUpperCase() ?? "";

  return (
    <div className="fixed inset-0 z-[100] flex" role="dialog" aria-modal="true"
      aria-label={`Chi tiết vai trò ${roleLabel(role.roleCode, role.roleName)}`}>
      <div className="flex-1 bg-gray-900/40 backdrop-blur-sm" onClick={onClose} />
      <aside className="custom-scrollbar flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-gray-200 bg-white shadow-2xl dark:border-gray-800 dark:bg-gray-900">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-6 py-5 dark:border-gray-800">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900 dark:text-white">
              {role.isLocked && <Lock className="h-4 w-4 text-warning-500" />}
              {roleLabel(role.roleCode, role.roleName)}
            </h2>
            <p className="mt-0.5 font-mono text-theme-xs text-gray-400">{role.roleCode}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge color="light" startIcon={<Users className="h-3 w-3" />}>{role.userCount} tài khoản</Badge>
              {role.isLocked && <Badge color="warning">Toàn quyền</Badge>}
              {role.isCustomerRole && <Badge color="info">Vai trò khách hàng</Badge>}
              {!role.isActive && <Badge color="error">Đã tắt</Badge>}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng"
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/5 dark:hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 px-6 py-5">
          {ROLE_SUMMARY[code] && (
            <p className="text-theme-sm text-gray-600 dark:text-gray-300">{ROLE_SUMMARY[code]}</p>
          )}

          {dirty && (
            <div className="rounded-xl border border-warning-200 bg-warning-50 px-3 py-2 text-theme-xs text-warning-700 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-400">
              Vai trò này đang có thay đổi chưa lưu. Danh sách dưới đây là quyền đã lưu.
            </div>
          )}

          {role.isCustomerRole ? (
            <p className="text-theme-sm text-gray-500 dark:text-gray-400">
              Vai trò khách hàng không có quyền quản trị.
            </p>
          ) : (
            <>
              <p className="text-theme-sm text-gray-500 dark:text-gray-400">
                Có <b className="text-gray-800 dark:text-white/90">{role.permissions.length}</b>/{total} quyền.
              </p>
              {catalog.map((g) => {
                const granted = g.permissions.filter((p) => has.has(p.code));
                return (
                  <section key={g.key}>
                    <h3 className="mb-2 flex items-center justify-between text-theme-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      {g.name}
                      <span className="font-normal normal-case tracking-normal text-gray-400">
                        {granted.length}/{g.permissions.length}
                      </span>
                    </h3>
                    {granted.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-gray-200 px-3 py-2 text-theme-xs text-gray-400 dark:border-gray-800">
                        Không có quyền nào trong nhóm này.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {granted.map((p) => (
                          <li key={p.code} className="flex gap-2.5 rounded-lg bg-gray-50 px-3 py-2 dark:bg-white/[0.03]">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-success-500" />
                            <div className="min-w-0">
                              <p className="text-theme-sm font-medium text-gray-800 dark:text-white/90">{p.name}</p>
                              <p className="text-theme-xs text-gray-500 dark:text-gray-400">{p.description}</p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </>
          )}
        </div>

        {canViewUsers && (
          <div className="border-t border-gray-100 px-6 py-4 dark:border-gray-800">
            <Link to={`/admin/users?role=${encodeURIComponent(role.roleCode)}`}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-brand-500 px-4 text-theme-sm font-medium text-white hover:bg-brand-600">
              <ExternalLink className="h-4 w-4" />
              Xem tài khoản
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function RolesPermissionsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    hasPermission, permissions: myPerms, roleCode: myRoleCode, isSuperAdmin, reloadPermissions,
  } = useAuth();
  const canManage = hasPermission(PERMS.RolesManage);
  const canViewUsers = hasPermission([PERMS.CustomersView, PERMS.UsersManage]);

  const [catalog, setCatalog] = useState<PermissionGroup[]>([]);
  const [roles, setRoles] = useState<RolePermissions[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string[]>>({});
  const [savingIds, setSavingIds] = useState<ReadonlySet<number>>(new Set());
  const [detailRoleId, setDetailRoleId] = useState<number | null>(null);
  const [query, setQuery] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [cat, matrix] = await Promise.all([permissionApi.catalog(), permissionApi.roles()]);
      setCatalog(cat);
      setRoles(matrix);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Không tải được ma trận phân quyền.");
      setError(msg);
      toast.error("Không tải được phân quyền", msg);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { void load(); }, [load]);

  const allCodes = useMemo(
    () => catalog.flatMap((g) => g.permissions.map((p) => p.code)),
    [catalog],
  );

  // Bỏ các bản nháp đã trùng với dữ liệu đã lưu (sau khi tải lại)
  useEffect(() => {
    setDrafts((prev) => {
      let changed = false;
      const next: Record<number, string[]> = {};
      for (const [key, list] of Object.entries(prev)) {
        const role = roles.find((r) => r.roleId === Number(key));
        if (!role || sameSet(new Set(list), new Set(role.permissions))) { changed = true; continue; }
        next[Number(key)] = list;
      }
      return changed ? next : prev;
    });
  }, [roles]);

  const staffRoles = useMemo(() => roles.filter((r) => !r.isCustomerRole), [roles]);
  const customerRoles = useMemo(() => roles.filter((r) => r.isCustomerRole), [roles]);

  const views: RoleView[] = useMemo(() => staffRoles.map((role) => {
    const saved = new Set(role.permissions);
    const draftList = drafts[role.roleId];
    const draft = draftList ? new Set(draftList) : saved;
    const isOwn = !!myRoleCode && role.roleCode?.toUpperCase() === myRoleCode.toUpperCase();
    const lockReason = role.isLocked ? "Super Admin luôn có toàn bộ quyền, không thể chỉnh"
      : !canManage ? "Bạn chỉ có quyền xem phân quyền"
      : isOwn && !isSuperAdmin ? OWN_ROLE_MSG
      : null;
    return {
      role,
      label: roleLabel(role.roleCode, role.roleName),
      saved,
      draft,
      defaults: new Set(role.defaultPermissions),
      dirty: !sameSet(draft, saved),
      isOwn,
      editable: lockReason === null,
      lockReason,
    };
  }), [staffRoles, drafts, myRoleCode, canManage, isSuperAdmin]);

  const dirtyViews = views.filter((v) => v.dirty);
  const dirtyCount = dirtyViews.length;
  const saving = savingIds.size > 0;

  const cellEditable = useCallback(
    (v: RoleView, code: string) => v.editable && (isSuperAdmin || myPerms.has(code)),
    [isSuperAdmin, myPerms],
  );

  // ── Draft helpers ──
  const setDraft = (role: RolePermissions, next: Set<string>) => {
    setDrafts((prev) => {
      const copy = { ...prev };
      if (sameSet(next, new Set(role.permissions))) delete copy[role.roleId];
      else copy[role.roleId] = allCodes.filter((c) => next.has(c));
      return copy;
    });
  };

  const toggleCell = (v: RoleView, code: string) => {
    if (!cellEditable(v, code) || savingIds.has(v.role.roleId)) return;
    const next = new Set(v.draft);
    if (next.has(code)) next.delete(code); else next.add(code);
    setDraft(v.role, next);
  };

  const toggleGroup = (v: RoleView, group: PermissionGroup) => {
    if (savingIds.has(v.role.roleId)) return;
    const codes = group.permissions.map((p) => p.code).filter((c) => cellEditable(v, c));
    if (codes.length === 0) return;
    const allOn = codes.every((c) => v.draft.has(c));
    const next = new Set(v.draft);
    for (const c of codes) {
      if (allOn) next.delete(c); else next.add(c);
    }
    setDraft(v.role, next);
  };

  const applyDefaults = (v: RoleView) => {
    const next = new Set(v.draft);
    let skipped = 0;
    for (const c of allCodes) {
      const want = v.defaults.has(c);
      if (want === next.has(c)) continue;
      if (!cellEditable(v, c)) { skipped++; continue; }
      if (want) next.add(c); else next.delete(c);
    }
    setDraft(v.role, next);
    if (skipped > 0) {
      toast.info("Chưa áp dụng hết quyền mặc định", `${skipped} quyền không đổi được vì bạn không có quyền đó.`);
    }
  };

  const undo = (roleId: number) =>
    setDrafts((prev) => {
      const copy = { ...prev };
      delete copy[roleId];
      return copy;
    });

  // ── Save ──
  const saveViews = async (targets: RoleView[]) => {
    const list = targets.filter((v) => v.dirty && v.editable);
    if (list.length === 0) return;
    setSavingIds(new Set(list.map((v) => v.role.roleId)));
    let okCount = 0;
    for (const v of list) {
      const perms = allCodes.filter((c) => v.draft.has(c));
      const added = perms.filter((c) => !v.saved.has(c)).length;
      const removed = [...v.saved].filter((c) => !v.draft.has(c)).length;
      try {
        const updated = await permissionApi.updateRole(v.role.roleId, perms);
        okCount++;
        setRoles((prev) => prev.map((r) => (r.roleId === updated.roleId ? updated : r)));
        undo(v.role.roleId);
        toast.success(
          "Đã lưu phân quyền",
          `${v.label}: ${added} quyền bật, ${removed} quyền tắt. Có hiệu lực ngay.`,
        );
      } catch (err) {
        toast.error(`Không lưu được quyền của ${v.label}`, getApiErrorMessage(err));
      } finally {
        setSavingIds((prev) => {
          const next = new Set(prev);
          next.delete(v.role.roleId);
          return next;
        });
      }
    }
    if (okCount > 0) {
      await load(true);
      await reloadPermissions();
    }
  };

  const undoAll = async () => {
    const ok = await confirm({
      title: "Hoàn tác mọi thay đổi?",
      message: `Bỏ thay đổi chưa lưu ở ${dirtyCount} vai trò.`,
      confirmLabel: "Hoàn tác",
      variant: "warning",
    });
    if (ok) setDrafts({});
  };

  const reload = async () => {
    if (dirtyCount > 0) {
      const ok = await confirm({
        title: "Tải lại ma trận?",
        message: "Các thay đổi chưa lưu sẽ bị bỏ.",
        confirmLabel: "Tải lại",
        variant: "warning",
      });
      if (!ok) return;
      setDrafts({});
    }
    await load();
  };

  // ── Cảnh báo khi rời trang mà còn thay đổi chưa lưu ──
  useEffect(() => {
    if (dirtyCount === 0) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirtyCount]);

  // Điều hướng nội bộ (menu, liên kết) — BrowserRouter không có useBlocker nên chặn click trên thẻ <a>
  useEffect(() => {
    if (dirtyCount === 0) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      e.preventDefault();
      e.stopPropagation();
      void confirm({
        title: "Rời trang khi chưa lưu?",
        message: `Còn thay đổi chưa lưu ở ${dirtyCount} vai trò. Rời trang sẽ bỏ các thay đổi này.`,
        confirmLabel: "Rời trang",
        cancelLabel: "Ở lại",
        variant: "warning",
      }).then((ok) => {
        if (!ok) return;
        setDrafts({});
        navigate(url.pathname + url.search + url.hash);
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [dirtyCount, confirm, navigate, location.pathname, location.search]);

  // ── Lọc hàng quyền ──
  const visibleGroups = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return catalog;
    return catalog
      .map((g) => ({
        ...g,
        permissions: g.permissions.filter((p) =>
          fold(p.name).includes(q) || fold(p.code).includes(q) || fold(p.description).includes(q)
          || fold(g.name).includes(q)),
      }))
      .filter((g) => g.permissions.length > 0);
  }, [catalog, query]);

  const fullGroup = (key: string) => catalog.find((g) => g.key === key);
  const detailRole = roles.find((r) => r.roleId === detailRoleId) ?? null;
  const columnCount = views.length + 1;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-title-sm font-bold text-gray-900 dark:text-white">
            <ShieldCheck className="h-6 w-6 text-brand-500" />
            Phân quyền
          </h1>
          <p className="mt-0.5 text-theme-sm text-gray-500 dark:text-gray-400">
            Vai trò × quyền quản trị · {staffRoles.length} vai trò nhân viên · {allCodes.length} quyền
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void reload()} disabled={loading || saving}
          startIcon={<RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />}>
          Tải lại
        </Button>
      </div>

      {/* Info box */}
      <div className="rounded-2xl border border-blue-light-200 bg-blue-light-50 px-5 py-4 text-theme-sm text-blue-light-800 dark:border-blue-light-500/25 dark:bg-blue-light-500/10 dark:text-blue-light-300">
        <div className="flex gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0" />
          <ul className="grid flex-1 list-disc gap-x-8 gap-y-1 pl-4 md:grid-cols-2">
            <li>Quyền lưu trong cơ sở dữ liệu và có hiệu lực ngay sau khi lưu.</li>
            <li>Super Admin luôn có toàn bộ quyền.</li>
            <li>Bạn không thể chỉnh quyền của vai trò mình đang giữ.</li>
            <li>Bạn chỉ cấp hoặc gỡ được những quyền mà chính bạn đang có.</li>
            <li>Kiểm kho chỉ đếm hàng và gửi phiếu; Thủ kho hoặc Quản lý duyệt thì tồn kho mới được điều chỉnh.</li>
            <li>IT quản lý tài khoản và hệ thống.</li>
          </ul>
        </div>
      </div>

      {!canManage && (
        <div className="flex items-center gap-2 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-theme-sm text-warning-700 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-400">
          <Lock className="h-4 w-4 shrink-0" />
          Bạn đang xem ở chế độ chỉ đọc. Cần quyền “Chỉnh phân quyền” để thay đổi.
        </div>
      )}

      {/* Toolbar: tìm quyền + chú thích */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Lọc quyền theo tên, mã, mô tả…" className="h-10 pl-9" />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-theme-xs text-gray-500 dark:text-gray-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded border border-warning-300 bg-warning-100 dark:border-warning-500/40 dark:bg-warning-500/20" />
            Chưa lưu
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-light-500" />
            Khác mặc định
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5" />
            Không chỉnh được
          </span>
          {canManage && !isSuperAdmin && (
            <span>Ô mờ: quyền bạn không có</span>
          )}
        </div>
      </div>

      {/* Unsaved bar */}
      {dirtyCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-300 bg-warning-50 px-4 py-3 dark:border-warning-500/30 dark:bg-warning-500/10">
          <p className="text-theme-sm text-warning-800 dark:text-warning-300">
            Có thay đổi chưa lưu ở <b>{dirtyCount}</b> vai trò: {dirtyViews.map((v) => v.label).join(", ")}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => void undoAll()} disabled={saving}
              startIcon={<Undo2 className="h-4 w-4" />}>
              Hoàn tác tất cả
            </Button>
            <Button size="sm" onClick={() => void saveViews(dirtyViews)} disabled={saving}
              startIcon={<Save className="h-4 w-4" />}>
              {saving ? "Đang lưu…" : `Lưu tất cả (${dirtyCount})`}
            </Button>
          </div>
        </div>
      )}

      {/* Matrix */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
        {loading && roles.length === 0 ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
            ))}
          </div>
        ) : error && roles.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-theme-sm text-error-500">{error}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={() => void load()}>Thử lại</Button>
          </div>
        ) : (
          <div className="custom-scrollbar max-h-[calc(100vh-12rem)] overflow-auto">
            <table className="w-full border-separate border-spacing-0 text-theme-sm">
              <thead>
                <tr>
                  <th scope="col"
                    className="sticky left-0 top-0 z-30 min-w-[240px] border-b border-r border-gray-200 bg-gray-50 px-4 py-3 text-left align-bottom text-theme-xs font-semibold uppercase tracking-wide text-gray-500 sm:min-w-[300px] dark:border-gray-800 dark:bg-gray-800 dark:text-gray-400">
                    Quyền
                  </th>
                  {views.map((v) => {
                    const busy = savingIds.has(v.role.roleId);
                    const atDefault = sameSet(v.draft, v.defaults);
                    return (
                      <th key={v.role.roleId} scope="col" title={v.lockReason ?? undefined}
                        className={cn(
                          "sticky top-0 z-20 min-w-[156px] border-b border-gray-200 bg-gray-50 px-2 py-3 align-top font-normal dark:border-gray-800 dark:bg-gray-800",
                          v.dirty && "bg-warning-50 dark:bg-gray-800",
                        )}>
                        <div className="flex flex-col items-center gap-1 text-center">
                          <button type="button" onClick={() => setDetailRoleId(v.role.roleId)}
                            title="Xem chi tiết vai trò"
                            className="inline-flex items-center gap-1 text-theme-sm font-semibold text-gray-800 hover:text-brand-600 hover:underline dark:text-white/90 dark:hover:text-brand-400">
                            {(v.role.isLocked || (v.isOwn && !isSuperAdmin)) && (
                              <Lock className={cn("h-3.5 w-3.5 shrink-0", v.role.isLocked ? "text-warning-500" : "text-gray-400")} />
                            )}
                            {v.label}
                          </button>
                          <span className="inline-flex items-center gap-1 text-[11px] text-gray-400">
                            <Users className="h-3 w-3" />
                            {v.role.userCount} tài khoản · {v.draft.size}/{allCodes.length}
                          </span>
                          <div className="flex flex-wrap justify-center gap-1">
                            {v.isOwn && <Badge size="sm" color="primary">Vai trò của bạn</Badge>}
                            {!v.role.isActive && <Badge size="sm" color="error">Đã tắt</Badge>}
                          </div>
                          {canManage && !v.role.isLocked && (
                            <div className="mt-1 flex flex-wrap justify-center gap-1" title={v.lockReason ?? undefined}>
                              <button type="button"
                                onClick={() => void saveViews([v])}
                                disabled={!v.editable || !v.dirty || busy}
                                className="inline-flex h-6 items-center gap-1 rounded-md bg-brand-500 px-2 text-[11px] font-medium text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-40">
                                <Save className="h-3 w-3" />
                                {busy ? "Đang lưu" : "Lưu"}
                              </button>
                              <button type="button"
                                onClick={() => undo(v.role.roleId)}
                                disabled={!v.editable || !v.dirty || busy}
                                className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-gray-600 ring-1 ring-inset ring-gray-300 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 dark:text-gray-300 dark:ring-gray-700 dark:hover:bg-white/5">
                                <Undo2 className="h-3 w-3" />
                                Hoàn tác
                              </button>
                              <button type="button"
                                onClick={() => applyDefaults(v)}
                                disabled={!v.editable || atDefault || busy}
                                title="Đặt bản nháp về quyền mặc định của vai trò"
                                className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-gray-600 ring-1 ring-inset ring-gray-300 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 dark:text-gray-300 dark:ring-gray-700 dark:hover:bg-white/5">
                                <RotateCcw className="h-3 w-3" />
                                Mặc định
                              </button>
                            </div>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {visibleGroups.length === 0 && (
                  <tr>
                    <td colSpan={columnCount} className="px-4 py-10 text-center text-theme-sm text-gray-400">
                      Không có quyền nào khớp “{query}”.
                    </td>
                  </tr>
                )}

                {visibleGroups.map((g) => {
                  const whole = fullGroup(g.key) ?? g;
                  const groupCodes = whole.permissions.map((p) => p.code);
                  return (
                    <Fragment key={g.key}>
                      {/* Group header row */}
                      <tr>
                        <th scope="rowgroup"
                          className="sticky left-0 z-10 border-b border-r border-gray-200 bg-gray-100 px-4 py-2 text-left text-theme-xs font-semibold uppercase tracking-wide text-gray-600 dark:border-gray-800 dark:bg-gray-800 dark:text-gray-300">
                          {g.name}
                          <span className="ml-1.5 font-normal normal-case tracking-normal text-gray-400">
                            ({whole.permissions.length})
                          </span>
                        </th>
                        {views.map((v) => {
                          const on = groupCodes.filter((c) => v.draft.has(c)).length;
                          const editableCount = groupCodes.filter((c) => cellEditable(v, c)).length;
                          const groupDirty = groupCodes.some((c) => v.draft.has(c) !== v.saved.has(c));
                          const disabled = editableCount === 0 || savingIds.has(v.role.roleId);
                          const title = v.lockReason
                            ?? (editableCount === 0 ? NOT_HELD_MSG : `Bật/tắt cả nhóm “${g.name}” cho ${v.label}`);
                          return (
                            <td key={v.role.roleId} title={title}
                              className={cn(
                                "border-b border-gray-200 bg-gray-100 px-2 py-2 text-center dark:border-gray-800 dark:bg-gray-800",
                              )}>
                              <div className="inline-flex items-center gap-1.5">
                                {v.role.isLocked ? (
                                  <Lock className="h-3.5 w-3.5 text-warning-500" />
                                ) : (
                                  <TriCheckbox
                                    checked={on === groupCodes.length && groupCodes.length > 0}
                                    indeterminate={on > 0 && on < groupCodes.length}
                                    disabled={disabled}
                                    onChange={() => toggleGroup(v, whole)}
                                    ariaLabel={`Cả nhóm ${g.name} — ${v.label}`}
                                  />
                                )}
                                <span className={cn(
                                  "text-[11px] tabular-nums",
                                  groupDirty ? "font-semibold text-warning-600 dark:text-warning-400" : "text-gray-400",
                                )}>
                                  {on}/{groupCodes.length}
                                </span>
                              </div>
                            </td>
                          );
                        })}
                      </tr>

                      {/* Permission rows */}
                      {g.permissions.map((p) => (
                        <tr key={p.code} className="group">
                          <th scope="row"
                            className="sticky left-0 z-10 border-b border-r border-gray-100 bg-white px-4 py-2.5 text-left font-normal group-hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-900 dark:group-hover:bg-gray-800">
                            <p className="font-medium text-gray-800 dark:text-white/90">{p.name}</p>
                            <p className="mt-0.5 text-theme-xs text-gray-500 dark:text-gray-400">{p.description}</p>
                            <p className="mt-0.5 font-mono text-[10px] text-gray-400 dark:text-gray-500">{p.code}</p>
                          </th>
                          {views.map((v) => {
                            const checked = v.draft.has(p.code);
                            const changed = checked !== v.saved.has(p.code);
                            const offDefault = checked !== v.defaults.has(p.code);
                            const editable = cellEditable(v, p.code);
                            const busy = savingIds.has(v.role.roleId);
                            const reason = v.lockReason ?? (editable ? null : NOT_HELD_MSG);
                            const title = [
                              changed ? "Chưa lưu" : null,
                              offDefault ? "khác mặc định" : null,
                              reason,
                            ].filter(Boolean).join(" · ") || undefined;
                            return (
                              <td key={v.role.roleId} title={title}
                                className={cn(
                                  "relative border-b border-gray-100 px-2 py-2.5 text-center group-hover:bg-gray-50 dark:border-gray-800 dark:group-hover:bg-white/[0.03]",
                                  changed && "bg-warning-50 ring-1 ring-inset ring-warning-300 group-hover:bg-warning-100 dark:bg-warning-500/15 dark:ring-warning-500/40 dark:group-hover:bg-warning-500/20",
                                  !changed && !v.editable && "bg-gray-50/60 dark:bg-white/[0.015]",
                                )}>
                                {offDefault && (
                                  <span title="khác mặc định"
                                    className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-blue-light-500" />
                                )}
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={!editable || busy}
                                  onChange={() => toggleCell(v, p.code)}
                                  aria-label={`${p.name} — ${v.label}`}
                                  className={cn(
                                    "h-4 w-4 accent-brand-500",
                                    editable ? "cursor-pointer" : "cursor-not-allowed opacity-50",
                                  )}
                                />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Customer roles note */}
      {customerRoles.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-theme-sm text-gray-500 dark:text-gray-400">
          <span>Vai trò khách hàng không có quyền quản trị:</span>
          {customerRoles.map((r) => (
            <button key={r.roleId} type="button" onClick={() => setDetailRoleId(r.roleId)}
              className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-theme-xs font-medium text-gray-600 hover:bg-gray-200 dark:bg-white/5 dark:text-gray-300 dark:hover:bg-white/10">
              {roleLabel(r.roleCode, r.roleName)}
              <span className="text-gray-400">· {r.userCount}</span>
            </button>
          ))}
        </div>
      )}

      {detailRole && (
        <RoleDetailPanel
          role={detailRole}
          catalog={catalog}
          dirty={!!drafts[detailRole.roleId]}
          canViewUsers={canViewUsers}
          onClose={() => setDetailRoleId(null)}
        />
      )}
    </div>
  );
}
