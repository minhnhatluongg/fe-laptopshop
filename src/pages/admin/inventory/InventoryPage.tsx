import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  warehouseApi,
  utcDate,
  ADJUST_REASONS,
  MOVEMENT_TYPES,
  type AdjustMode,
  type AdjustReason,
  type InventoryItem,
  type InventoryMovement,
  type InventorySortBy,
  type InventoryStatus,
  type InventoryStatusFilter,
  type InventorySummary,
  type MovementType,
  type PurchaseOrderPrefillLine,
  type ReorderSuggestion,
} from "@/api/warehouse.api";
import { categoryApi } from "@/api/category.api";
import { brandApi } from "@/api/brand.api";
import type { Brand, Category } from "@/api/types";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { PERMS } from "@/auth/permissions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, Input, Select, Textarea } from "@/components/ui/Input";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/components/ui/Table";
import { getApiErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatVND } from "@/utils/format";
import { getImageUrl, IMAGE_PLACEHOLDER } from "@/utils/image";
import { cn } from "@/utils/cn";

// ── Helpers ───────────────────────────────────────────────────────────────────
type TabKey = "stock" | "movements" | "reorder";
type BadgeColor = ComponentProps<typeof Badge>["color"];

const fmtDT = (iso?: string | null) => formatDateTime(utcDate(iso)) || "—";
const fmtNum = (n: number | null | undefined) => (n ?? 0).toLocaleString("vi-VN");
const signed = (n: number) => (n > 0 ? `+${fmtNum(n)}` : n < 0 ? `−${fmtNum(Math.abs(n))}` : "0");

function useDebounced<T>(value: T, delay = 400): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

const STOCK_STATUS: Record<InventoryStatus, { label: string; color: BadgeColor }> = {
  InStock: { label: "Còn hàng", color: "success" },
  LowStock: { label: "Sắp hết", color: "warning" },
  OutOfStock: { label: "Hết hàng", color: "error" },
  Discontinued: { label: "Ngừng KD", color: "light" },
};

const STATUS_FILTERS: { value: InventoryStatusFilter; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "in", label: "Còn hàng" },
  { value: "low", label: "Sắp hết" },
  { value: "out", label: "Hết hàng" },
  { value: "reorder", label: "Cần nhập thêm" },
];

const SORT_OPTIONS: { value: InventorySortBy | ""; label: string }[] = [
  { value: "", label: "Mặc định (cần chú ý trước)" },
  { value: "name", label: "Tên sản phẩm" },
  { value: "stock", label: "Số tồn" },
  { value: "value", label: "Giá trị tồn" },
  { value: "sold", label: "Bán 30 ngày" },
  { value: "updated", label: "Cập nhật gần nhất" },
];

const MOVEMENT_BADGE: Record<MovementType, BadgeColor> = {
  Sale: "info",
  Purchase: "success",
  Adjustment: "primary",
  Damaged: "error",
  Return: "warning",
  Transfer: "light",
  Expired: "dark",
};
const movementLabel = (t: string) => MOVEMENT_TYPES.find((m) => m.value === t)?.label ?? t;

const filterCls =
  "h-10 rounded-lg border border-gray-200 bg-white px-3 text-theme-sm text-gray-700 focus:border-brand-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200";

function Thumb({ url }: { url?: string | null }) {
  return (
    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-800">
      <img
        src={url ? getImageUrl(url) : IMAGE_PLACEHOLDER}
        onError={(e) => { (e.target as HTMLImageElement).src = IMAGE_PLACEHOLDER; }}
        alt="" loading="lazy" className="h-full w-full object-cover"
      />
    </div>
  );
}

function SkeletonRows({ rows = 8 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
      ))}
    </div>
  );
}

function EmptyState({ icon, text, children }: { icon: string; text: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-16 text-center">
      <div className="mb-2 text-4xl">{icon}</div>
      <p className="text-theme-sm text-gray-500">{text}</p>
      {children}
    </div>
  );
}

