import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  warehouseApi,
  utcDate,
  stocktakeStatusMeta,
  MAX_STOCKTAKE_ITEMS,
  STOCKTAKE_STATUSES,
  type StocktakeListItem,
  type StocktakeStatus,
} from "@/api/warehouse.api";
import { categoryApi } from "@/api/category.api";
import { brandApi } from "@/api/brand.api";
import type { Brand, Category } from "@/api/types";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { PERMS } from "@/auth/permissions";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, Input, Select, Textarea } from "@/components/ui/Input";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/components/ui/Table";
import { getApiErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatVND } from "@/utils/format";
import { cn } from "@/utils/cn";

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmtDT = (iso?: string | null) => formatDateTime(utcDate(iso)) || "—";
const fmtNum = (n: number | null | undefined) => (n ?? 0).toLocaleString("vi-VN");
const signed = (n: number) => (n > 0 ? `+${fmtNum(n)}` : n < 0 ? `−${fmtNum(Math.abs(n))}` : "0");
const signedVND = (n: number) => (n > 0 ? `+${formatVND(n)}` : n < 0 ? `−${formatVND(Math.abs(n))}` : formatVND(0));

const STATUS_TABS: { value: StocktakeStatus | "all"; label: string }[] = [
  { value: "all", label: "Tất cả" },
  ...STOCKTAKE_STATUSES.map((s) => ({ value: s.value, label: s.label })),
];

function StatusBadge({ status }: { status: string }) {
  const m = stocktakeStatusMeta(status);
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-theme-xs font-medium", m.cls)}>
      {m.label}
    </span>
  );
}

