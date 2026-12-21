import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  purchaseOrderApi,
  purchasingInventoryApi,
  supplierApi,
  formatThousands,
  parseThousands,
  purchaseStatusMeta,
  toDateOnly,
  todayLocalIso,
  type InventoryLookupItem,
  type PurchaseOrderDetailDto,
  type PurchasePrefillLine,
  type SupplierDto,
  type UpsertPurchaseOrderRequest,
} from "@/api/purchasing.api";
import { productApi } from "@/api/product.api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/components/ui/ConfirmModal";
import { PERMS } from "@/auth/permissions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, Input, Select, Textarea } from "@/components/ui/Input";
import { getApiErrorMessage } from "@/utils/apiError";
import { formatVND } from "@/utils/format";
import { getImageUrl, IMAGE_PLACEHOLDER } from "@/utils/image";
import { clsx } from "clsx";

// ── Types & constants ─────────────────────────────────────────────────────────
const MAX_LINES = 200;
const MAX_QTY = 10_000;
const MAX_UNIT_COST = 1_000_000_000;

interface LineState {
  key: string;
  productId: number;
  productName: string;
  imageUrl?: string | null;
  /** Giữ chuỗi thô để người dùng có thể xóa trắng khi gõ. */
  quantity: string;
  unitCost: number | null;
  notes: string;
  currentStock?: number | null;
  lastPurchasePrice?: number | null;
}

interface LineErrors { quantity?: string; unitCost?: string; notes?: string }

interface ProductOption {
  productId: number;
  name: string;
  imageUrl?: string | null;
  price?: number | null;
  isActive?: boolean;
  currentStock?: number | null;
  lastPurchasePrice?: number | null;
  averageCost?: number | null;
}

let keySeq = 0;
const newKey = () => `l${Date.now().toString(36)}${(keySeq++).toString(36)}`;

function validateLine(l: LineState): LineErrors {
  const e: LineErrors = {};
  const raw = l.quantity.trim();
  const q = Number(raw);
  if (!raw) e.quantity = "Nhập số lượng.";
  else if (!Number.isInteger(q) || q < 1 || q > MAX_QTY) e.quantity = "Số lượng là số nguyên từ 1 đến 10.000.";
  if (l.unitCost === null) e.unitCost = "Nhập đơn giá nhập.";
  else if (l.unitCost < 0 || l.unitCost > MAX_UNIT_COST) e.unitCost = "Đơn giá nhập tối đa 1.000.000.000 ₫.";
  if (l.notes.trim().length > 500) e.notes = "Ghi chú dòng tối đa 500 ký tự.";
  return e;
}

const lineQty = (l: LineState) => {
  const q = Number(l.quantity);
  return Number.isInteger(q) && q > 0 ? q : 0;
};

/** Đọc location.state.prefill (từ tab "Gợi ý nhập hàng" của trang tồn kho), gộp dòng trùng sản phẩm. */
function readPrefill(state: unknown): LineState[] {
  const raw = (state as { prefill?: unknown } | null)?.prefill;
  if (!Array.isArray(raw)) return [];
  const byProduct = new Map<number, LineState>();
  for (const item of raw as Partial<PurchasePrefillLine>[]) {
    const productId = Number(item?.productId);
    if (!Number.isInteger(productId) || productId <= 0) continue;
    const qty = Math.min(MAX_QTY, Math.max(1, Math.round(Number(item.quantity) || 1)));
    const cost = Number(item.unitCost);
    const existing = byProduct.get(productId);
    if (existing) {
      existing.quantity = String(Math.min(MAX_QTY, Number(existing.quantity) + qty));
      continue;
    }
    if (byProduct.size >= MAX_LINES) break;
    byProduct.set(productId, {
      key: newKey(),
      productId,
      productName: String(item.productName ?? `Sản phẩm #${productId}`),
      quantity: String(qty),
      unitCost: Number.isFinite(cost) && cost > 0 ? Math.round(cost) : null,
      notes: "",
    });
  }
  return [...byProduct.values()];
}

