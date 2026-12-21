import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  purchaseOrderApi,
  supplierApi,
  formatDateOnly,
  isPurchaseOverdue,
  parseServerDate,
  purchaseStatusMeta,
  type PurchaseOrderListItemDto,
  type PurchaseStatusFilter,
  type SupplierDto,
} from "@/api/purchasing.api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { PERMS } from "@/auth/permissions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/components/ui/Table";
import { getApiErrorMessage } from "@/utils/apiError";
import { formatDate, formatVND } from "@/utils/format";
import { clsx } from "clsx";

const STATUS_TABS: { label: string; value: PurchaseStatusFilter | "all" }[] = [
  { label: "Tất cả", value: "all" },
  { label: "Đang mở", value: "open" },
  { label: "Chờ giao", value: "Pending" },
  { label: "Nhận một phần", value: "Partial" },
  { label: "Đã nhận đủ", value: "Received" },
  { label: "Đã đóng – thiếu hàng", value: "Closed" },
  { label: "Đã hủy", value: "Cancelled" },
];

const PAGE_SIZE = 20;

const dateInputCls =
  "h-10 rounded-lg border border-gray-200 bg-white px-3 text-theme-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 focus:border-brand-400 focus:outline-none";

function ProgressCell({ received, total }: { received: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
  return (
    <div className="min-w-28">
      <div className="mb-1 flex items-baseline justify-between gap-2 text-theme-xs">
        <span className="font-medium text-gray-700 dark:text-gray-300">{received}/{total}</span>
        <span className="text-gray-400">{pct}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
        <div
          className={clsx("h-full rounded-full transition-all", pct >= 100 ? "bg-success-500" : pct > 0 ? "bg-blue-light-500" : "bg-gray-300 dark:bg-gray-600")}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default function PurchaseOrdersPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMS.PurchasingManage);
  const [searchParams, setSearchParams] = useSearchParams();

  const supplierIdParam = Number(searchParams.get("supplierId")) || undefined;

  const [orders, setOrders] = useState<PurchaseOrderListItemDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<PurchaseStatusFilter | "all">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const reqSeq = useRef(0);

  // Danh sách NCC cho bộ lọc (người chỉ có quyền nhận hàng có thể không xem được → bỏ qua lỗi)
  useEffect(() => {
    supplierApi.getAll().then(setSuppliers).catch(() => setSuppliers([]));
  }, []);

  const load = useCallback(async () => {
    const seq = ++reqSeq.current;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await purchaseOrderApi.getAll({
        search: search || undefined,
        supplierId: supplierIdParam,
        status: status === "all" ? undefined : status,
        from: from || undefined,
        to: to || undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      if (seq !== reqSeq.current) return; // đã có yêu cầu mới hơn
      setOrders(res.items ?? []);
      setTotal(res.totalCount ?? 0);
    } catch (err) {
      if (seq !== reqSeq.current) return;
      const msg = getApiErrorMessage(err, "Không tải được danh sách phiếu nhập.");
      setLoadError(msg);
      toast.error("Không tải được phiếu nhập", msg);
    } finally {
      if (seq === reqSeq.current) setLoading(false);
    }
  }, [search, supplierIdParam, status, from, to, page, toast]);

  useEffect(() => { void load(); }, [load]);
  // supplierId đổi từ bên ngoài (link "Xem phiếu nhập", menu) → về trang 1
  useEffect(() => { setPage(1); }, [supplierIdParam]);

  // Đổi bộ lọc → quay về trang 1 (đặt cùng lúc để không gọi API hai lần)
  const withPageReset = <T,>(setter: (v: T) => void) => (v: T) => { setPage(1); setter(v); };
  const applySearch = withPageReset(setSearch);
  const applyStatus = withPageReset(setStatus);
  const applyFrom = withPageReset(setFrom);
  const applyTo = withPageReset(setTo);

  const setSupplierFilter = (id: string) => {
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (id) next.set("supplierId", id);
    else next.delete("supplierId");
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    setSearchInput("");
    applySearch(""); applyStatus("all"); applyFrom(""); applyTo("");
    setSupplierFilter("");
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilter = !!search || !!supplierIdParam || status !== "all" || !!from || !!to;
  const currentSupplier = suppliers.find((s) => s.id === supplierIdParam);
  const dateRangeInvalid = !!from && !!to && from > to;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-title-sm font-bold text-gray-900 dark:text-white">Phiếu nhập hàng</h1>
          <p className="text-theme-sm text-gray-500 dark:text-gray-400">
            {total} phiếu
            {supplierIdParam && (
              <> · Nhà cung cấp: <span className="font-medium text-gray-700 dark:text-gray-300">
                {currentSupplier?.name ?? `#${supplierIdParam}`}
              </span></>
            )}
          </p>
        </div>
        {canManage && (
          <Button size="sm" onClick={() => navigate("/admin/purchase-orders/new")} startIcon={
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          }>
            Lập phiếu nhập
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <form onSubmit={(e) => { e.preventDefault(); applySearch(searchInput.trim()); }} className="flex gap-2">
          <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm số phiếu, nhà cung cấp, sản phẩm..."
            className="h-10 w-72 rounded-lg border border-gray-200 bg-white px-3 text-theme-sm dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 focus:border-brand-400 focus:outline-none" />
          <button type="submit"
            className="h-10 rounded-lg bg-brand-500 px-4 text-theme-sm font-medium text-white hover:bg-brand-600">
            Tìm
          </button>
        </form>

        <label className="block">
          <span className="mb-1 block text-theme-xs font-medium text-gray-500">Nhà cung cấp</span>
          <select value={supplierIdParam ?? ""} onChange={(e) => setSupplierFilter(e.target.value)}
            className={clsx(dateInputCls, "min-w-52 pr-8")}>
            <option value="">Tất cả nhà cung cấp</option>
            {supplierIdParam && !currentSupplier && (
              <option value={supplierIdParam}>Nhà cung cấp #{supplierIdParam}</option>
            )}
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}{s.isActive ? "" : " (ngừng hợp tác)"}</option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-theme-xs font-medium text-gray-500">Từ ngày</span>
          <input type="date" value={from} max={to || undefined} onChange={(e) => applyFrom(e.target.value)} className={dateInputCls} />
        </label>
        <label className="block">
          <span className="mb-1 block text-theme-xs font-medium text-gray-500">Đến ngày</span>
          <input type="date" value={to} min={from || undefined} onChange={(e) => applyTo(e.target.value)} className={dateInputCls} />
        </label>

        {hasFilter && (
          <button type="button" onClick={clearFilters}
            className="h-10 rounded-lg border border-gray-200 px-3 text-theme-sm text-gray-500 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-white/5">
            Xóa bộ lọc
          </button>
        )}
      </div>
      {dateRangeInvalid && (
        <p className="-mt-2 text-theme-xs text-error-500">"Từ ngày" phải trước hoặc bằng "Đến ngày".</p>
      )}

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1.5 dark:border-gray-800 dark:bg-white/[0.03] custom-scrollbar">
        {STATUS_TABS.map((tab) => (
          <button key={tab.value} type="button" onClick={() => applyStatus(tab.value)}
            className={clsx(
              "shrink-0 rounded-lg px-3 py-1.5 text-theme-xs font-medium whitespace-nowrap transition-colors",
              status === tab.value
                ? "bg-brand-500 text-white"
                : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5",
            )}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
            ))}
          </div>
        ) : loadError ? (
          <div className="py-16 text-center">
            <div className="mb-2 text-4xl">⚠️</div>
            <p className="text-theme-sm text-gray-500 whitespace-pre-line">{loadError}</p>
            <Button size="sm" variant="outline" className="mt-4" onClick={() => void load()}>Thử lại</Button>
          </div>
        ) : orders.length === 0 ? (
          <div className="py-16 text-center">
            <div className="mb-2 text-4xl">📦</div>
            <p className="font-medium text-gray-700 dark:text-gray-300">
              {hasFilter ? "Không có phiếu nhập phù hợp" : "Chưa có phiếu nhập nào"}
            </p>
            <p className="mt-1 text-theme-sm text-gray-500">
              {search ? `Không tìm thấy kết quả cho "${search}".` : hasFilter ? "Thử đổi bộ lọc." : "Lập phiếu nhập để đặt hàng từ nhà cung cấp."}
            </p>
            {!hasFilter && canManage && (
              <Button size="sm" className="mt-4" onClick={() => navigate("/admin/purchase-orders/new")}>
                + Lập phiếu nhập
              </Button>
            )}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Số phiếu</TableHead>
                <TableHead>Nhà cung cấp</TableHead>
                <TableHead>Ngày lập</TableHead>
                <TableHead>Dự kiến giao</TableHead>
                <TableHead>Đã nhận</TableHead>
                <TableHead className="text-right">Tổng tiền</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead>Người lập</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((o) => {
                const meta = purchaseStatusMeta(o.status);
                const overdue = isPurchaseOverdue(o.status, o.expectedDate);
                const href = `/admin/purchase-orders/${o.id}`;
                return (
                  <TableRow key={o.id}
                    onClick={() => navigate(href)}
                    className="cursor-pointer hover:bg-gray-50/50 dark:hover:bg-white/[0.02]">
                    <TableCell>
                      <Link to={href} onClick={(e) => e.stopPropagation()}
                        className="font-mono text-theme-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
                        {o.purchaseNumber}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-gray-400">{o.itemCount} sản phẩm</p>
                    </TableCell>
                    <TableCell><span className="font-medium text-gray-800 dark:text-white">{o.supplierName}</span></TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="text-theme-xs text-gray-500">{formatDate(parseServerDate(o.orderDate))}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {o.expectedDate ? (
                        <div className={clsx("text-theme-xs", overdue ? "text-error-600 dark:text-error-400" : "text-gray-500")}>
                          <span className={clsx(overdue && "font-semibold")}>{formatDateOnly(o.expectedDate)}</span>
                          {overdue && (
                            <span className="ml-1.5 inline-flex rounded-full bg-error-50 px-1.5 py-0.5 text-[10px] font-semibold text-error-600 dark:bg-error-500/15 dark:text-error-400">
                              Trễ hạn
                            </span>
                          )}
                        </div>
                      ) : <span className="text-gray-300 dark:text-gray-600">—</span>}
                    </TableCell>
                    <TableCell><ProgressCell received={o.receivedQuantity} total={o.totalQuantity} /></TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <span className="font-semibold text-gray-900 dark:text-white">{formatVND(o.totalAmount)}</span>
                    </TableCell>
                    <TableCell><Badge color={meta.color} className="whitespace-nowrap">{meta.label}</Badge></TableCell>
                    <TableCell><span className="text-theme-xs text-gray-500">{o.createdBy || "—"}</span></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Pagination */}
      {total > PAGE_SIZE && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-theme-sm text-gray-500">
          <span>{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} / {total} phiếu</span>
          <div className="flex gap-1">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}
              className="h-8 rounded-lg border border-gray-200 px-3 text-theme-xs hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700">
              ← Trước
            </button>
            {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
              const p = totalPages <= 7 ? i + 1
                : page <= 4 ? i + 1
                : page >= totalPages - 3 ? totalPages - 6 + i
                : page - 3 + i;
              return (
                <button key={p} type="button" onClick={() => setPage(p)}
                  className={clsx(
                    "h-8 min-w-[2rem] rounded-lg border px-2 text-theme-xs",
                    p === page
                      ? "border-brand-500 bg-brand-500 text-white"
                      : "border-gray-200 hover:bg-gray-50 dark:border-gray-700",
                  )}>
                  {p}
                </button>
              );
            })}
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}
              className="h-8 rounded-lg border border-gray-200 px-3 text-theme-xs hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700">
              Sau →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