function ProgressCell({ counted, total }: { counted: number; total: number }) {
  const pct = total > 0 ? Math.round((counted / total) * 100) : 0;
  return (
    <div className="min-w-[7.5rem]">
      <div className="flex items-baseline justify-between gap-2 text-theme-xs">
        <span className="font-semibold text-gray-800 dark:text-white">{fmtNum(counted)}/{fmtNum(total)}</span>
        <span className="text-gray-400">{pct}%</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
        <div className={cn("h-full rounded-full", pct >= 100 ? "bg-success-500" : "bg-brand-500")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// ── Modal: tạo phiếu kiểm kho ─────────────────────────────────────────────────
function CreateStocktakeModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [categoryId, setCategoryId] = useState<number | "">("");
  const [brandId, setBrandId] = useState<number | "">("");
  const [location, setLocation] = useState("");
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);

  useEffect(() => {
    categoryApi.getAll({ pageSize: 100 }).then((r) => setCategories(r.items ?? [])).catch(() => setCategories([]));
    brandApi.getActive().then((r) => setBrands(r ?? [])).catch(() => setBrands([]));
  }, []);

  const t = title.trim();
  const titleErr = t.length > 0 && (t.length < 3 || t.length > 200) ? "Tên phiếu từ 3 đến 200 ký tự." : null;
  const canSave = t.length >= 3 && t.length <= 200 && !saving;
  const noScope = categoryId === "" && brandId === "" && !location.trim() && !onlyLowStock;

  const handleCreate = async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      const created = await warehouseApi.createStocktake({
        title: t,
        notes: notes.trim() || null,
        categoryId: categoryId === "" ? null : categoryId,
        brandId: brandId === "" ? null : brandId,
        location: location.trim() || null,
        onlyLowStock,
      });
      toast.success("Đã tạo phiếu kiểm kho", `${created.code} · ${fmtNum(created.itemCount)} sản phẩm`);
      navigate(`/admin/stocktakes/${created.id}`);
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setError(msg);
      toast.error("Tạo phiếu thất bại", msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Tạo phiếu kiểm kho" size="lg"
      description="Hệ thống chốt số tồn hiện tại của từng sản phẩm làm “số hệ thống” để đối chiếu với số đếm thực tế."
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>Hủy</Button>
          <Button size="sm" onClick={handleCreate} disabled={!canSave}>{saving ? "Đang tạo..." : "Tạo phiếu"}</Button>
        </>
      }>
      <div className="space-y-4">
        <Field label="Tên phiếu" required error={titleErr}>
          <Input value={title} autoFocus maxLength={200} onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: Kiểm kho cuối tháng 12 — khu A" />
        </Field>

        <div>
          <p className="mb-2 text-theme-sm font-medium text-gray-700 dark:text-gray-300">Phạm vi kiểm</p>
          <div className="grid gap-3 rounded-xl border border-gray-200 p-4 dark:border-gray-700 sm:grid-cols-2">
            <Field label="Danh mục">
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : "")}>
                <option value="">Tất cả danh mục</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Thương hiệu">
              <Select value={brandId} onChange={(e) => setBrandId(e.target.value ? Number(e.target.value) : "")}>
                <option value="">Tất cả thương hiệu</option>
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
            <Field label="Vị trí kho (tiền tố)" hint="VD: “KHO-A” lấy mọi vị trí bắt đầu bằng KHO-A.">
              <Input value={location} maxLength={100} onChange={(e) => setLocation(e.target.value)} placeholder="Tất cả vị trí" />
            </Field>
            <label className="flex cursor-pointer items-start gap-2.5 self-center rounded-lg p-2 hover:bg-gray-50 dark:hover:bg-white/5">
              <input type="checkbox" checked={onlyLowStock} onChange={(e) => setOnlyLowStock(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-brand-500" />
              <span>
                <span className="block text-theme-sm font-medium text-gray-700 dark:text-gray-300">Chỉ hàng sắp hết / hết</span>
                <span className="block text-theme-xs text-gray-500">Tồn ≤ mức tồn tối thiểu</span>
              </span>
            </label>
          </div>
          {noScope && (
            <p className="mt-1.5 text-theme-xs text-warning-600 dark:text-warning-400">
              Không chọn phạm vi = kiểm toàn bộ kho (các sản phẩm đang bán).
            </p>
          )}
        </div>

        <Field label="Ghi chú">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Người phụ trách, thời gian dự kiến..." />
        </Field>

        <div className="rounded-xl bg-blue-light-50 p-3 text-theme-xs leading-relaxed text-blue-light-700 dark:bg-blue-light-500/10 dark:text-blue-light-300">
          <p>• Mỗi phiếu tối đa <b>{MAX_STOCKTAKE_ITEMS} sản phẩm</b>. Nếu phạm vi lớn hơn, hãy lọc theo danh mục, thương hiệu hoặc vị trí kho.</p>
          <p>• Sản phẩm đang nằm trong một phiếu kiểm khác chưa hoàn tất (đang kiểm / chờ duyệt) sẽ được <b>bỏ qua</b> để tránh cân bằng kho hai lần.</p>
        </div>

        {error && (
          <div className="rounded-xl bg-error-50 p-3 text-theme-sm text-error-600 dark:bg-error-500/10 dark:text-error-400">{error}</div>
        )}
      </div>
    </Modal>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function StocktakesPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission(PERMS.InventoryStocktake);

  const PAGE_SIZE = 20;
  const [items, setItems] = useState<StocktakeListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<StocktakeStatus | "all">("all");
  const [createOpen, setCreateOpen] = useState(false);
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const res = await warehouseApi.getStocktakes({
        status: status === "all" ? undefined : status,
        page,
        pageSize: PAGE_SIZE,
      });
      if (id !== reqId.current) return;
      setItems(res.items ?? []);
      setTotal(res.totalCount ?? 0);
      setTotalPages(res.totalPages ?? 0);
    } catch (err) {
      if (id === reqId.current) toast.error("Không tải được danh sách phiếu kiểm kho", getApiErrorMessage(err));
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [status, page, toast]);

  useEffect(() => { void load(); }, [load]);

  const pickStatus = (s: StocktakeStatus | "all") => { setStatus(s); setPage(1); };
  const open = (id: number) => navigate(`/admin/stocktakes/${id}`);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-title-sm font-bold text-gray-900 dark:text-white">Phiếu kiểm kho</h1>
          <p className="text-theme-sm text-gray-500">
            {fmtNum(total)} phiếu · Kiểm đếm thực tế, gửi duyệt rồi cân bằng tồn kho
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/admin/inventory"
            className="inline-flex h-9 items-center rounded-lg px-3 text-theme-sm text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5">
            ← Tồn kho
          </Link>
          {canCreate && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>+ Tạo phiếu kiểm kho</Button>
          )}
        </div>
      </div>

      {/* Status tabs */}
      <div className="flex gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white p-1.5 dark:border-gray-800 dark:bg-white/[0.03] custom-scrollbar">
        {STATUS_TABS.map((tab) => (
          <button key={tab.value} type="button" onClick={() => pickStatus(tab.value)}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-theme-xs font-medium transition-colors",
              status === tab.value ? "bg-brand-500 text-white" : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5",
            )}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        {loading && items.length === 0 ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mb-2 text-4xl">📋</div>
            <p className="text-theme-sm text-gray-500">
              {status === "all" ? "Chưa có phiếu kiểm kho nào." : `Không có phiếu nào ở trạng thái “${stocktakeStatusMeta(status).label}”.`}
            </p>
            {canCreate && status === "all" && (
              <Button size="sm" className="mt-4" onClick={() => setCreateOpen(true)}>+ Tạo phiếu kiểm kho</Button>
            )}
          </div>
        ) : (
          <div className={cn("transition-opacity", loading && "pointer-events-none opacity-60")}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4">Mã phiếu</TableHead>
                  <TableHead className="px-4">Tên phiếu</TableHead>
                  <TableHead className="px-4">Phạm vi</TableHead>
                  <TableHead className="px-4">Tiến độ</TableHead>
                  <TableHead className="px-4 text-right">Chênh lệch</TableHead>
                  <TableHead className="px-4">Người tạo</TableHead>
                  <TableHead className="px-4">Duyệt / xử lý</TableHead>
                  <TableHead className="px-4">Trạng thái</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((s) => (
                  <TableRow key={s.id} onClick={() => open(s.id)}
                    className="cursor-pointer hover:bg-gray-50/70 dark:hover:bg-white/[0.03]">
                    <TableCell className="px-4 py-3">
                      <Link to={`/admin/stocktakes/${s.id}`} onClick={(e) => e.stopPropagation()}
                        className="whitespace-nowrap font-mono text-theme-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
                        {s.code}
                      </Link>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <p className="line-clamp-2 min-w-[10rem] font-medium text-gray-800 dark:text-white">{s.title}</p>
                    </TableCell>
                    <TableCell className="px-4 py-3 text-theme-xs text-gray-500">
                      <p className="line-clamp-2 max-w-[16rem]" title={s.scope ?? undefined}>{s.scope || "—"}</p>
                    </TableCell>
                    <TableCell className="px-4 py-3"><ProgressCell counted={s.countedCount} total={s.itemCount} /></TableCell>
                    <TableCell className="px-4 py-3 whitespace-nowrap text-right">
                      {s.countedCount === 0 ? (
                        <span className="text-theme-xs text-gray-400">Chưa đếm</span>
                      ) : s.discrepancyCount === 0 ? (
                        <span className="text-theme-xs font-medium text-success-600 dark:text-success-500">Khớp 100%</span>
                      ) : (
                        <>
                          <p className="text-theme-xs text-gray-500">{fmtNum(s.discrepancyCount)} dòng lệch</p>
                          <p className={cn("font-semibold",
                            s.discrepancyUnits > 0 ? "text-success-600 dark:text-success-500" : s.discrepancyUnits < 0 ? "text-error-500" : "text-gray-600")}>
                            {signed(s.discrepancyUnits)} đv
                          </p>
                          <p className={cn("text-theme-xs",
                            s.discrepancyValue > 0 ? "text-success-600 dark:text-success-500" : s.discrepancyValue < 0 ? "text-error-500" : "text-gray-500")}>
                            {signedVND(s.discrepancyValue)}
                          </p>
                        </>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3 whitespace-nowrap text-theme-xs">
                      <p className="text-gray-700 dark:text-gray-300">{s.createdByName || "—"}</p>
                      <p className="text-gray-400">{fmtDT(s.createdAt)}</p>
                    </TableCell>
                    <TableCell className="px-4 py-3 whitespace-nowrap text-theme-xs">
                      {s.reviewedAt && s.status !== "Submitted" ? (
                        <>
                          <p className="text-gray-700 dark:text-gray-300">
                            <span className="text-gray-400">
                              {s.status === "Approved" ? "Duyệt bởi " : s.status === "Cancelled" ? "Hủy bởi " : "Trả lại bởi "}
                            </span>
                            {s.reviewedByName || "—"}
                          </p>
                          <p className="text-gray-400">{fmtDT(s.reviewedAt)}</p>
                        </>
                      ) : s.submittedAt ? (
                        <>
                          <p className="text-gray-500">Gửi bởi {s.submittedByName || "—"}</p>
                          <p className="text-gray-400">{fmtDT(s.submittedAt)}</p>
                        </>
                      ) : (
                        <span className="text-gray-300 dark:text-gray-600">—</span>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-3"><StatusBadge status={s.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-theme-sm text-gray-500">
          <span>{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} / {fmtNum(total)} phiếu</span>
          <div className="flex gap-1">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}
              className="h-8 rounded-lg border border-gray-200 px-3 text-theme-xs hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:hover:bg-white/5">
              ← Trước
            </button>
            {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
              const p = totalPages <= 7 ? i + 1
                : page <= 4 ? i + 1
                : page >= totalPages - 3 ? totalPages - 6 + i
                : page - 3 + i;
              return (
                <button key={p} type="button" onClick={() => setPage(p)}
                  className={cn(
                    "h-8 min-w-[2rem] rounded-lg border px-2 text-theme-xs",
                    p === page ? "border-brand-500 bg-brand-500 text-white" : "border-gray-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-white/5",
                  )}>
                  {p}
                </button>
              );
            })}
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}
              className="h-8 rounded-lg border border-gray-200 px-3 text-theme-xs hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:hover:bg-white/5">
              Sau →
            </button>
          </div>
        </div>
      )}

      {createOpen && <CreateStocktakeModal onClose={() => setCreateOpen(false)} />}
    </div>
  );
}
