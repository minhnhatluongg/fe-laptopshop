import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronRight, History, RefreshCw, Search, X } from "lucide-react";
import { permissionApi, type AuditLog, type AuditLogQuery } from "@/api/permission.api";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/Table";
import { useToast } from "@/context/ToastContext";
import { getApiErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { formatDateTime } from "@/utils/format";

/* ──────────────────────────────────────────────────────────────────────────
 * Admin / Nhật ký hệ thống — GET /api/v1/audit-logs (quyền audit.view)
 * Ai đã đổi quyền, tài khoản, tồn kho, phiếu nhập, bài viết… và lúc nào.
 * ────────────────────────────────────────────────────────────────────────── */

const PAGE_SIZE = 30;

const ENTITY_LABELS: Record<string, string> = {
  RolePermissions: "Phân quyền",
  User: "Tài khoản",
  Inventory: "Tồn kho",
  Stocktake: "Kiểm kho",
  SupplierOrder: "Phiếu nhập",
  Supplier: "Nhà cung cấp",
  Post: "Bài viết",
};

type BadgeColor = "primary" | "success" | "error" | "warning" | "info" | "light" | "dark";

const ACTIONS: Record<string, { label: string; color: BadgeColor }> = {
  CREATE:     { label: "Tạo mới",       color: "success" },
  UPDATE:     { label: "Cập nhật",      color: "info" },
  DELETE:     { label: "Xoá",           color: "error" },
  ADJUST:     { label: "Điều chỉnh",    color: "warning" },
  SETTINGS:   { label: "Cấu hình",      color: "primary" },
  SUBMIT:     { label: "Gửi duyệt",     color: "info" },
  APPROVE:    { label: "Duyệt",         color: "success" },
  REJECT:     { label: "Từ chối",       color: "error" },
  CANCEL:     { label: "Huỷ",           color: "light" },
  RECEIVE:    { label: "Nhận hàng",     color: "success" },
  CLOSE:      { label: "Đóng phiếu",    color: "dark" },
  PUBLISH:    { label: "Xuất bản",      color: "success" },
  HIDE:       { label: "Ẩn",            color: "warning" },
  TO_DRAFT:   { label: "Về bản nháp",   color: "light" },
  RESCHEDULE: { label: "Đổi giờ đăng",  color: "info" },
  ACTIVATE:   { label: "Kích hoạt",     color: "success" },
  DEACTIVATE: { label: "Khoá",          color: "error" },
};

const entityLabel = (name: string) => ENTITY_LABELS[name] ?? name;

/** Backend trả DateTime UTC không kèm "Z" → thêm vào để trình duyệt hiểu đúng là UTC. */
function parseUtc(value?: string | null): Date | null {
  if (!value) return null;
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(value);
  const d = new Date(hasZone ? value : `${value}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Mốc giờ địa phương → chuỗi UTC không kèm múi giờ (DB lưu UTC, so sánh trực tiếp). */
function toUtcNaive(d: Date) {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

/** Đổi ngày chọn (giờ địa phương) sang tham số from/to của backend. */
function buildDateParams(from: string, to: string): Pick<AuditLogQuery, "from" | "to"> {
  const out: Pick<AuditLogQuery, "from" | "to"> = {};
  if (from) out.from = toUtcNaive(new Date(`${from}T00:00:00`));
  // Backend lọc CreatedAt < to.Date + 1 ngày (theo UTC) → gửi cuối ngày địa phương quy ra UTC.
  if (to) out.to = toUtcNaive(new Date(`${to}T23:59:59`));
  return out;
}

interface Pretty { text: string; isJson: boolean }

function prettyJson(raw?: string | null): Pretty | null {
  if (raw == null || raw.trim() === "") return null;
  try {
    return { text: JSON.stringify(JSON.parse(raw), null, 2), isJson: true };
  } catch {
    return { text: raw, isJson: false };
  }
}

/** Lấy mảng chuỗi (vd added/removed của RolePermissions) từ JSON một cách an toàn. */
function readStringArray(raw: string | null | undefined, key: string): string[] {
  if (!raw) return [];
  try {
    const obj: unknown = JSON.parse(raw);
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      const v = (obj as Record<string, unknown>)[key];
      if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
    }
  } catch {
    /* JSON hỏng → bỏ qua */
  }
  return [];
}

function ActionBadge({ action }: { action: string }) {
  const cfg = ACTIONS[action?.toUpperCase()] ?? { label: action, color: "light" as const };
  return <Badge color={cfg.color}>{cfg.label}</Badge>;
}

function JsonPanel({ title, raw, tone }: { title: string; raw?: string | null; tone: "old" | "new" }) {
  const pretty = prettyJson(raw);
  return (
    <div className="min-w-0">
      <p className={`mb-1.5 text-theme-xs font-semibold uppercase tracking-wide ${
        tone === "old" ? "text-gray-500 dark:text-gray-400" : "text-brand-600 dark:text-brand-400"
      }`}>
        {title}
      </p>
      {pretty ? (
        <>
          <pre className="custom-scrollbar max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-gray-200 bg-gray-50 p-3 font-mono text-[12px] leading-relaxed text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300">
            {pretty.text}
          </pre>
          {!pretty.isJson && (
            <p className="mt-1 text-theme-xs text-gray-400">Dữ liệu không phải JSON hợp lệ, hiển thị nguyên bản.</p>
          )}
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-gray-200 p-3 text-theme-xs text-gray-400 dark:border-gray-800">
          Không có dữ liệu
        </div>
      )}
    </div>
  );
}

function ChangeChips({ log }: { log: AuditLog }) {
  const added = readStringArray(log.newValues, "added");
  const removed = readStringArray(log.newValues, "removed");
  if (added.length === 0 && removed.length === 0) return null;
  return (
    <div className="mb-3 flex flex-wrap gap-1.5">
      {added.map((p) => (
        <span key={`+${p}`} className="rounded-md bg-success-50 px-2 py-0.5 font-mono text-[11px] text-success-700 dark:bg-success-500/15 dark:text-success-400">
          + {p}
        </span>
      ))}
      {removed.map((p) => (
        <span key={`-${p}`} className="rounded-md bg-error-50 px-2 py-0.5 font-mono text-[11px] text-error-600 dark:bg-error-500/15 dark:text-error-400">
          − {p}
        </span>
      ))}
    </div>
  );
}

function Pagination({ page, totalPages, total, onChange }: {
  page: number; totalPages: number; total: number; onChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  const count = Math.min(totalPages, 7);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-theme-sm text-gray-500 dark:text-gray-400">
      <span>{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} / {total} bản ghi</span>
      <div className="flex gap-1">
        <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}
          className="h-8 rounded-lg border border-gray-200 px-3 text-theme-xs hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:hover:bg-white/5">
          ← Trước
        </button>
        {Array.from({ length: count }, (_, i) => {
          const p = totalPages <= 7 ? i + 1
            : page <= 4 ? i + 1
            : page >= totalPages - 3 ? totalPages - 6 + i
            : page - 3 + i;
          return (
            <button key={p} type="button" onClick={() => onChange(p)}
              className={`h-8 min-w-[2rem] rounded-lg border px-2 text-theme-xs ${
                p === page
                  ? "border-brand-500 bg-brand-500 text-white"
                  : "border-gray-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-white/5"
              }`}>
              {p}
            </button>
          );
        })}
        <button type="button" disabled={page >= totalPages} onClick={() => onChange(page + 1)}
          className="h-8 rounded-lg border border-gray-200 px-3 text-theme-xs hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:hover:bg-white/5">
          Sau →
        </button>
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function AuditLogsPage() {
  const toast = useToast();

  const [entity, setEntity] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [userFilter, setUserFilter] = useState<{ id: number; label: string } | null>(null);
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const reqId = useRef(0);
  const rangeInvalid = !!from && !!to && from > to;

  const load = useCallback(async () => {
    if (rangeInvalid) return;
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await permissionApi.auditLogs({
        entity: entity || undefined,
        userId: userFilter?.id,
        search: search.trim() || undefined,
        ...buildDateParams(from, to),
        page,
        pageSize: PAGE_SIZE,
      });
      if (id !== reqId.current) return;
      setItems(res.items ?? []);
      setTotal(res.totalCount ?? 0);
      setTotalPages(res.totalPages ?? 0);
    } catch (err) {
      if (id !== reqId.current) return;
      const msg = getApiErrorMessage(err, "Không tải được nhật ký hệ thống.");
      setError(msg);
      toast.error("Không tải được nhật ký", msg);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [entity, userFilter, search, from, to, page, rangeInvalid, toast]);

  useEffect(() => { void load(); }, [load]);

  // Đổi trang hoặc bộ lọc → thu gọn các dòng đang mở
  useEffect(() => { setExpanded(new Set()); }, [page, entity, userFilter, search, from, to]);

  /** Bọc setter bộ lọc: đổi bộ lọc thì quay về trang 1. */
  const filterSetter = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const changeEntity = filterSetter(setEntity);
  const changeSearch = filterSetter(setSearch);
  const changeFrom = filterSetter(setFrom);
  const changeTo = filterSetter(setTo);
  const changeUser = filterSetter(setUserFilter);

  const toggleRow = (id: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    changeSearch(searchInput.trim());
  };

  const hasFilter = !!entity || !!search || !!from || !!to || !!userFilter;
  const clearFilters = () => {
    setEntity(""); setSearch(""); setSearchInput(""); setFrom(""); setTo(""); setUserFilter(null);
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-title-sm font-bold text-gray-900 dark:text-white">
            <History className="h-6 w-6 text-brand-500" />
            Nhật ký hệ thống
          </h1>
          <p className="mt-0.5 text-theme-sm text-gray-500 dark:text-gray-400">
            Ai đã đổi phân quyền, tài khoản, tồn kho, phiếu nhập, bài viết… và vào lúc nào. {total > 0 && `· ${total} bản ghi`}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}
          startIcon={<RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />}>
          Tải lại
        </Button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[200px_minmax(0,1fr)_170px_170px]">
          <label className="block">
            <span className="mb-1 block text-theme-xs font-medium text-gray-500 dark:text-gray-400">Đối tượng</span>
            <Select value={entity} onChange={(e) => changeEntity(e.target.value)} className="h-10">
              <option value="">Tất cả đối tượng</option>
              {Object.entries(ENTITY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </Select>
          </label>

          <form onSubmit={onSearch} className="block">
            <span className="mb-1 block text-theme-xs font-medium text-gray-500 dark:text-gray-400">Tìm kiếm</span>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Mã đối tượng, email, tên người thao tác, nội dung…"
                  className="h-10 pl-9" />
              </div>
              <Button type="submit" size="sm" className="h-10">Tìm</Button>
            </div>
          </form>

          <label className="block">
            <span className="mb-1 block text-theme-xs font-medium text-gray-500 dark:text-gray-400">Từ ngày</span>
            <Input type="date" value={from} max={to || undefined} onChange={(e) => changeFrom(e.target.value)} className="h-10" />
          </label>

          <label className="block">
            <span className="mb-1 block text-theme-xs font-medium text-gray-500 dark:text-gray-400">Đến ngày</span>
            <Input type="date" value={to} min={from || undefined} onChange={(e) => changeTo(e.target.value)} className="h-10" />
          </label>
        </div>

        {(hasFilter || rangeInvalid) && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {userFilter && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-theme-xs font-medium text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
                Người thao tác: {userFilter.label}
                <button type="button" onClick={() => changeUser(null)} aria-label="Bỏ lọc người thao tác"
                  className="rounded-full p-0.5 hover:bg-brand-100 dark:hover:bg-brand-500/20">
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {search && (
              <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-theme-xs text-gray-600 dark:bg-white/5 dark:text-gray-300">
                “{search}”
                <button type="button" onClick={() => { changeSearch(""); setSearchInput(""); }} aria-label="Bỏ từ khoá"
                  className="rounded-full p-0.5 hover:bg-gray-200 dark:hover:bg-white/10">
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {rangeInvalid && (
              <span className="text-theme-xs text-error-500">“Từ ngày” phải trước hoặc bằng “Đến ngày”.</span>
            )}
            {hasFilter && (
              <button type="button" onClick={clearFilters}
                className="ml-auto text-theme-xs font-medium text-gray-500 hover:text-brand-600 dark:text-gray-400 dark:hover:text-brand-400">
                Xoá bộ lọc
              </button>
            )}
          </div>
        )}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        {loading && items.length === 0 ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
            ))}
          </div>
        ) : error && items.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-theme-sm text-error-500">{error}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={() => void load()}>Thử lại</Button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center">
            <History className="mx-auto mb-2 h-10 w-10 text-gray-300 dark:text-gray-600" />
            <p className="text-theme-sm text-gray-500 dark:text-gray-400">
              {hasFilter ? "Không có bản ghi nào khớp bộ lọc." : "Chưa có bản ghi nhật ký nào."}
            </p>
          </div>
        ) : (
          <div className={cn("text-theme-sm transition-opacity", loading && "opacity-60")}>
            <Table>
              <TableHeader className="text-theme-xs">
                <TableRow>
                  <TableHead className="w-10 pr-0" />
                  <TableHead>Thời gian</TableHead>
                  <TableHead>Người thao tác</TableHead>
                  <TableHead>Đối tượng</TableHead>
                  <TableHead>Hành động</TableHead>
                  <TableHead>IP</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((log) => {
                  const open = expanded.has(log.id);
                  const at = parseUtc(log.createdAt);
                  const userLabel = log.userName?.trim() || log.userEmail || (log.userId ? `#${log.userId}` : "");
                  return (
                    <Fragment key={log.id}>
                      <TableRow
                        onClick={() => toggleRow(log.id)}
                        className={cn(
                          "cursor-pointer transition-colors hover:bg-gray-50/70 dark:hover:bg-white/[0.02]",
                          open && "bg-gray-50/70 dark:bg-white/[0.02]",
                        )}
                      >
                        <TableCell className="w-10 pr-0">
                          <button type="button" aria-expanded={open}
                            aria-label={open ? "Thu gọn chi tiết" : "Xem chi tiết thay đổi"}
                            onClick={(e) => { e.stopPropagation(); toggleRow(log.id); }}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/5 dark:hover:text-gray-200">
                            <ChevronRight className={cn("h-4 w-4 transition-transform", open && "rotate-90")} />
                          </button>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span title={at ? at.toLocaleString("vi-VN") : undefined}>
                            {at ? formatDateTime(at) : "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          {log.userId ? (
                            <button type="button"
                              title="Lọc theo người thao tác này"
                              onClick={(e) => {
                                e.stopPropagation();
                                changeUser({ id: log.userId as number, label: userLabel });
                              }}
                              className="text-left">
                              <p className="font-medium text-gray-800 hover:text-brand-600 dark:text-white/90 dark:hover:text-brand-400">
                                {log.userName?.trim() || `Tài khoản #${log.userId}`}
                              </p>
                              {log.userEmail && (
                                <p className="text-theme-xs text-gray-400">{log.userEmail}</p>
                              )}
                            </button>
                          ) : (
                            <span className="text-theme-xs italic text-gray-400">Hệ thống</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <p className="font-medium text-gray-800 dark:text-white/90">{entityLabel(log.entityName)}</p>
                          {log.entityId && (
                            <p className="font-mono text-theme-xs text-gray-400">#{log.entityId}</p>
                          )}
                        </TableCell>
                        <TableCell><ActionBadge action={log.action} /></TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className="font-mono text-theme-xs text-gray-500 dark:text-gray-400">
                            {log.ipAddress || "—"}
                          </span>
                        </TableCell>
                      </TableRow>

                      {open && (
                        <TableRow className="bg-gray-50/50 dark:bg-white/[0.015]">
                          <TableCell colSpan={6} className="px-5 pb-5 pt-3">
                            <ChangeChips log={log} />
                            <div className="grid gap-4 md:grid-cols-2">
                              <JsonPanel title="Giá trị cũ" raw={log.oldValues} tone="old" />
                              <JsonPanel title="Giá trị mới" raw={log.newValues} tone="new" />
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Pagination page={page} totalPages={totalPages} total={total} onChange={setPage} />
    </div>
  );
}