const linesFromDetail = (d: PurchaseOrderDetailDto): LineState[] =>
  d.items.map((i) => ({
    key: newKey(),
    productId: i.productId,
    productName: i.productName,
    imageUrl: i.imageUrl,
    quantity: String(i.quantity),
    unitCost: i.unitCost,
    notes: i.notes ?? "",
    currentStock: i.currentStock,
  }));

// ── Money input (VND, phân cách hàng nghìn, giữ vị trí con trỏ) ──────────────
function MoneyInput({ value, onChange, invalid, ariaLabel }: {
  value: number | null;
  onChange: (v: number | null) => void;
  invalid?: boolean;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const pendingDigits = useRef<number | null>(null);
  const display = formatThousands(value);

  useLayoutEffect(() => {
    const el = ref.current;
    const digits = pendingDigits.current;
    if (!el || digits === null || document.activeElement !== el) return;
    pendingDigits.current = null;
    let pos = 0;
    let seen = 0;
    while (pos < display.length && seen < digits) {
      if (/\d/.test(display[pos])) seen++;
      pos++;
    }
    el.setSelectionRange(pos, pos);
  }, [display]);

  return (
    <div className="relative">
      <input
        ref={ref}
        inputMode="numeric"
        aria-label={ariaLabel}
        value={display}
        placeholder="0"
        onChange={(e) => {
          const caret = e.target.selectionStart ?? e.target.value.length;
          pendingDigits.current = e.target.value.slice(0, caret).replace(/\D/g, "").length;
          onChange(parseThousands(e.target.value));
        }}
        className={clsx(
          "h-10 w-full rounded-lg border bg-white pl-3 pr-7 text-right text-theme-sm tabular-nums text-gray-800 focus:outline-none dark:bg-gray-900 dark:text-gray-200",
          invalid
            ? "border-error-400 focus:border-error-500 dark:border-error-500/60"
            : "border-gray-200 focus:border-brand-400 dark:border-gray-800",
        )}
      />
      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-theme-xs text-gray-400">₫</span>
    </div>
  );
}

function StockTag({ stock }: { stock?: number | null }) {
  if (stock === null || stock === undefined) return null;
  return (
    <span className={clsx(
      "inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
      stock <= 0
        ? "bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-400"
        : "bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-gray-300",
    )}>
      Tồn: {stock}
    </span>
  );
}

// ── Product picker ────────────────────────────────────────────────────────────
function ProductPicker({ existingIds, showStock, disabled, onPick }: {
  existingIds: Set<number>;
  showStock: boolean;
  disabled?: boolean;
  onPick: (o: ProductOption) => void;
}) {
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProductOption[]>([]);
  const [highlight, setHighlight] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!open) return;
    const mySeq = ++seq.current;
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      const q = term.trim() || undefined;
      const [prod, inv] = await Promise.allSettled([
        productApi.getAll({ search: q, pageNumber: 1, pageSize: 12 }),
        showStock
          ? purchasingInventoryApi.search({ search: q, page: 1, pageSize: 30 })
          : Promise.resolve(null),
      ]);
      if (mySeq !== seq.current) return;

      const invMap = new Map<number, InventoryLookupItem>();
      if (inv.status === "fulfilled" && inv.value) inv.value.items.forEach((i) => invMap.set(i.productId, i));

      const merged: ProductOption[] = [];
      const seen = new Set<number>();
      if (prod.status === "fulfilled") {
        for (const p of prod.value.items ?? []) {
          const iv = invMap.get(p.id);
          seen.add(p.id);
          merged.push({
            productId: p.id,
            name: p.name,
            imageUrl: p.mainImageUrl ?? iv?.imageUrl,
            price: p.price,
            isActive: p.isActive,
            currentStock: iv?.currentStock ?? null,
            lastPurchasePrice: iv?.lastPurchasePrice ?? null,
            averageCost: iv?.averageCost ?? null,
          });
        }
      }
      // Sản phẩm chỉ tìm thấy qua tồn kho (vd: tìm theo mã số)
      invMap.forEach((iv) => {
        if (seen.has(iv.productId) || merged.length >= 15) return;
        merged.push({
          productId: iv.productId,
          name: iv.productName,
          imageUrl: iv.imageUrl,
          currentStock: iv.currentStock,
          lastPurchasePrice: iv.lastPurchasePrice,
          averageCost: iv.averageCost,
        });
      });

      setResults(merged);
      setHighlight(0);
      if (prod.status === "rejected" && merged.length === 0) {
        setError(getApiErrorMessage(prod.reason, "Không tìm được sản phẩm."));
      }
      setLoading(false);
    }, 300);
    return () => clearTimeout(t);
  }, [term, open, showStock]);

  // Đóng khi bấm ra ngoài
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const pick = (o: ProductOption) => {
    onPick(o);
    setTerm("");
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter")) { setOpen(true); e.preventDefault(); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setHighlight((h) => Math.min(h + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHighlight((h) => Math.max(h - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const o = results[highlight];
      if (o) pick(o);
    } else if (e.key === "Escape") setOpen(false);
  };

  return (
    <div ref={boxRef} className="relative">
      <div className="relative">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
          <path d="M21 21l-4.35-4.35M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z" />
        </svg>
        <input
          value={term}
          disabled={disabled}
          onChange={(e) => { setTerm(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={disabled ? `Đã đạt tối đa ${MAX_LINES} dòng` : "Tìm sản phẩm theo tên để thêm vào phiếu..."}
          className="h-11 w-full rounded-lg border border-gray-200 bg-white pl-10 pr-3 text-theme-sm text-gray-800 placeholder:text-gray-400 focus:border-brand-400 focus:outline-none disabled:bg-gray-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200"
        />
      </div>

      {open && !disabled && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-96 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-theme-lg custom-scrollbar dark:border-gray-700 dark:bg-gray-900">
          {loading && results.length === 0 ? (
            <div className="space-y-2 p-3">
              {[1, 2, 3].map((i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />)}
            </div>
          ) : error ? (
            <p className="px-4 py-6 text-center text-theme-sm text-error-500">{error}</p>
          ) : results.length === 0 ? (
            <p className="px-4 py-6 text-center text-theme-sm text-gray-500">
              {term.trim() ? `Không tìm thấy sản phẩm "${term.trim()}".` : "Nhập tên sản phẩm để tìm."}
            </p>
          ) : (
            <ul className={clsx("py-1", loading && "opacity-60")}>
              {results.map((o, idx) => {
                const added = existingIds.has(o.productId);
                return (
                  <li key={o.productId}>
                    <button
                      type="button"
                      onMouseEnter={() => setHighlight(idx)}
                      onClick={() => pick(o)}
                      className={clsx(
                        "flex w-full items-center gap-3 px-3 py-2 text-left transition-colors",
                        idx === highlight ? "bg-gray-50 dark:bg-white/5" : "",
                      )}
                    >
                      <img src={o.imageUrl ? getImageUrl(o.imageUrl) : IMAGE_PLACEHOLDER}
                        onError={(e) => { (e.target as HTMLImageElement).src = IMAGE_PLACEHOLDER; }}
                        alt="" className="h-10 w-10 shrink-0 rounded-lg bg-gray-100 object-cover dark:bg-gray-800" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-theme-sm font-medium text-gray-800 dark:text-white">{o.name}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-theme-xs text-gray-400">
                          <span>#{o.productId}</span>
                          {o.price ? <span>· Giá bán {formatVND(o.price)}</span> : null}
                          {o.lastPurchasePrice ? <span>· Nhập gần nhất {formatVND(o.lastPurchasePrice)}</span> : null}
                          <StockTag stock={o.currentStock} />
                          {o.isActive === false && <Badge color="light">Ngừng bán</Badge>}
                        </div>
                      </div>
                      {added
                        ? <Badge color="success">Đã thêm</Badge>
                        : <span className="text-theme-xs font-medium text-brand-500">+ Thêm</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function PurchaseOrderFormPage() {
  const { id } = useParams<{ id: string }>();
  const orderId = id ? Number(id) : null;
  const isEdit = orderId !== null;
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { hasPermission } = useAuth();
  const showStock = hasPermission(PERMS.InventoryView);

  const [prefillLines] = useState<LineState[]>(() => (isEdit ? [] : readPrefill(location.state)));
  const [lines, setLines] = useState<LineState[]>(prefillLines);
  const [supplierId, setSupplierId] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [originalExpected, setOriginalExpected] = useState("");
  const [notes, setNotes] = useState("");

  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [suppliersLoading, setSuppliersLoading] = useState(true);
  const [order, setOrder] = useState<PurchaseOrderDetailDto | null>(null);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [flashKey, setFlashKey] = useState<string | null>(null);

  // Nhà cung cấp đang hợp tác
  useEffect(() => {
    let alive = true;
    supplierApi.getAll({ active: true })
      .then((data) => { if (alive) setSuppliers(data); })
      .catch((err) => toast.error("Không tải được nhà cung cấp", getApiErrorMessage(err)))
      .finally(() => { if (alive) setSuppliersLoading(false); });
    return () => { alive = false; };
  }, [toast]);

  // Chế độ sửa: tải phiếu
  const loadOrder = useCallback(async () => {
    if (orderId === null) return;
    if (!Number.isInteger(orderId) || orderId <= 0) {
      setLoadError("Mã phiếu nhập không hợp lệ.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const d = await purchaseOrderApi.getById(orderId);
      setOrder(d);
      setSupplierId(String(d.supplierId));
      setExpectedDate(toDateOnly(d.expectedDate));
      setOriginalExpected(toDateOnly(d.expectedDate));
      setNotes(d.notes ?? "");
      setLines(linesFromDetail(d));
    } catch (err) {
      setLoadError(getApiErrorMessage(err, "Không tải được phiếu nhập."));
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => { void loadOrder(); }, [loadOrder]);

  // Dòng gợi ý chưa có số tồn → lấy từ danh sách "cần nhập thêm" của kho
  useEffect(() => {
    if (!showStock || prefillLines.length === 0) return;
    let alive = true;
    purchasingInventoryApi.search({ status: "reorder", page: 1, pageSize: 200 })
      .then((res) => {
        if (!alive) return;
        const map = new Map(res.items.map((i) => [i.productId, i]));
        setLines((prev) => prev.map((l) => {
          const iv = map.get(l.productId);
          if (!iv) return l;
          return {
            ...l,
            currentStock: l.currentStock ?? iv.currentStock,
            imageUrl: l.imageUrl ?? iv.imageUrl,
            lastPurchasePrice: l.lastPurchasePrice ?? (iv.lastPurchasePrice || null),
          };
        }));
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [showStock, prefillLines]);

  const editBlocked = !!order && (order.status !== "Pending" || order.items.some((i) => i.receivedQuantity > 0));

  // Nhà cung cấp hiện tại của phiếu có thể đã ngừng hợp tác → vẫn giữ trong danh sách chọn
  const supplierOptions = useMemo(() => {
    const opts = suppliers.map((s) => ({ id: s.id, name: s.name, inactive: false }));
    if (order && !suppliers.some((s) => s.id === order.supplierId)) {
      opts.unshift({ id: order.supplierId, name: order.supplierName, inactive: true });
    }
    return opts;
  }, [suppliers, order]);
  const selectedSupplier = suppliers.find((s) => String(s.id) === supplierId);

  const existingIds = useMemo(() => new Set(lines.map((l) => l.productId)), [lines]);

  const lineErrors = useMemo(() => {
    const m = new Map<string, LineErrors>();
    lines.forEach((l) => m.set(l.key, validateLine(l)));
    return m;
  }, [lines]);

  const formErrors = useMemo(() => {
    const e: { supplier?: string; expectedDate?: string; notes?: string; lines?: string } = {};
    if (!supplierId) e.supplier = "Vui lòng chọn nhà cung cấp.";
    if (expectedDate && expectedDate !== originalExpected && expectedDate < todayLocalIso())
      e.expectedDate = "Ngày dự kiến giao không được trước hôm nay.";
    if (notes.trim().length > 1000) e.notes = "Ghi chú tối đa 1000 ký tự.";
    if (lines.length === 0) e.lines = "Phiếu nhập cần ít nhất một sản phẩm.";
    else if (lines.length > MAX_LINES) e.lines = `Một phiếu nhập tối đa ${MAX_LINES} dòng.`;
    return e;
  }, [supplierId, expectedDate, originalExpected, notes, lines]);

  const hasLineErrors = [...lineErrors.values()].some((e) => e.quantity || e.unitCost || e.notes);
  const hasErrors = hasLineErrors || Object.values(formErrors).some(Boolean);

  const totals = useMemo(() => ({
    units: lines.reduce((s, l) => s + lineQty(l), 0),
    amount: lines.reduce((s, l) => s + lineQty(l) * (l.unitCost ?? 0), 0),
  }), [lines]);

  // ── Line actions ──
  const flash = (key: string) => {
    setFlashKey(key);
    setTimeout(() => setFlashKey((k) => (k === key ? null : k)), 1500);
    requestAnimationFrame(() => {
      document.getElementById(`po-line-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const addProduct = (o: ProductOption) => {
    const dup = lines.find((l) => l.productId === o.productId);
    if (dup) {
      toast.warning("Sản phẩm đã có trong phiếu", "Hãy điều chỉnh số lượng ở dòng hiện có.");
      flash(dup.key);
      return;
    }
    if (lines.length >= MAX_LINES) {
      toast.warning(`Một phiếu nhập tối đa ${MAX_LINES} dòng`);
      return;
    }
    const defaultCost = o.lastPurchasePrice && o.lastPurchasePrice > 0
      ? o.lastPurchasePrice
      : o.averageCost && o.averageCost > 0 ? Math.round(o.averageCost) : null;
    const line: LineState = {
      key: newKey(),
      productId: o.productId,
      productName: o.name,
      imageUrl: o.imageUrl,
      quantity: "1",
      unitCost: defaultCost,
      notes: "",
      currentStock: o.currentStock,
      lastPurchasePrice: o.lastPurchasePrice || null,
    };
    setLines((prev) => [...prev, line]);
    flash(line.key);
  };

  const updateLine = (key: string, patch: Partial<LineState>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const removeLine = (key: string) => setLines((prev) => prev.filter((l) => l.key !== key));

  const clearLines = async () => {
    const ok = await confirm({
      title: "Xóa tất cả sản phẩm?",
      message: `${lines.length} dòng sẽ bị xóa khỏi phiếu đang soạn.`,
      confirmLabel: "Xóa tất cả",
      variant: "danger",
    });
    if (ok) setLines([]);
  };

  // ── Save ──
  const handleSave = async () => {
    setSubmitted(true);
    setServerError(null);
    if (hasErrors) {
      toast.error("Phiếu nhập chưa hợp lệ", "Vui lòng kiểm tra các ô được đánh dấu đỏ.");
      return;
    }
    const body: UpsertPurchaseOrderRequest = {
      supplierId: Number(supplierId),
      expectedDate: expectedDate || null,
      notes: notes.trim() || null,
      items: lines.map((l) => ({
        productId: l.productId,
        quantity: Number(l.quantity),
        unitCost: l.unitCost ?? 0,
        notes: l.notes.trim() || null,
      })),
    };
    setSaving(true);
    try {
      const res = isEdit && orderId !== null
        ? await purchaseOrderApi.update(orderId, body)
        : await purchaseOrderApi.create(body);
      toast.success(isEdit ? "Đã cập nhật phiếu nhập" : "Đã lập phiếu nhập", res.purchaseNumber);
      navigate(`/admin/purchase-orders/${res.id}`, { replace: true });
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setServerError(msg);
      toast.error(isEdit ? "Cập nhật phiếu nhập thất bại" : "Lập phiếu nhập thất bại", msg);
    } finally {
      setSaving(false);
    }
  };

  const backHref = isEdit && orderId ? `/admin/purchase-orders/${orderId}` : "/admin/purchase-orders";
  const show = (msg?: string) => (submitted ? msg : undefined);

  // ── Render: trạng thái tải / chặn sửa ──
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
        <div className="h-40 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800" />
        <div className="h-72 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800" />
      </div>
    );
  }

  if (loadError || (isEdit && !order)) {
    return (
      <Card className="mx-auto max-w-lg py-12 text-center">
        <div className="mb-2 text-4xl">⚠️</div>
        <p className="font-medium text-gray-800 dark:text-white">Không mở được phiếu nhập</p>
        <p className="mt-1 text-theme-sm text-gray-500 whitespace-pre-line">{loadError}</p>
        <div className="mt-5 flex justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate("/admin/purchase-orders")}>← Danh sách phiếu nhập</Button>
          <Button size="sm" onClick={() => void loadOrder()}>Thử lại</Button>
        </div>
      </Card>
    );
  }

  if (order && editBlocked) {
    const meta = purchaseStatusMeta(order.status);
    return (
      <Card className="mx-auto max-w-lg py-12 text-center">
        <div className="mb-2 text-4xl">🔒</div>
        <p className="font-semibold text-gray-800 dark:text-white">Không thể sửa phiếu {order.purchaseNumber}</p>
        <p className="mt-2 text-theme-sm text-gray-500">
          Chỉ sửa được phiếu đang <strong>Chờ giao</strong> và chưa nhận hàng. Phiếu này hiện ở trạng thái{" "}
          <Badge color={meta.color}>{meta.label}</Badge>
          {order.receivedQuantity > 0 && <> và đã nhận {order.receivedQuantity}/{order.totalQuantity} sản phẩm</>}.
        </p>
        <div className="mt-5">
          <Link to={`/admin/purchase-orders/${order.id}`}
            className="inline-flex h-9 items-center rounded-lg bg-brand-500 px-4 text-theme-sm font-medium text-white hover:bg-brand-600">
            ← Quay lại phiếu nhập
          </Link>
        </div>
      </Card>
    );
  }

  // ── Render: form ──
  return (
    <div className="space-y-5 pb-24">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to={backHref} className="text-theme-xs text-gray-500 hover:text-brand-500">
            ← {isEdit ? "Quay lại phiếu nhập" : "Phiếu nhập hàng"}
          </Link>
          <h1 className="mt-1 text-title-sm font-bold text-gray-900 dark:text-white">
            {isEdit ? `Sửa phiếu ${order?.purchaseNumber ?? ""}` : "Lập phiếu nhập hàng"}
          </h1>
        </div>
      </div>

      {prefillLines.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-blue-light-200 bg-blue-light-50 px-4 py-3 text-theme-sm text-blue-light-700 dark:border-blue-light-500/30 dark:bg-blue-light-500/10 dark:text-blue-light-300">
          <span>💡</span>
          <p>Đã thêm sẵn {prefillLines.length} sản phẩm từ <strong>Gợi ý nhập hàng</strong>. Kiểm tra số lượng, đơn giá rồi chọn nhà cung cấp.</p>
        </div>
      )}

      {serverError && (
        <div className="rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-theme-sm text-error-600 whitespace-pre-line dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-400">
          {serverError}
        </div>
      )}

      {/* Thông tin chung */}
      <Card>
        <h2 className="mb-4 text-base font-semibold text-gray-800 dark:text-white/90">Thông tin phiếu</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <Field label="Nhà cung cấp" required error={show(formErrors.supplier)}
              hint={selectedSupplier
                ? [selectedSupplier.contactName, selectedSupplier.phone, selectedSupplier.email].filter(Boolean).join(" · ") || undefined
                : supplierOptions.length === 0 && !suppliersLoading ? "Chưa có nhà cung cấp đang hợp tác." : undefined}>
              <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} disabled={suppliersLoading}
                className={clsx(submitted && formErrors.supplier && "border-error-400")}>
                <option value="">{suppliersLoading ? "Đang tải..." : "— Chọn nhà cung cấp —"}</option>
                {supplierOptions.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}{s.inactive ? " (ngừng hợp tác)" : ""}</option>
                ))}
              </Select>
            </Field>
            {supplierOptions.length === 0 && !suppliersLoading && hasPermission(PERMS.SuppliersManage) && (
              <Link to="/admin/suppliers" className="mt-1 inline-block text-theme-xs text-brand-500 hover:underline">
                + Thêm nhà cung cấp
              </Link>
            )}
          </div>
          <Field label="Ngày dự kiến giao" error={show(formErrors.expectedDate)}>
            <Input type="date" value={expectedDate} min={isEdit ? undefined : todayLocalIso()}
              onChange={(e) => setExpectedDate(e.target.value)} />
          </Field>
          <div className="md:col-span-3">
            <Field label="Ghi chú" error={show(formErrors.notes)} hint={`${notes.length}/1000`}>
              <Textarea rows={2} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)}
                placeholder="Điều khoản thanh toán, kho nhận, người giao..." />
            </Field>
          </div>
        </div>
      </Card>

      {/* Dòng sản phẩm */}
      <Card className="p-0 md:p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 md:px-6">
          <div>
            <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">Sản phẩm nhập</h2>
            <p className="text-theme-xs text-gray-500">{lines.length}/{MAX_LINES} dòng · mỗi sản phẩm chỉ một dòng</p>
          </div>
          {lines.length > 1 && (
            <button type="button" onClick={() => void clearLines()}
              className="rounded-lg px-2.5 py-1.5 text-theme-xs text-error-500 hover:bg-error-50 dark:hover:bg-error-500/10">
              Xóa tất cả
            </button>
          )}
        </div>

        <div className="px-5 py-4 md:px-6">
          <ProductPicker existingIds={existingIds} showStock={showStock}
            disabled={lines.length >= MAX_LINES} onPick={addProduct} />
          {submitted && formErrors.lines && (
            <p className="mt-2 text-theme-xs text-error-500">{formErrors.lines}</p>
          )}
        </div>

        {lines.length === 0 ? (
          <div className="border-t border-gray-100 py-12 text-center dark:border-gray-800">
            <div className="mb-2 text-4xl">🛒</div>
            <p className="text-theme-sm text-gray-500">Chưa có sản phẩm nào. Tìm và chọn sản phẩm ở ô phía trên.</p>
          </div>
        ) : (
          <div className="overflow-x-auto border-t border-gray-100 custom-scrollbar dark:border-gray-800">
            <table className="min-w-full text-theme-sm">
              <thead>
                <tr className="text-left text-theme-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  <th className="w-10 py-3 pl-5 pr-2 md:pl-6">#</th>
                  <th className="px-3 py-3">Sản phẩm</th>
                  <th className="w-32 px-3 py-3">Số lượng</th>
                  <th className="w-44 px-3 py-3">Đơn giá nhập</th>
                  <th className="min-w-44 px-3 py-3">Ghi chú</th>
                  <th className="w-36 px-3 py-3 text-right">Thành tiền</th>
                  <th className="w-12 py-3 pl-2 pr-5 md:pr-6" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {lines.map((l, idx) => {
                  const err = submitted ? lineErrors.get(l.key) ?? {} : {};
                  return (
                    <tr key={l.key} id={`po-line-${l.key}`}
                      className={clsx("align-top transition-colors", flashKey === l.key && "bg-brand-50/70 dark:bg-brand-500/10")}>
                      <td className="py-3 pl-5 pr-2 pt-5 text-theme-xs text-gray-400 md:pl-6">{idx + 1}</td>
                      <td className="px-3 py-3">
                        <div className="flex min-w-56 items-center gap-3">
                          <img src={l.imageUrl ? getImageUrl(l.imageUrl) : IMAGE_PLACEHOLDER}
                            onError={(e) => { (e.target as HTMLImageElement).src = IMAGE_PLACEHOLDER; }}
                            alt="" className="h-10 w-10 shrink-0 rounded-lg bg-gray-100 object-cover dark:bg-gray-800" />
                          <div className="min-w-0">
                            <p className="line-clamp-2 font-medium text-gray-800 dark:text-white">{l.productName}</p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-theme-xs text-gray-400">
                              <span>#{l.productId}</span>
                              <StockTag stock={l.currentStock} />
                              {l.lastPurchasePrice ? <span>Nhập gần nhất {formatVND(l.lastPurchasePrice)}</span> : null}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <input type="number" inputMode="numeric" min={1} max={MAX_QTY} step={1}
                          aria-label={`Số lượng ${l.productName}`}
                          value={l.quantity}
                          onChange={(e) => updateLine(l.key, { quantity: e.target.value })}
                          className={clsx(
                            "h-10 w-full rounded-lg border bg-white px-3 text-right text-theme-sm tabular-nums text-gray-800 focus:outline-none dark:bg-gray-900 dark:text-gray-200",
                            err.quantity
                              ? "border-error-400 focus:border-error-500 dark:border-error-500/60"
                              : "border-gray-200 focus:border-brand-400 dark:border-gray-800",
                          )} />
                        {err.quantity && <p className="mt-1 text-theme-xs text-error-500">{err.quantity}</p>}
                      </td>
                      <td className="px-3 py-3">
                        <MoneyInput value={l.unitCost} invalid={!!err.unitCost} ariaLabel={`Đơn giá ${l.productName}`}
                          onChange={(v) => updateLine(l.key, { unitCost: v })} />
                        {err.unitCost && <p className="mt-1 text-theme-xs text-error-500">{err.unitCost}</p>}
                      </td>
                      <td className="px-3 py-3">
                        <input value={l.notes} maxLength={500} placeholder="Tùy chọn"
                          aria-label={`Ghi chú ${l.productName}`}
                          onChange={(e) => updateLine(l.key, { notes: e.target.value })}
                          className={clsx(
                            "h-10 w-full rounded-lg border bg-white px-3 text-theme-sm text-gray-800 placeholder:text-gray-400 focus:outline-none dark:bg-gray-900 dark:text-gray-200",
                            err.notes ? "border-error-400" : "border-gray-200 focus:border-brand-400 dark:border-gray-800",
                          )} />
                        {err.notes && <p className="mt-1 text-theme-xs text-error-500">{err.notes}</p>}
                      </td>
                      <td className="px-3 py-3 pt-5 text-right font-semibold tabular-nums whitespace-nowrap text-gray-900 dark:text-white">
                        {formatVND(lineQty(l) * (l.unitCost ?? 0))}
                      </td>
                      <td className="py-3 pl-2 pr-5 pt-4 text-right md:pr-6">
                        <button type="button" onClick={() => removeLine(l.key)} title="Xóa dòng" aria-label={`Xóa ${l.productName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-error-50 hover:text-error-500 dark:hover:bg-error-500/10">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 6h18 M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6 M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-gray-200 bg-gray-50/60 dark:border-gray-800 dark:bg-white/[0.02]">
                  <td colSpan={2} className="py-3 pl-5 pr-3 text-theme-sm font-medium text-gray-600 md:pl-6 dark:text-gray-300">Tổng cộng</td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums text-gray-800 dark:text-white">{totals.units}</td>
                  <td colSpan={2} />
                  <td className="px-3 py-3 text-right text-base font-bold tabular-nums whitespace-nowrap text-gray-900 dark:text-white">
                    {formatVND(totals.amount)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      {/* Thanh lưu cố định */}
      <div className="sticky bottom-0 z-20 -mx-1 rounded-2xl border border-gray-200 bg-white/95 px-5 py-3 shadow-theme-lg backdrop-blur dark:border-gray-800 dark:bg-gray-900/95">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-theme-sm text-gray-500">
            {lines.length} sản phẩm · {totals.units} đơn vị · Tổng{" "}
            <span className="text-base font-bold text-gray-900 dark:text-white">{formatVND(totals.amount)}</span>
            {submitted && hasErrors && <span className="ml-2 text-theme-xs text-error-500">Còn lỗi cần sửa</span>}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate(backHref)} disabled={saving}>Hủy</Button>
            <Button size="sm" onClick={() => void handleSave()} disabled={saving}>
              {saving ? "Đang lưu..." : isEdit ? "Lưu thay đổi" : "Lập phiếu nhập"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