function Pager({ page, totalPages, total, pageSize, unit, onChange }: {
  page: number; totalPages: number; total: number; pageSize: number; unit: string;
  onChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-theme-sm text-gray-500">
      <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} / {fmtNum(total)} {unit}</span>
      <div className="flex gap-1">
        <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}
          className="h-8 rounded-lg border border-gray-200 px-3 text-theme-xs hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:hover:bg-white/5">
          ← Trước
        </button>
        {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
          const p = totalPages <= 7 ? i + 1
            : page <= 4 ? i + 1
            : page >= totalPages - 3 ? totalPages - 6 + i
            : page - 3 + i;
          return (
            <button key={p} type="button" onClick={() => onChange(p)}
              className={cn(
                "h-8 min-w-[2rem] rounded-lg border px-2 text-theme-xs",
                p === page
                  ? "border-brand-500 bg-brand-500 text-white"
                  : "border-gray-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-white/5",
              )}>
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

// ── Summary cards ─────────────────────────────────────────────────────────────
function StatCard({ title, icon, tone, children, footer }: {
  title: string; icon: string; tone: string; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
      <div className="mb-3 flex items-center gap-2">
        <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl text-lg", tone)}>{icon}</span>
        <p className="text-theme-sm font-medium text-gray-500 dark:text-gray-400">{title}</p>
      </div>
      <div className="flex-1">{children}</div>
      {footer && <div className="mt-3 border-t border-gray-100 pt-3 text-theme-xs dark:border-gray-800">{footer}</div>}
    </div>
  );
}

function MiniStat({ label, value, cls, onClick, title }: {
  label: string; value: number; cls: string; onClick?: () => void; title?: string;
}) {
  const body = (
    <>
      <span className={cn("block text-xl font-bold leading-tight", cls)}>{fmtNum(value)}</span>
      <span className="block text-theme-xs text-gray-500 dark:text-gray-400">{label}</span>
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} title={title}
      className="rounded-lg px-2 py-1 text-left transition-colors hover:bg-gray-50 dark:hover:bg-white/5">
      {body}
    </button>
  ) : (
    <div className="px-2 py-1">{body}</div>
  );
}

function SummaryCards({ summary, loading, canSeePurchasing, onPickStatus }: {
  summary: InventorySummary | null;
  loading: boolean;
  canSeePurchasing: boolean;
  onPickStatus: (s: InventoryStatusFilter) => void;
}) {
  if (loading && !summary) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-36 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800" />
        ))}
      </div>
    );
  }
  if (!summary) return null;
  const s = summary;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard title="Giá trị tồn kho" icon="📦" tone="bg-brand-50 dark:bg-brand-500/15">
        <p className="text-2xl font-bold text-gray-900 dark:text-white">{formatVND(s.stockValue)}</p>
        <p className="mt-1 text-theme-sm text-gray-500">
          <span className="font-semibold text-gray-700 dark:text-gray-300">{fmtNum(s.totalProducts)}</span> sản phẩm ·{" "}
          <span className="font-semibold text-gray-700 dark:text-gray-300">{fmtNum(s.totalUnits)}</span> đơn vị
        </p>
      </StatCard>

      <StatCard title="Cảnh báo tồn kho" icon="⚠️" tone="bg-warning-50 dark:bg-warning-500/15"
        footer={<span className="text-gray-400">Bấm vào số để lọc danh sách tồn kho</span>}>
        <div className="-mx-2 grid grid-cols-3 gap-1">
          <MiniStat label="Sắp hết" value={s.lowStockCount} cls="text-warning-600 dark:text-warning-400"
            onClick={() => onPickStatus("low")} title="Lọc hàng sắp hết" />
          <MiniStat label="Hết hàng" value={s.outOfStockCount} cls="text-error-600 dark:text-error-400"
            onClick={() => onPickStatus("out")} title="Lọc hàng hết" />
          <MiniStat label="Cần nhập" value={s.reorderCount} cls="text-brand-600 dark:text-brand-400"
            onClick={() => onPickStatus("reorder")} title="Lọc hàng dưới điểm đặt hàng lại" />
        </div>
      </StatCard>

      <StatCard title="Hàng đang về" icon="🚚" tone="bg-blue-light-50 dark:bg-blue-light-500/15"
        footer={canSeePurchasing ? (
          <Link to="/admin/purchase-orders" className="font-medium text-brand-600 hover:underline dark:text-brand-400">
            Xem phiếu nhập hàng →
          </Link>
        ) : undefined}>
        <p className="text-2xl font-bold text-gray-900 dark:text-white">
          {fmtNum(s.incomingUnits)} <span className="text-theme-sm font-medium text-gray-500">đơn vị</span>
        </p>
        <p className="mt-1 text-theme-sm text-gray-500">
          từ <span className="font-semibold text-gray-700 dark:text-gray-300">{fmtNum(s.openPurchaseOrders)}</span> phiếu nhập đang mở
        </p>
      </StatCard>

      <StatCard title="Kiểm kho" icon="📋" tone="bg-success-50 dark:bg-success-500/15"
        footer={
          <Link to="/admin/stocktakes" className="font-medium text-brand-600 hover:underline dark:text-brand-400">
            Xem phiếu kiểm kho →
          </Link>
        }>
        <div className="-mx-2 grid grid-cols-2 gap-1">
          <MiniStat label="Đang kiểm" value={s.stocktakesInProgress} cls="text-blue-light-600 dark:text-blue-light-400" />
          <MiniStat label="Chờ duyệt" value={s.stocktakesWaitingApproval} cls="text-warning-600 dark:text-warning-400" />
        </div>
      </StatCard>
    </div>
  );
}

