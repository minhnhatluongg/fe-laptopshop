import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  supplierApi,
  parseServerDate,
  type SupplierDto,
  type UpsertSupplierRequest,
} from "@/api/purchasing.api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/components/ui/ConfirmModal";
import { PERMS } from "@/auth/permissions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, Input, Switch, Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/components/ui/Table";
import { getApiErrorMessage } from "@/utils/apiError";
import { formatDate, formatVND } from "@/utils/format";
import { clsx } from "clsx";

// ── Helpers ───────────────────────────────────────────────────────────────────
const Icon = ({ d, className }: { d: string; className?: string }) => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d={d} />
  </svg>
);

const ACTIVE_FILTERS: { label: string; value: "all" | "active" | "inactive" }[] = [
  { label: "Tất cả", value: "all" },
  { label: "Đang hợp tác", value: "active" },
  { label: "Ngừng hợp tác", value: "inactive" },
];

const EMAIL_RX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

interface FormState {
  id?: number;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  website: string;
  notes: string;
  isActive: boolean;
}

type FormErrors = Partial<Record<keyof FormState, string>>;

const emptyForm: FormState = {
  name: "", contactName: "", phone: "", email: "", address: "", website: "", notes: "", isActive: true,
};

/** Kiểm tra giống ValidateSupplierAsync ở backend để báo lỗi sớm. */
function validate(f: FormState): FormErrors {
  const e: FormErrors = {};
  const name = f.name.trim();
  if (!name) e.name = "Vui lòng nhập tên nhà cung cấp.";
  else if (name.length < 2 || name.length > 200) e.name = "Tên nhà cung cấp từ 2 đến 200 ký tự.";
  const email = f.email.trim();
  if (email && (email.length > 100 || !EMAIL_RX.test(email))) e.email = "Email không hợp lệ.";
  if (f.phone.trim().length > 20) e.phone = "Số điện thoại tối đa 20 ký tự.";
  if (f.contactName.trim().length > 100) e.contactName = "Người liên hệ tối đa 100 ký tự.";
  if (f.address.trim().length > 500) e.address = "Địa chỉ tối đa 500 ký tự.";
  if (f.website.trim().length > 255) e.website = "Website tối đa 255 ký tự.";
  if (f.notes.trim().length > 1000) e.notes = "Ghi chú tối đa 1000 ký tự.";
  return e;
}

const toRequest = (f: FormState): UpsertSupplierRequest => ({
  name: f.name.trim(),
  contactName: f.contactName.trim() || null,
  phone: f.phone.trim() || null,
  email: f.email.trim() || null,
  address: f.address.trim() || null,
  website: f.website.trim() || null,
  notes: f.notes.trim() || null,
  isActive: f.isActive,
});

const fromDto = (s: SupplierDto): FormState => ({
  id: s.id,
  name: s.name,
  contactName: s.contactName ?? "",
  phone: s.phone ?? "",
  email: s.email ?? "",
  address: s.address ?? "",
  website: s.website ?? "",
  notes: s.notes ?? "",
  isActive: s.isActive,
});

