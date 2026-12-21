import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { FolderTree, Pencil, Plus, RefreshCw, Search, Trash2, X } from "lucide-react";
import { categoryApi } from "@/api/category.api";
import type { Category } from "@/api/types";
import { PERMS } from "@/auth/permissions";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmModal";
import { Field, Input, Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/Table";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { getApiErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";

/* ──────────────────────────────────────────────────────────────────────────
 * Admin / Danh mục sản phẩm — /api/v1/categories
 * Backend (CategoryDto) chỉ trả id, name, slug, description; tạo nhận name + description,
 * sửa nhận name + description + slug. Không có cha/con hay bật/tắt qua API nên hiển thị dạng danh sách.
 * GET công khai; thêm/sửa/xoá cần quyền categories.manage.
 * ────────────────────────────────────────────────────────────────────────── */

const PAGE_SIZE = 15;
const FETCH_SIZE = 50;     // backend giới hạn pageSize tối đa 50
const MAX_FETCH_PAGES = 20;
const NAME_MAX = 100;
const DESC_MAX = 255;
const SLUG_MAX = 200;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Bỏ dấu tiếng Việt → slug a-z0-9 nối bằng "-". */
function slugify(input: string) {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX);
}

/** So khớp không phân biệt dấu/hoa thường. */
const fold = (s?: string | null) =>
  (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

interface FormState {
  id?: number;
  name: string;
  description: string;
  slug: string;
}

const emptyForm: FormState = { name: "", description: "", slug: "" };

function Pagination({ page, totalPages, total, onChange }: {
  page: number; totalPages: number; total: number; onChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  const count = Math.min(totalPages, 7);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-theme-sm text-gray-500 dark:text-gray-400">
      <span>{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} / {total} danh mục</span>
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
export default function CategoriesPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMS.CategoriesManage);

  const [items, setItems] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  /** Danh mục thường ít → tải hết các trang rồi tìm kiếm/phân trang phía client. */
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const first = await categoryApi.list({ pageNumber: 1, pageSize: FETCH_SIZE });
      const all = [...(first.items ?? [])];
      const pages = Math.min(first.totalPages ?? 1, MAX_FETCH_PAGES);
      for (let p = 2; p <= pages; p++) {
        const res = await categoryApi.list({ pageNumber: p, pageSize: FETCH_SIZE });
        all.push(...(res.items ?? []));
      }
      // Loại trùng (phòng khi backend bỏ qua tham số trang)
      const unique = Array.from(new Map(all.map((c) => [c.id, c])).values());
      unique.sort((a, b) => a.name.localeCompare(b.name, "vi"));
      setItems(unique);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Không tải được danh mục.");
      setError(msg);
      toast.error("Không tải được danh mục", msg);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const q = fold(search.trim());
    if (!q) return items;
    return items.filter((c) =>
      fold(c.name).includes(q) || fold(c.slug).includes(q) || fold(c.description).includes(q));
  }, [items, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
  };
  const clearSearch = () => { setSearch(""); setSearchInput(""); setPage(1); };

  // ── Form ──
  const openCreate = () => { setForm({ ...emptyForm }); setTouched(false); setFormOpen(true); };
  const openEdit = (c: Category) => {
    setForm({ id: c.id, name: c.name, description: c.description ?? "", slug: c.slug ?? "" });
    setTouched(false);
    setFormOpen(true);
  };
  const closeForm = () => { if (!saving) setFormOpen(false); };

  const isEdit = form.id != null;
  const nameTrim = form.name.trim();
  const slugTrim = form.slug.trim();
  const nameError = !nameTrim ? "Vui lòng nhập tên danh mục."
    : nameTrim.length > NAME_MAX ? `Tên tối đa ${NAME_MAX} ký tự.` : null;
  const duplicateName = items.some((c) => c.id !== form.id && fold(c.name.trim()) === fold(nameTrim));
  const descError = form.description.length > DESC_MAX ? `Mô tả tối đa ${DESC_MAX} ký tự.` : null;
  const slugError = !isEdit ? null
    : !slugTrim ? "Vui lòng nhập slug."
    : !SLUG_RE.test(slugTrim) ? "Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang."
    : items.some((c) => c.id !== form.id && c.slug === slugTrim) ? "Slug đã được danh mục khác sử dụng."
    : null;
  const formInvalid = !!(nameError || descError || slugError);

  const handleSave = async (e?: FormEvent) => {
    e?.preventDefault();
    setTouched(true);
    if (formInvalid || !canManage) return;
    setSaving(true);
    try {
      const description = form.description.trim() || null;
      if (isEdit && form.id != null) {
        await categoryApi.update({ id: form.id, name: nameTrim, description, slug: slugTrim });
        toast.success("Đã cập nhật danh mục", nameTrim);
      } else {
        await categoryApi.create({ name: nameTrim, description });
        toast.success("Đã thêm danh mục", nameTrim);
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      toast.error(isEdit ? "Không cập nhật được danh mục" : "Không thêm được danh mục", getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: Category) => {
    const ok = await confirm({
      title: `Xoá danh mục “${c.name}”?`,
      message: "Danh mục sẽ bị gỡ khỏi cửa hàng. Nếu danh mục đang được sử dụng, máy chủ có thể từ chối thao tác này.",
      confirmLabel: "Xoá",
      variant: "danger",
    });
    if (!ok) return;
    setDeletingId(c.id);
    try {
      const deleted = await categoryApi.delete(c.id);
      if (deleted === false) {
        toast.warning("Không tìm thấy danh mục", "Danh mục có thể đã bị xoá trước đó.");
      } else {
        toast.success("Đã xoá danh mục", c.name);
      }
      await load();
    } catch (err) {
      toast.error("Không xoá được danh mục", getApiErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-title-sm font-bold text-gray-900 dark:text-white">
            <FolderTree className="h-6 w-6 text-brand-500" />
            Danh mục sản phẩm
          </h1>
          <p className="mt-0.5 text-theme-sm text-gray-500 dark:text-gray-400">
            {loading ? "Đang tải…" : `${items.length} danh mục`}
            {!canManage && " · Chế độ chỉ xem"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}
            startIcon={<RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />}>
            Tải lại
          </Button>
          {canManage && (
            <Button size="sm" onClick={openCreate} startIcon={<Plus className="h-4 w-4" />}>
              Thêm danh mục
            </Button>
          )}
        </div>
      </div>

      {!canManage && (
        <div className="rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-theme-sm text-warning-700 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-400">
          Bạn chỉ có quyền xem. Cần quyền “Quản lý danh mục” để thêm, sửa hoặc xoá.
        </div>
      )}

      {/* Search */}
      <form onSubmit={onSearch} className="flex gap-2">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm theo tên, slug, mô tả…" className="h-10 pl-9" />
        </div>
        <Button type="submit" size="sm" className="h-10">Tìm</Button>
        {search && (
          <Button type="button" variant="outline" size="sm" className="h-10" onClick={clearSearch}
            aria-label="Xoá tìm kiếm">
            <X className="h-4 w-4" />
          </Button>
        )}
      </form>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        {loading && items.length === 0 ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
            ))}
          </div>
        ) : error && items.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-theme-sm text-error-500">{error}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={() => void load()}>Thử lại</Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <FolderTree className="mx-auto mb-2 h-10 w-10 text-gray-300 dark:text-gray-600" />
            <p className="font-medium text-gray-700 dark:text-gray-300">
              {search ? `Không có danh mục nào khớp “${search}”.` : "Chưa có danh mục nào."}
            </p>
            {!search && canManage && (
              <Button size="sm" className="mt-4" onClick={openCreate} startIcon={<Plus className="h-4 w-4" />}>
                Thêm danh mục đầu tiên
              </Button>
            )}
          </div>
        ) : (
          <div className={cn("text-theme-sm transition-opacity", loading && "opacity-60")}>
            <Table>
              <TableHeader className="text-theme-xs">
                <TableRow>
                  <TableHead className="w-16">ID</TableHead>
                  <TableHead>Tên danh mục</TableHead>
                  <TableHead>Slug</TableHead>
                  <TableHead>Mô tả</TableHead>
                  {canManage && <TableHead className="text-right">Thao tác</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageItems.map((c) => (
                  <TableRow key={c.id} className="transition-colors hover:bg-gray-50/70 dark:hover:bg-white/[0.02]">
                    <TableCell><span className="text-theme-xs text-gray-400">#{c.id}</span></TableCell>
                    <TableCell className="font-medium text-gray-800 dark:text-white/90">{c.name}</TableCell>
                    <TableCell>
                      <code className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[12px] text-gray-600 dark:bg-white/5 dark:text-gray-400">
                        {c.slug || "—"}
                      </code>
                    </TableCell>
                    <TableCell className="max-w-md">
                      {c.description
                        ? <p className="line-clamp-2 text-theme-xs text-gray-500 dark:text-gray-400">{c.description}</p>
                        : <span className="text-gray-300 dark:text-gray-600">—</span>}
                    </TableCell>
                    {canManage && (
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => openEdit(c)}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-theme-xs font-medium text-brand-600 transition hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-500/10">
                            <Pencil className="h-3.5 w-3.5" /> Sửa
                          </button>
                          <button type="button" onClick={() => void handleDelete(c)} disabled={deletingId === c.id}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-theme-xs font-medium text-error-600 transition hover:bg-error-50 disabled:opacity-50 dark:text-error-400 dark:hover:bg-error-500/10">
                            <Trash2 className="h-3.5 w-3.5" /> {deletingId === c.id ? "Đang xoá…" : "Xoá"}
                          </button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Pagination page={safePage} totalPages={totalPages} total={filtered.length} onChange={setPage} />

      {/* Create / Edit */}
      {canManage && (
        <Modal
          open={formOpen}
          onClose={closeForm}
          title={isEdit ? "Sửa danh mục" : "Thêm danh mục"}
          description={isEdit ? `Danh mục #${form.id}` : "Tên và mô tả hiển thị cho khách trên cửa hàng."}
          footer={
            <>
              <Button variant="outline" onClick={closeForm} disabled={saving}>Huỷ</Button>
              <Button onClick={() => void handleSave()} disabled={saving || (touched && formInvalid)}>
                {saving ? "Đang lưu…" : isEdit ? "Lưu thay đổi" : "Thêm danh mục"}
              </Button>
            </>
          }
        >
          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <Field label="Tên danh mục" required
              error={touched ? nameError : null}
              hint={duplicateName ? "Đã có danh mục cùng tên — máy chủ có thể từ chối." : `${nameTrim.length}/${NAME_MAX}`}>
              <Input value={form.name} autoFocus maxLength={NAME_MAX}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Laptop Gaming" />
            </Field>

            {isEdit && (
              <Field label="Slug (đường dẫn)" required
                error={touched ? slugError : null}
                hint="Chữ thường không dấu, số, dấu gạch ngang. Đổi slug sẽ làm đổi đường dẫn danh mục.">
                <div className="flex gap-2">
                  <Input value={form.slug} maxLength={SLUG_MAX} className="font-mono"
                    onChange={(e) => setForm({ ...form, slug: e.target.value })}
                    placeholder="laptop-gaming" />
                  <Button type="button" variant="outline" size="md" className="shrink-0"
                    onClick={() => setForm({ ...form, slug: slugify(form.name) })}
                    disabled={!nameTrim}>
                    Tạo từ tên
                  </Button>
                </div>
              </Field>
            )}

            <Field label="Mô tả"
              error={touched ? descError : null}
              hint={`${form.description.length}/${DESC_MAX}`}>
              <Textarea value={form.description} rows={3} maxLength={DESC_MAX}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Mô tả ngắn hiển thị cho khách" />
            </Field>

            {/* Enter trong ô input sẽ gửi form */}
            <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
          </form>
        </Modal>
      )}
    </div>
  );
}