// ── Modal: điều chỉnh tồn ─────────────────────────────────────────────────────
function AdjustModal({ item, onClose, onSaved }: {
  item: InventoryItem; onClose: () => void; onSaved: (updated: InventoryItem) => void;
}) {
  const toast = useToast();
  const [mode, setMode] = useState<AdjustMode>("delta");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState<AdjustReason>("Adjustment");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const current = item.currentStock;
  const n = qty.trim() === "" ? NaN : Number(qty);
  const isInt = Number.isInteger(n);
  const newStock = isInt ? (mode === "delta" ? current + n : n) : null;
  const delta = newStock === null ? null : newStock - current;

  let qtyError: string | null = null;
  if (qty.trim() !== "" && !isInt) qtyError = "Vui lòng nhập số nguyên.";
  else if (isInt && mode === "set" && n < 0) qtyError = "Số tồn mới không được âm.";
  else if (isInt && delta === 0) qtyError = "Số lượng không thay đổi.";
  else if (newStock !== null && newStock < 0) qtyError = `Không thể trừ ${fmtNum(-n)}: tồn hiện tại chỉ còn ${fmtNum(current)}.`;

  const noteOk = note.trim().length >= 5;
  const canSave = isInt && !qtyError && noteOk && !saving;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const updated = await warehouseApi.adjust(item.productId, { mode, quantity: n, reason, note: note.trim() });
      toast.success("Đã điều chỉnh tồn kho", `${item.productName}: ${fmtNum(current)} → ${fmtNum(updated.currentStock)}`);
      onSaved(updated);
    } catch (err) {
      toast.error("Điều chỉnh thất bại", getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Điều chỉnh tồn kho" description={item.productName} size="md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>Hủy</Button>
          <Button size="sm" onClick={handleSave} disabled={!canSave}>{saving ? "Đang lưu..." : "Xác nhận điều chỉnh"}</Button>
        </>
      }>
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl bg-gray-50 px-4 py-3 dark:bg-white/[0.03]">
          <span className="text-theme-sm text-gray-500">Tồn hiện tại</span>
          <span className="text-lg font-bold text-gray-900 dark:text-white">{fmtNum(current)}</span>
        </div>

        <div>
          <span className="mb-1.5 block text-theme-sm font-medium text-gray-700 dark:text-gray-300">Cách điều chỉnh</span>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-gray-200 p-1 dark:border-gray-700">
            {([
              { v: "delta", l: "Cộng / Trừ" },
              { v: "set", l: "Đặt số tồn mới" },
            ] as const).map((o) => (
              <button key={o.v} type="button" onClick={() => setMode(o.v)}
                className={cn(
                  "rounded-lg py-2 text-theme-sm font-medium transition-colors",
                  mode === o.v ? "bg-brand-500 text-white" : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5",
                )}>
                {o.l}
              </button>
            ))}
          </div>
        </div>

        <Field
          label={mode === "delta" ? "Số lượng cộng/trừ" : "Số tồn mới"}
          required
          hint={mode === "delta" ? "Nhập số âm để trừ, ví dụ: -2" : "Số tồn thực tế sau điều chỉnh"}
          error={qtyError}
        >
          <Input type="number" step={1} value={qty} autoFocus
            onChange={(e) => setQty(e.target.value)}
            placeholder={mode === "delta" ? "VD: 5 hoặc -2" : "VD: 12"} />
        </Field>

        <div className={cn(
          "flex items-center justify-between rounded-xl border px-4 py-3",
          newStock === null || qtyError
            ? "border-gray-200 dark:border-gray-700"
            : "border-brand-200 bg-brand-50/50 dark:border-brand-500/30 dark:bg-brand-500/10",
        )}>
          <span className="text-theme-sm text-gray-600 dark:text-gray-300">
            Tồn mới: <b className="text-lg text-gray-900 dark:text-white">{newStock === null ? "—" : fmtNum(newStock)}</b>
          </span>
          {delta !== null && delta !== 0 && (
            <span className={cn("text-theme-sm font-semibold", delta > 0 ? "text-success-600" : "text-error-500")}>
              {signed(delta)}
            </span>
          )}
        </div>

        <Field label="Lý do" required>
          <Select value={reason} onChange={(e) => setReason(e.target.value as AdjustReason)}>
            {ADJUST_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </Select>
        </Field>

        <Field label="Ghi chú" required
          error={note.length > 0 && !noteOk ? "Ghi rõ lý do điều chỉnh (ít nhất 5 ký tự)." : undefined}
          hint="Bắt buộc, ít nhất 5 ký tự. Ghi chú được lưu vào lịch sử xuất nhập.">
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="VD: Kiểm tra thấy 1 máy móp vỏ, chuyển hàng lỗi" />
        </Field>
      </div>
    </Modal>
  );
}

// ── Modal: cài đặt tồn ────────────────────────────────────────────────────────
function SettingsModal({ item, onClose, onSaved }: {
  item: InventoryItem; onClose: () => void; onSaved: (updated: InventoryItem) => void;
}) {
  const toast = useToast();
  const [minStock, setMinStock] = useState(String(item.minimumStock));
  const [reorder, setReorder] = useState(String(item.reorderPoint));
  const [location, setLocation] = useState(item.location ?? "");
  const [saving, setSaving] = useState(false);

  const min = Number(minStock);
  const rp = Number(reorder);
  const minErr = minStock.trim() === "" || !Number.isInteger(min) || min < 0 ? "Nhập số nguyên ≥ 0." : null;
  const rpErr = reorder.trim() === "" || !Number.isInteger(rp) || rp < 0
    ? "Nhập số nguyên ≥ 0."
    : !minErr && rp < min ? "Điểm đặt hàng lại phải lớn hơn hoặc bằng mức tồn tối thiểu." : null;
  const locErr = location.trim().length > 100 ? "Vị trí kho tối đa 100 ký tự." : null;
  const canSave = !minErr && !rpErr && !locErr && !saving;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const updated = await warehouseApi.updateSettings(item.productId, {
        minimumStock: min, reorderPoint: rp, location: location.trim() || null,
      });
      toast.success("Đã lưu cài đặt tồn kho", item.productName);
      onSaved(updated);
    } catch (err) {
      toast.error("Lưu cài đặt thất bại", getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Cài đặt tồn kho" description={item.productName} size="md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>Hủy</Button>
          <Button size="sm" onClick={handleSave} disabled={!canSave}>{saving ? "Đang lưu..." : "Lưu cài đặt"}</Button>
        </>
      }>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tồn tối thiểu" required error={minErr}
            hint="Tồn ≤ mức này sẽ báo “Sắp hết”.">
            <Input type="number" min={0} step={1} value={minStock} onChange={(e) => setMinStock(e.target.value)} />
          </Field>
          <Field label="Điểm đặt hàng lại" required error={rpErr}
            hint="Tồn + hàng đang về ≤ mức này sẽ có gợi ý nhập.">
            <Input type="number" min={0} step={1} value={reorder} onChange={(e) => setReorder(e.target.value)} />
          </Field>
        </div>
        <Field label="Vị trí kho" error={locErr} hint="VD: KHO-A/KỆ-03/TẦNG-2. Dùng tiền tố vị trí để tạo phiếu kiểm theo khu vực.">
          <Input value={location} maxLength={100} onChange={(e) => setLocation(e.target.value)} placeholder="Chưa gán vị trí" />
        </Field>
      </div>
    </Modal>
  );
}