const websiteHref = (w: string) => (/^https?:\/\//i.test(w) ? w : `https://${w}`);

// ── Form modal ────────────────────────────────────────────────────────────────
function SupplierFormModal({ initial, onClose, onSaved }: {
  initial: FormState;
  onClose: () => void;
  onSaved: (s: SupplierDto) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<FormState>(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isEdit = !!initial.id;

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const handleSave = async () => {
    const errs = validate(form);
    setErrors(errs);
    setServerError(null);
    if (Object.values(errs).some(Boolean)) return;
    setSaving(true);
    try {
      const body = toRequest(form);
      const saved = form.id ? await supplierApi.update(form.id, body) : await supplierApi.create(body);
      toast.success(isEdit ? "Đã cập nhật nhà cung cấp" : "Đã thêm nhà cung cấp", saved.name);
      onSaved(saved);
    } catch (err) {
      const msg = getApiErrorMessage(err);
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 409) setErrors((e) => ({ ...e, name: msg }));
      else setServerError(msg);
      toast.error(isEdit ? "Cập nhật thất bại" : "Thêm nhà cung cấp thất bại", msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={saving ? () => undefined : onClose} size="lg"
      title={isEdit ? "Sửa nhà cung cấp" : "Thêm nhà cung cấp"}
      description={isEdit ? initial.name : "Thông tin dùng khi lập phiếu nhập hàng"}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Hủy</Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Đang lưu..." : isEdit ? "Lưu thay đổi" : "Thêm nhà cung cấp"}
          </Button>
        </>
      }>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void handleSave(); }}>
        {serverError && (
          <div className="rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-theme-sm text-error-600 whitespace-pre-line dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-400">
            {serverError}
          </div>
        )}

        <Field label="Tên nhà cung cấp" required error={errors.name}>
          <Input value={form.name} autoFocus maxLength={200}
            onChange={(e) => set("name", e.target.value)}
            placeholder="VD: Công ty TNHH Phân phối Máy tính ABC" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Người liên hệ" error={errors.contactName}>
            <Input value={form.contactName} maxLength={100}
              onChange={(e) => set("contactName", e.target.value)} placeholder="Nguyễn Văn A" />
          </Field>
          <Field label="Số điện thoại" error={errors.phone}>
            <Input value={form.phone} maxLength={20} inputMode="tel"
              onChange={(e) => set("phone", e.target.value)} placeholder="0901 234 567" />
          </Field>
          <Field label="Email" error={errors.email}>
            <Input type="email" value={form.email} maxLength={100}
              onChange={(e) => set("email", e.target.value)} placeholder="sales@abc.vn" />
          </Field>
          <Field label="Website" error={errors.website}>
            <Input value={form.website} maxLength={255}
              onChange={(e) => set("website", e.target.value)} placeholder="https://abc.vn" />
          </Field>
        </div>

        <Field label="Địa chỉ" error={errors.address}>
          <Input value={form.address} maxLength={500}
            onChange={(e) => set("address", e.target.value)}
            placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành" />
        </Field>

        <Field label="Ghi chú" error={errors.notes}
          hint={`${form.notes.length}/1000 · Điều khoản thanh toán, thời gian giao hàng...`}>
          <Textarea value={form.notes} rows={3} maxLength={1000}
            onChange={(e) => set("notes", e.target.value)} />
        </Field>

        <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 dark:border-gray-800 dark:bg-white/[0.03]">
          <Switch checked={form.isActive} onChange={(v) => set("isActive", v)}
            label="Đang hợp tác"
            hint="Tắt để ngừng hợp tác: không thể chọn nhà cung cấp này khi lập phiếu nhập mới." />
        </div>
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function SuppliersPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMS.SuppliersManage);
  const canViewOrders = hasPermission([PERMS.PurchasingView, PERMS.PurchasingManage, PERMS.PurchasingReceive]);

  const [items, setItems] = useState<SupplierDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"all" | "active" | "inactive">("all");
  const [editing, setEditing] = useState<FormState | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  // Debounce ô tìm kiếm
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await supplierApi.getAll({
        search: search || undefined,
        active: activeFilter === "all" ? undefined : activeFilter === "active",
      });
      setItems(data);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Không tải được danh sách nhà cung cấp.");
      setLoadError(msg);
      toast.error("Không tải được nhà cung cấp", msg);
    } finally {
      setLoading(false);
    }
  }, [search, activeFilter, toast]);

  useEffect(() => { void load(); }, [load]);

  const stats = useMemo(() => ({
    total: items.length,
    active: items.filter((s) => s.isActive).length,
    purchased: items.reduce((sum, s) => sum + (s.totalPurchased ?? 0), 0),
  }), [items]);

  const toggleActive = async (s: SupplierDto) => {
    const stopping = s.isActive;
    const ok = await confirm({
      title: stopping ? "Ngừng hợp tác?" : "Hợp tác lại?",
      message: stopping
        ? `"${s.name}" sẽ không còn xuất hiện khi lập phiếu nhập mới. Các phiếu nhập cũ không bị ảnh hưởng.`
        : `"${s.name}" sẽ có thể được chọn khi lập phiếu nhập.`,
      confirmLabel: stopping ? "Ngừng hợp tác" : "Hợp tác lại",
      variant: stopping ? "warning" : "success",
    });
    if (!ok) return;
    setTogglingId(s.id);
    try {
      const saved = await supplierApi.update(s.id, { ...toRequest(fromDto(s)), isActive: !s.isActive });
      toast.success(stopping ? "Đã ngừng hợp tác" : "Đã hợp tác lại", saved.name);
      await load();
    } catch (err) {
      toast.error("Cập nhật thất bại", getApiErrorMessage(err));
    } finally {
      setTogglingId(null);
    }
  };

  const onSaved = () => {
    setEditing(null);
    void load();
  };

  const hasFilter = !!search || activeFilter !== "all";

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-title-sm font-bold text-gray-900 dark:text-white">Nhà cung cấp</h1>
          <p className="text-theme-sm text-gray-500 dark:text-gray-400">
            {stats.total} nhà cung cấp · {stats.active} đang hợp tác
            {stats.purchased > 0 && <> · Đã nhập {formatVND(stats.purchased)}</>}
          </p>
        </div>
        {canManage && (
          <Button size="sm" onClick={() => setEditing({ ...emptyForm })}
            startIcon={<Icon d="M12 5v14M5 12h14" />}>
            Thêm nhà cung cấp
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Icon d="M21 21l-4.35-4.35M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm theo tên, người liên hệ, SĐT, email..."
            className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-8 text-theme-sm dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 focus:border-brand-400 focus:outline-none" />
          {searchInput && (
            <button type="button" onClick={() => setSearchInput("")} aria-label="Xóa tìm kiếm"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-1.5 text-gray-400 hover:text-gray-600">
              ×
            </button>
          )}
        </div>
        <div className="flex gap-1 rounded-xl border border-gray-200 bg-white p-1.5 dark:border-gray-800 dark:bg-white/[0.03]">
          {ACTIVE_FILTERS.map((f) => (
            <button key={f.value} type="button" onClick={() => setActiveFilter(f.value)}
              className={clsx(
                "rounded-lg px-3 py-1.5 text-theme-xs font-medium whitespace-nowrap transition-colors",
                activeFilter === f.value
                  ? "bg-brand-500 text-white"
                  : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5",
              )}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
            ))}
          </div>
        ) : loadError ? (
          <div className="py-16 text-center">
            <div className="mb-2 text-4xl">⚠️</div>
            <p className="text-theme-sm text-gray-500 whitespace-pre-line">{loadError}</p>
            <Button size="sm" variant="outline" className="mt-4" onClick={() => void load()}>Thử lại</Button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center">
            <div className="mb-2 text-4xl">🏭</div>
            <p className="font-medium text-gray-700 dark:text-gray-300">
              {hasFilter ? "Không có nhà cung cấp phù hợp" : "Chưa có nhà cung cấp nào"}
            </p>
            <p className="mt-1 text-theme-sm text-gray-500">
              {hasFilter
                ? "Thử đổi từ khóa hoặc bộ lọc trạng thái."
                : "Thêm nhà cung cấp để bắt đầu lập phiếu nhập hàng."}
            </p>
            {!hasFilter && canManage && (
              <Button size="sm" className="mt-4" onClick={() => setEditing({ ...emptyForm })}>
                + Thêm nhà cung cấp
              </Button>
            )}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nhà cung cấp</TableHead>
                <TableHead>Liên hệ</TableHead>
                <TableHead>Địa chỉ</TableHead>
                <TableHead className="text-right">Số phiếu</TableHead>
                <TableHead className="text-right">Đã nhập</TableHead>
                <TableHead>Phiếu gần nhất</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((s) => (
                <TableRow key={s.id}
                  className={clsx("hover:bg-gray-50/50 dark:hover:bg-white/[0.02]", !s.isActive && "opacity-60")}>
                  <TableCell className="min-w-48">
                    <p className="font-semibold text-gray-900 dark:text-white">{s.name}</p>
                    {s.website && (
                      <a href={websiteHref(s.website)} target="_blank" rel="noopener noreferrer"
                        className="mt-0.5 block max-w-56 truncate text-theme-xs text-brand-500 hover:underline">
                        {s.website}
                      </a>
                    )}
                    {s.notes && (
                      <p className="mt-0.5 max-w-56 truncate text-theme-xs text-gray-400" title={s.notes}>{s.notes}</p>
                    )}
                  </TableCell>
                  <TableCell className="min-w-44">
                    <p className="text-gray-800 dark:text-gray-200">
                      {s.contactName || <span className="text-gray-300 dark:text-gray-600">—</span>}
                    </p>
                    {s.phone && (
                      <a href={`tel:${s.phone}`} className="block text-theme-xs text-gray-500 hover:text-brand-500">
                        📞 {s.phone}
                      </a>
                    )}
                    {s.email && (
                      <a href={`mailto:${s.email}`} className="block max-w-52 truncate text-theme-xs text-gray-500 hover:text-brand-500">
                        ✉️ {s.email}
                      </a>
                    )}
                  </TableCell>
                  <TableCell className="max-w-60">
                    {s.address
                      ? <p className="line-clamp-2 text-theme-xs text-gray-500" title={s.address}>{s.address}</p>
                      : <span className="text-gray-300 dark:text-gray-600">—</span>}
                  </TableCell>
                  <TableCell className="text-right font-medium">{s.orderCount}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <span className="font-semibold text-gray-900 dark:text-white">{formatVND(s.totalPurchased)}</span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="text-theme-xs text-gray-500">{s.lastOrderDate ? formatDate(parseServerDate(s.lastOrderDate)) : "—"}</span>
                  </TableCell>
                  <TableCell>
                    {s.isActive
                      ? <Badge color="success">Đang hợp tác</Badge>
                      : <Badge color="light">Ngừng hợp tác</Badge>}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                      {canViewOrders && (
                        <Link to={`/admin/purchase-orders?supplierId=${s.id}`}
                          className="rounded-lg px-2.5 py-1.5 text-theme-xs text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5">
                          Xem phiếu nhập
                        </Link>
                      )}
                      {canManage && (
                        <>
                          <button type="button" onClick={() => setEditing(fromDto(s))}
                            className="rounded-lg px-2.5 py-1.5 text-theme-xs text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-500/10">
                            Sửa
                          </button>
                          <button type="button" onClick={() => void toggleActive(s)} disabled={togglingId === s.id}
                            className={clsx(
                              "rounded-lg px-2.5 py-1.5 text-theme-xs disabled:opacity-50",
                              s.isActive
                                ? "text-warning-600 hover:bg-warning-50 dark:text-warning-400 dark:hover:bg-warning-500/10"
                                : "text-success-600 hover:bg-success-50 dark:text-success-500 dark:hover:bg-success-500/10",
                            )}>
                            {togglingId === s.id ? "Đang lưu..." : s.isActive ? "Ngừng hợp tác" : "Hợp tác lại"}
                          </button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {editing && (
        <SupplierFormModal initial={editing} onClose={() => setEditing(null)} onSaved={onSaved} />
      )}
    </div>
  );
}