// ── Tab: Tồn kho ──────────────────────────────────────────────────────────────
function StockTab({ status, onStatusChange, canAdjust, onChanged, onShowHistory, reloadKey }: {
  status: InventoryStatusFilter;
  onStatusChange: (s: InventoryStatusFilter) => void;
  canAdjust: boolean;
  onChanged: () => void;
  onShowHistory: (item: InventoryItem) => void;
  /** Tăng khi bấm "Làm mới" ở trang. */
  reloadKey: number;
}) {
  const toast = useToast();
  const PAGE_SIZE = 20;
  const reqId = useRef(0);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput.trim(), 400);
  const [categoryId, setCategoryId] = useState<number | "">("");
  const [brandId, setBrandId] = useState<number | "">("");
  const [sortBy, setSortBy] = useState<InventorySortBy | "">("");
  const [desc, setDesc] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);

  const [adjustItem, setAdjustItem] = useState<InventoryItem | null>(null);
  const [settingsItem, setSettingsItem] = useState<InventoryItem | null>(null);

  useEffect(() => {
    categoryApi.getAll({ pageSize: 100 }).then((r) => setCategories(r.items ?? [])).catch(() => setCategories([]));
    brandApi.getActive().then((r) => setBrands(r ?? [])).catch(() => setBrands([]));
  }, []);

  // Về trang 1 khi đổi bộ lọc
  useEffect(() => { setPage(1); }, [search, categoryId, brandId, status, sortBy, desc]);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const res = await warehouseApi.getInventory({
        search: search || undefined,
        categoryId: categoryId === "" ? undefined : categoryId,
        brandId: brandId === "" ? undefined : brandId,
        status: status === "all" ? undefined : status,
        sortBy: sortBy || undefined,
        desc: sortBy ? desc : undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      if (id !== reqId.current) return; // bỏ phản hồi cũ (đổi bộ lọc liên tục)
      setItems(res.items ?? []);
      setTotal(res.totalCount ?? 0);
      setTotalPages(res.totalPages ?? 0);
    } catch (err) {
      if (id === reqId.current) toast.error("Không tải được tồn kho", getApiErrorMessage(err));
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [search, categoryId, brandId, status, sortBy, desc, page, toast]);

  useEffect(() => { void load(); }, [load, reloadKey]);

  const replaceRow = (updated: InventoryItem) => {
    setItems((prev) => prev.map((i) => (i.productId === updated.productId ? updated : i)));
    onChanged();
  };

  const hasFilter = !!search || categoryId !== "" || brandId !== "" || status !== "all";
  const resetFilters = () => {
    setSearchInput(""); setCategoryId(""); setBrandId(""); onStatusChange("all"); setSortBy(""); setDesc(false);
  };

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm tên, mã SP, vị trí kho..."
            className={cn(filterCls, "w-full pr-8")} />
          {searchInput && (
            <button type="button" onClick={() => setSearchInput("")} aria-label="Xóa tìm kiếm"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">×</button>
          )}
        </div>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : "")} className={filterCls}>
          <option value="">Tất cả danh mục</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={brandId} onChange={(e) => setBrandId(e.target.value ? Number(e.target.value) : "")} className={filterCls}>
          <option value="">Tất cả thương hiệu</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <div className="flex items-center gap-1">
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as InventorySortBy | "")} className={filterCls}
            aria-label="Sắp xếp">
            {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.value ? `Sắp xếp: ${o.label}` : o.label}</option>)}
          </select>
          <button type="button" disabled={!sortBy} onClick={() => setDesc((d) => !d)}
            title={desc ? "Đang giảm dần" : "Đang tăng dần"}
            className={cn(filterCls, "min-w-[6.5rem] hover:bg-gray-50 disabled:opacity-40 dark:hover:bg-white/5")}>
            {desc ? "↓ Giảm dần" : "↑ Tăng dần"}
          </button>
        </div>
        {(hasFilter || sortBy) && (
          <button type="button" onClick={resetFilters}
            className="h-10 rounded-lg px-3 text-theme-sm text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5">
            Xóa bộ lọc
          </button>
        )}
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1.5 dark:border-gray-800 dark:bg-white/[0.03] custom-scrollbar">
        {STATUS_FILTERS.map((f) => (
          <button key={f.value} type="button" onClick={() => onStatusChange(f.value)}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-theme-xs font-medium transition-colors",
              status === f.value ? "bg-brand-500 text-white" : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5",
            )}>
            {f.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        {loading && items.length === 0 ? (
          <SkeletonRows />
        ) : items.length === 0 ? (
          <EmptyState icon="📦" text={hasFilter ? "Không có sản phẩm nào khớp bộ lọc." : "Chưa có dữ liệu tồn kho."}>
            {hasFilter && (
              <button type="button" onClick={resetFilters} className="mt-3 text-theme-sm font-medium text-brand-600 hover:underline">
                Xóa bộ lọc
              </button>
            )}
          </EmptyState>
        ) : (
          <div className={cn("transition-opacity", loading && "pointer-events-none opacity-60")}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-3">Sản phẩm</TableHead>
                  <TableHead className="px-3">Danh mục / Thương hiệu</TableHead>
                  <TableHead className="px-3">Vị trí</TableHead>
                  <TableHead className="px-3 text-right">Tồn kho</TableHead>
                  <TableHead className="px-3 text-right" title="Tồn tối thiểu / Điểm đặt hàng lại">Tối thiểu / Đặt lại</TableHead>
                  <TableHead className="px-3 text-right">Giá vốn TB</TableHead>
                  <TableHead className="px-3 text-right">Giá trị tồn</TableHead>
                  <TableHead className="px-3 text-right">Bán 30 ngày</TableHead>
                  <TableHead className="px-3 text-right">Đang về</TableHead>
                  <TableHead className="px-3">Cập nhật</TableHead>
                  <TableHead className="px-3 text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((it) => {
                  const st = STOCK_STATUS[it.status] ?? { label: it.status, color: "light" as BadgeColor };
                  const belowReorder = it.currentStock <= it.reorderPoint;
                  return (
                    <TableRow key={it.inventoryId} className="hover:bg-gray-50/50 dark:hover:bg-white/[0.02]">
                      <TableCell className="px-3 py-3">
                        <div className="flex min-w-[220px] items-center gap-3">
                          <Thumb url={it.imageUrl} />
                          <div className="min-w-0">
                            <Link to={`/admin/products/${it.productId}`}
                              className="line-clamp-2 font-medium text-gray-800 hover:text-brand-600 dark:text-white dark:hover:text-brand-400">
                              {it.productName}
                            </Link>
                            <p className="text-theme-xs text-gray-400">
                              #{it.productId}
                              {!it.productActive && <span className="ml-1.5 text-gray-500">· Đang ẩn</span>}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-3 py-3 text-theme-xs">
                        <p className="text-gray-700 dark:text-gray-300">{it.categoryName ?? "—"}</p>
                        <p className="text-gray-400">{it.brandName ?? "—"}</p>
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap text-theme-xs">
                        {it.location
                          ? <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-gray-600 dark:bg-white/5 dark:text-gray-300">{it.location}</span>
                          : <span className="text-gray-300 dark:text-gray-600">—</span>}
                      </TableCell>
                      <TableCell className="px-3 py-3 text-right">
                        <p className="text-base font-bold text-gray-900 dark:text-white">{fmtNum(it.currentStock)}</p>
                        <Badge color={st.color} className="mt-0.5 whitespace-nowrap">{st.label}</Badge>
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap text-right text-theme-xs">
                        <span className="text-gray-600 dark:text-gray-300">{fmtNum(it.minimumStock)}</span>
                        <span className="mx-1 text-gray-300">/</span>
                        <span className={cn(belowReorder ? "font-semibold text-brand-600 dark:text-brand-400" : "text-gray-600 dark:text-gray-300")}>
                          {fmtNum(it.reorderPoint)}
                        </span>
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap text-right text-theme-xs">{formatVND(it.averageCost)}</TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap text-right font-semibold text-gray-800 dark:text-white">
                        {formatVND(it.stockValue)}
                      </TableCell>
                      <TableCell className="px-3 py-3 text-right">{fmtNum(it.sold30Days)}</TableCell>
                      <TableCell className="px-3 py-3 text-right">
                        {it.incomingQuantity > 0
                          ? <span className="font-medium text-blue-light-600 dark:text-blue-light-400">+{fmtNum(it.incomingQuantity)}</span>
                          : <span className="text-gray-300 dark:text-gray-600">0</span>}
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap text-theme-xs text-gray-500">{fmtDT(it.lastUpdated)}</TableCell>
                      <TableCell className="px-3 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {canAdjust && (
                            <>
                              <button type="button" onClick={() => setAdjustItem(it)}
                                className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-theme-xs font-medium text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-500/10">
                                Điều chỉnh
                              </button>
                              <button type="button" onClick={() => setSettingsItem(it)}
                                className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-theme-xs text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5">
                                Cài đặt
                              </button>
                            </>
                          )}
                          <button type="button" onClick={() => onShowHistory(it)}
                            className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-theme-xs text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5">
                            Lịch sử
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Pager page={page} totalPages={totalPages} total={total} pageSize={PAGE_SIZE} unit="sản phẩm" onChange={setPage} />

      {adjustItem && (
        <AdjustModal item={adjustItem} onClose={() => setAdjustItem(null)}
          onSaved={(u) => { replaceRow(u); setAdjustItem(null); }} />
      )}
      {settingsItem && (
        <SettingsModal item={settingsItem} onClose={() => setSettingsItem(null)}
          onSaved={(u) => { replaceRow(u); setSettingsItem(null); }} />
      )}
    </div>
  );
}

// ── Tab: Lịch sử xuất nhập ────────────────────────────────────────────────────
function ReferenceCell({ m }: { m: InventoryMovement }) {
  const code = m.referenceCode || (m.referenceId ? `#${m.referenceId}` : null);
  switch (m.referenceType) {
    case "Order":
      return (
        <span className="whitespace-nowrap text-theme-xs">
          <span className="text-gray-400">Đơn hàng </span>
          <span className="font-mono font-semibold text-gray-700 dark:text-gray-200">{code ?? "—"}</span>
        </span>
      );
    case "SupplierOrder":
      return m.referenceId ? (
        <Link to={`/admin/purchase-orders/${m.referenceId}`}
          className="whitespace-nowrap font-mono text-theme-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
          {code}
        </Link>
      ) : <span className="text-gray-400">Phiếu nhập</span>;
    case "Stocktake":
      return m.referenceId ? (
        <Link to={`/admin/stocktakes/${m.referenceId}`}
          className="whitespace-nowrap font-mono text-theme-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
          {code}
        </Link>
      ) : <span className="text-gray-400">Kiểm kho</span>;
    case "Manual":
      return <span className="whitespace-nowrap text-theme-xs text-gray-500">Điều chỉnh tay</span>;
    default:
      return m.referenceType
        ? <span className="text-theme-xs text-gray-500">{m.referenceType}{code ? ` ${code}` : ""}</span>
        : <span className="text-gray-300 dark:text-gray-600">—</span>;
  }
}

function MovementsTab({ product, onPickProduct, onClearProduct, refreshKey }: {
  product: { id: number; name: string } | null;
  onPickProduct: (p: { id: number; name: string }) => void;
  onClearProduct: () => void;
  refreshKey: number;
}) {
  const toast = useToast();
  const PAGE_SIZE = 30;
  const [rows, setRows] = useState<InventoryMovement[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [type, setType] = useState<MovementType | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounced(searchInput.trim(), 400);
  const productId = product?.id;
  const reqId = useRef(0);

  useEffect(() => { setPage(1); }, [productId, type, from, to, search]);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const res = await warehouseApi.getMovements({
        productId,
        type: type || undefined,
        from: from || undefined,
        to: to || undefined,
        search: search || undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      if (id !== reqId.current) return;
      setRows(res.items ?? []);
      setTotal(res.totalCount ?? 0);
      setTotalPages(res.totalPages ?? 0);
    } catch (err) {
      if (id === reqId.current) toast.error("Không tải được lịch sử xuất nhập", getApiErrorMessage(err));
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [productId, type, from, to, search, page, toast]);

  // refreshKey: tải lại sau khi điều chỉnh tồn hoặc bấm "Làm mới"
  useEffect(() => { void load(); }, [load, refreshKey]);

  const hasFilter = !!product || !!type || !!from || !!to || !!search;
  const resetFilters = () => {
    onClearProduct(); setType(""); setFrom(""); setTo(""); setSearchInput("");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {product && (
          <span className="inline-flex h-10 items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 pl-3 pr-1.5 text-theme-sm text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300">
            <span className="max-w-[16rem] truncate">Sản phẩm: <b>{product.name}</b></span>
            <button type="button" onClick={onClearProduct} aria-label="Bỏ lọc sản phẩm"
              className="flex h-6 w-6 items-center justify-center rounded-md hover:bg-brand-100 dark:hover:bg-brand-500/20">
              ×
            </button>
          </span>
        )}
        <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Tìm sản phẩm, ghi chú, người thực hiện..."
          className={cn(filterCls, "w-full sm:w-72")} />
        <select value={type} onChange={(e) => setType(e.target.value as MovementType | "")} className={filterCls}>
          <option value="">Tất cả loại</option>
          {MOVEMENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-theme-xs text-gray-500">
          Từ
          <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={filterCls} />
        </label>
        <label className="flex items-center gap-1.5 text-theme-xs text-gray-500">
          Đến
          <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={filterCls} />
        </label>
        {hasFilter && (
          <button type="button" onClick={resetFilters}
            className="h-10 rounded-lg px-3 text-theme-sm text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5">
            Xóa bộ lọc
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        {loading && rows.length === 0 ? (
          <SkeletonRows />
        ) : rows.length === 0 ? (
          <EmptyState icon="🧾" text={hasFilter ? "Không có giao dịch nào khớp bộ lọc." : "Chưa có lịch sử xuất nhập."} />
        ) : (
          <div className={cn("transition-opacity", loading && "pointer-events-none opacity-60")}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-3">Thời gian</TableHead>
                  <TableHead className="px-3">Sản phẩm</TableHead>
                  <TableHead className="px-3">Loại</TableHead>
                  <TableHead className="px-3 text-right">Số lượng</TableHead>
                  <TableHead className="px-3 text-right">Đơn giá vốn</TableHead>
                  <TableHead className="px-3">Chứng từ</TableHead>
                  <TableHead className="px-3">Ghi chú</TableHead>
                  <TableHead className="px-3">Người thực hiện</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((m) => (
                  <TableRow key={m.id} className="hover:bg-gray-50/50 dark:hover:bg-white/[0.02]">
                    <TableCell className="px-3 py-3 whitespace-nowrap text-theme-xs text-gray-500">{fmtDT(m.transactionDate)}</TableCell>
                    <TableCell className="px-3 py-3">
                      {product?.id === m.productId ? (
                        <span className="font-medium text-gray-800 dark:text-white">{m.productName}</span>
                      ) : (
                        <button type="button" onClick={() => onPickProduct({ id: m.productId, name: m.productName })}
                          title="Lọc theo sản phẩm này"
                          className="text-left font-medium text-gray-800 hover:text-brand-600 dark:text-white dark:hover:text-brand-400">
                          {m.productName}
                        </button>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-3">
                      <Badge color={MOVEMENT_BADGE[m.transactionType as MovementType] ?? "light"} className="whitespace-nowrap">
                        {movementLabel(m.transactionType)}
                      </Badge>
                    </TableCell>
                    <TableCell className={cn(
                      "px-3 py-3 text-right text-base font-bold",
                      m.quantity > 0 ? "text-success-600 dark:text-success-500" : m.quantity < 0 ? "text-error-500" : "text-gray-400",
                    )}>
                      {signed(m.quantity)}
                    </TableCell>
                    <TableCell className="px-3 py-3 whitespace-nowrap text-right text-theme-xs">
                      {m.unitCost > 0 ? formatVND(m.unitCost) : <span className="text-gray-300 dark:text-gray-600">—</span>}
                    </TableCell>
                    <TableCell className="px-3 py-3"><ReferenceCell m={m} /></TableCell>
                    <TableCell className="px-3 py-3 text-theme-xs text-gray-600 dark:text-gray-400">
                      <p className="line-clamp-2 max-w-xs" title={m.notes ?? undefined}>{m.notes || "—"}</p>
                    </TableCell>
                    <TableCell className="px-3 py-3 whitespace-nowrap text-theme-xs text-gray-500">{m.createdBy || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Pager page={page} totalPages={totalPages} total={total} pageSize={PAGE_SIZE} unit="giao dịch" onChange={setPage} />
    </div>
  );
}

// ── Tab: Gợi ý nhập hàng ──────────────────────────────────────────────────────
function ReorderTab({ canPurchase, refreshKey }: { canPurchase: boolean; refreshKey: number }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [rows, setRows] = useState<ReorderSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  useEffect(() => {
    let alive = true;
    setLoading(true);
    warehouseApi.getReorderSuggestions(50)
      .then((r) => {
        if (!alive) return;
        setRows(r ?? []);
        // Giữ lựa chọn còn hợp lệ
        setSelected((prev) => new Set([...prev].filter((id) => (r ?? []).some((x) => x.productId === id))));
      })
      .catch((err) => { if (alive) toast.error("Không tải được gợi ý nhập hàng", getApiErrorMessage(err)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [refreshKey, toast]);

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.productId));
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.productId)));
  const toggle = (id: number) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const picked = useMemo(() => rows.filter((r) => selected.has(r.productId)), [rows, selected]);
  const pickedTotal = picked.reduce((s, r) => s + r.suggestedQuantity * r.lastPurchasePrice, 0);

  const createPurchaseOrder = () => {
    if (picked.length === 0) return;
    const prefill: PurchaseOrderPrefillLine[] = picked.map((r) => ({
      productId: r.productId,
      productName: r.productName,
      quantity: r.suggestedQuantity,
      unitCost: r.lastPurchasePrice,
    }));
    navigate("/admin/purchase-orders/new", { state: { prefill } });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-theme-sm text-gray-500">
          Sản phẩm có <b>tồn + hàng đang về ≤ điểm đặt hàng lại</b>. Số lượng gợi ý nhắm đủ bán khoảng 45 ngày
          (tối thiểu gấp đôi điểm đặt hàng lại), đã trừ hàng đang về.
        </p>
        {canPurchase && (
          <div className="flex items-center gap-3">
            {picked.length > 0 && (
              <span className="text-theme-sm text-gray-500">
                Đã chọn <b className="text-gray-800 dark:text-white">{picked.length}</b> · dự kiến{" "}
                <b className="text-gray-800 dark:text-white">{formatVND(pickedTotal)}</b>
              </span>
            )}
            <Button size="sm" disabled={picked.length === 0} onClick={createPurchaseOrder}>
              Tạo phiếu nhập{picked.length > 0 ? ` (${picked.length})` : ""}
            </Button>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        {loading && rows.length === 0 ? (
          <SkeletonRows rows={6} />
        ) : rows.length === 0 ? (
          <EmptyState icon="✅" text="Không có sản phẩm nào cần nhập thêm." />
        ) : (
          <div className={cn("transition-opacity", loading && "pointer-events-none opacity-60")}>
            <Table>
              <TableHeader>
                <TableRow>
                  {canPurchase && (
                    <TableHead className="w-10 px-3">
                      <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Chọn tất cả"
                        className="h-4 w-4 accent-brand-500" />
                    </TableHead>
                  )}
                  <TableHead className="px-3">Sản phẩm</TableHead>
                  <TableHead className="px-3 text-right">Tồn hiện tại</TableHead>
                  <TableHead className="px-3 text-right">Điểm đặt lại</TableHead>
                  <TableHead className="px-3 text-right">Đang về</TableHead>
                  <TableHead className="px-3 text-right">Bán 30 ngày</TableHead>
                  <TableHead className="px-3 text-right">SL gợi ý</TableHead>
                  <TableHead className="px-3 text-right">Giá nhập gần nhất</TableHead>
                  <TableHead className="px-3 text-right">Thành tiền dự kiến</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const checked = selected.has(r.productId);
                  return (
                    <TableRow key={r.productId}
                      onClick={canPurchase ? () => toggle(r.productId) : undefined}
                      className={cn(
                        "hover:bg-gray-50/50 dark:hover:bg-white/[0.02]",
                        canPurchase && "cursor-pointer",
                        checked && "bg-brand-50/40 dark:bg-brand-500/5",
                      )}>
                      {canPurchase && (
                        <TableCell className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" checked={checked} onChange={() => toggle(r.productId)}
                            aria-label={`Chọn ${r.productName}`} className="h-4 w-4 accent-brand-500" />
                        </TableCell>
                      )}
                      <TableCell className="px-3 py-3">
                        <div className="flex min-w-[220px] items-center gap-3">
                          <Thumb url={r.imageUrl} />
                          <Link to={`/admin/products/${r.productId}`} onClick={(e) => e.stopPropagation()}
                            className="line-clamp-2 font-medium text-gray-800 hover:text-brand-600 dark:text-white dark:hover:text-brand-400">
                            {r.productName}
                          </Link>
                        </div>
                      </TableCell>
                      <TableCell className={cn("px-3 py-3 text-right font-semibold",
                        r.currentStock <= 0 ? "text-error-500" : "text-gray-800 dark:text-white")}>
                        {fmtNum(r.currentStock)}
                      </TableCell>
                      <TableCell className="px-3 py-3 text-right">{fmtNum(r.reorderPoint)}</TableCell>
                      <TableCell className="px-3 py-3 text-right">
                        {r.incomingQuantity > 0
                          ? <span className="text-blue-light-600 dark:text-blue-light-400">+{fmtNum(r.incomingQuantity)}</span>
                          : <span className="text-gray-300 dark:text-gray-600">0</span>}
                      </TableCell>
                      <TableCell className="px-3 py-3 text-right">{fmtNum(r.sold30Days)}</TableCell>
                      <TableCell className="px-3 py-3 text-right text-base font-bold text-brand-600 dark:text-brand-400">
                        {fmtNum(r.suggestedQuantity)}
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap text-right text-theme-xs">
                        {r.lastPurchasePrice > 0 ? formatVND(r.lastPurchasePrice) : <span className="text-gray-400">Chưa có</span>}
                      </TableCell>
                      <TableCell className="px-3 py-3 whitespace-nowrap text-right font-medium text-gray-800 dark:text-white">
                        {r.lastPurchasePrice > 0 ? formatVND(r.lastPurchasePrice * r.suggestedQuantity) : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {!canPurchase && rows.length > 0 && (
        <p className="text-theme-xs text-gray-400">Cần quyền quản lý nhập hàng để tạo phiếu nhập từ gợi ý.</p>
      )}
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
const TABS: { key: TabKey; label: string }[] = [
  { key: "stock", label: "Tồn kho" },
  { key: "movements", label: "Lịch sử xuất nhập" },
  { key: "reorder", label: "Gợi ý nhập hàng" },
];

export default function InventoryPage() {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canAdjust = hasPermission(PERMS.InventoryAdjust);
  const canPurchase = hasPermission(PERMS.PurchasingManage);
  const canSeePurchasing = hasPermission([PERMS.PurchasingView, PERMS.PurchasingManage, PERMS.PurchasingReceive]);

  const [summary, setSummary] = useState<InventorySummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>("stock");
  // Chỉ mount tab khi đã mở lần đầu, sau đó giữ nguyên để không mất bộ lọc
  const [visited, setVisited] = useState<Set<TabKey>>(() => new Set<TabKey>(["stock"]));
  const [stockStatus, setStockStatus] = useState<InventoryStatusFilter>("all");
  const [movementProduct, setMovementProduct] = useState<{ id: number; name: string } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      setSummary(await warehouseApi.getSummary());
    } catch (err) {
      toast.error("Không tải được tổng quan kho", getApiErrorMessage(err));
    } finally {
      setSummaryLoading(false);
    }
  }, [toast]);

  useEffect(() => { void loadSummary(); }, [loadSummary]);

  const openTab = (key: TabKey) => {
    setTab(key);
    setVisited((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
  };

  // Sau khi điều chỉnh: dòng tồn kho đã được thay tại chỗ, chỉ cần làm mới tổng quan + các tab khác
  const handleChanged = () => {
    void loadSummary();
    setRefreshKey((k) => k + 1);
  };

  const handleReloadAll = () => {
    handleChanged();
    setReloadKey((k) => k + 1);
  };

  const showHistory = (item: InventoryItem) => {
    setMovementProduct({ id: item.productId, name: item.productName });
    openTab("movements");
  };

  const pickStatus = (s: InventoryStatusFilter) => {
    setStockStatus(s);
    openTab("stock");
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-title-sm font-bold text-gray-900 dark:text-white">Quản lý tồn kho</h1>
          <p className="text-theme-sm text-gray-500">Theo dõi số tồn, lịch sử xuất nhập và gợi ý nhập hàng</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleReloadAll} disabled={summaryLoading}>
          ↻ Làm mới
        </Button>
      </div>

      <SummaryCards summary={summary} loading={summaryLoading} canSeePurchasing={canSeePurchasing} onPickStatus={pickStatus} />

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200 dark:border-gray-800">
        {TABS.map((t) => (
          <button key={t.key} type="button" onClick={() => openTab(t.key)}
            className={cn(
              "-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-theme-sm font-medium transition-colors",
              tab === t.key
                ? "border-brand-500 text-brand-600 dark:text-brand-400"
                : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200",
            )}>
            {t.label}
          </button>
        ))}
      </div>

      <div hidden={tab !== "stock"}>
        <StockTab status={stockStatus} onStatusChange={setStockStatus} canAdjust={canAdjust}
          onChanged={handleChanged} onShowHistory={showHistory} reloadKey={reloadKey} />
      </div>
      {visited.has("movements") && (
        <div hidden={tab !== "movements"}>
          <MovementsTab product={movementProduct} onPickProduct={setMovementProduct}
            onClearProduct={() => setMovementProduct(null)} refreshKey={refreshKey} />
        </div>
      )}
      {visited.has("reorder") && (
        <div hidden={tab !== "reorder"}>
          <ReorderTab canPurchase={canPurchase} refreshKey={refreshKey} />
        </div>
      )}
    </div>
  );
}
