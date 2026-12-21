import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CalendarClock, ChevronLeft, ChevronRight, Ellipsis, ExternalLink, Eye, EyeOff, FileText, ImageOff,
  LoaderCircle, Pencil, Plus, RotateCcw, Search, Send, Star, Trash2, X,
} from "lucide-react";
import {
  getPostActions, isLive, isScheduled, localInputToUtcIso, POST_CATEGORY_SUGGESTIONS, POST_STATUS_META, postApi,
  postErrorMessage, toLocalInputValue, type PostListItem, type PostRights, type PostStatus,
} from "@/api/post.api";
import type { PagedResult } from "@/api/types";
import { PERMS } from "@/auth/permissions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useConfirm, type ConfirmOptions } from "@/components/ui/ConfirmModal";
import { Input, Select, Switch } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { cn } from "@/utils/cn";
import { formatDate, formatDateTime } from "@/utils/format";
import { getImageUrl } from "@/utils/image";

type Tab = "all" | PostStatus;

const TABS: { key: Tab; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "DRAFT", label: POST_STATUS_META.DRAFT.label },
  { key: "PENDING", label: POST_STATUS_META.PENDING.label },
  { key: "PUBLISHED", label: POST_STATUS_META.PUBLISHED.label },
  { key: "HIDDEN", label: POST_STATUS_META.HIDDEN.label },
];

const PAGE_SIZE = 15;

// ── Small pieces ──────────────────────────────────────────────────────────────
function StatusBadge({ post }: { post: Pick<PostListItem, "status" | "publishedAt"> }) {
  if (isScheduled(post)) return <Badge color="info" startIcon={<CalendarClock size={12} />}>Hẹn giờ</Badge>;
  const meta = POST_STATUS_META[post.status] ?? { label: post.status, color: "light" as const };
  return <Badge color={meta.color}>{meta.label}</Badge>;
}

function Avatar({ name, url }: { name?: string | null; url?: string | null }) {
  const [broken, setBroken] = useState(false);
  const initial = (name?.trim().split(/\s+/).pop()?.[0] ?? "?").toUpperCase();
  return url && !broken ? (
    <img src={getImageUrl(url)} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover" onError={() => setBroken(true)} />
  ) : (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-theme-xs font-semibold text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
      {initial}
    </span>
  );
}

function Thumb({ url }: { url?: string | null }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100 text-gray-400 dark:bg-gray-800 dark:text-gray-500">
      {url && !broken
        ? <img src={getImageUrl(url)} alt="" loading="lazy" className="h-full w-full object-cover" onError={() => setBroken(true)} />
        : <ImageOff size={18} />}
    </div>
  );
}

interface MenuItem {
  key: string;
  label: string;
  icon: ReactNode;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
}

/** Menu thao tác — position:fixed để không bị cắt bởi vùng cuộn của bảng. */
function RowMenu({ items, disabled }: { items: MenuItem[]; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, right: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e.type === "mousedown" && (btnRef.current?.contains(e.target as Node) || menuRef.current?.contains(e.target as Node))) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = () => {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      const menuHeight = items.length * 38 + 8;
      const top = r.bottom + 6 + menuHeight > window.innerHeight ? Math.max(8, r.top - 6 - menuHeight) : r.bottom + 6;
      setPos({ top, right: window.innerWidth - r.right });
    }
    setOpen((o) => !o);
  };

  if (!items.length) return null;
  return (
    <>
      <button ref={btnRef} type="button" onClick={toggle} disabled={disabled} aria-haspopup="menu" aria-expanded={open}
        aria-label="Thao tác khác" title="Thao tác khác"
        className={cn(
          "inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-gray-800 disabled:opacity-40 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-white",
          open && "bg-gray-100 text-gray-800 dark:bg-white/5 dark:text-white",
        )}>
        <Ellipsis size={16} />
      </button>
      {open && (
        <div ref={menuRef} role="menu" style={{ position: "fixed", top: pos.top, right: pos.right, zIndex: 60 }}
          className="w-48 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-theme-lg dark:border-gray-700 dark:bg-gray-900">
          {items.map((it) => {
            const cls = cn(
              "flex w-full items-center gap-2.5 px-3 py-2 text-left text-theme-sm transition",
              it.danger
                ? "text-error-600 hover:bg-error-50 dark:text-error-400 dark:hover:bg-error-500/10"
                : "text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/5",
            );
            return it.href ? (
              <a key={it.key} role="menuitem" href={it.href} target="_blank" rel="noopener noreferrer" className={cls} onClick={() => setOpen(false)}>
                {it.icon}{it.label}
              </a>
            ) : (
              <button key={it.key} role="menuitem" type="button" className={cls} onClick={() => { setOpen(false); it.onClick?.(); }}>
                {it.icon}{it.label}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

// ── Publish dialog (đăng ngay / hẹn giờ) ──────────────────────────────────────
function PublishModal({ post, onClose, onConfirm }: {
  post: PostListItem;
  onClose: () => void;
  onConfirm: (publishAt: string | null) => Promise<void>;
}) {
  const [schedule, setSchedule] = useState(false);
  const [at, setAt] = useState(() => toLocalInputValue(new Date(Date.now() + 60 * 60 * 1000)));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    let iso: string | null = null;
    if (schedule) {
      iso = localInputToUtcIso(at);
      if (!iso || new Date(iso).getTime() <= Date.now()) { setError("Giờ hẹn đăng phải ở tương lai."); return; }
    }
    setBusy(true);
    try { await onConfirm(iso); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} size="sm"
      title={post.status === "PENDING" ? "Duyệt & đăng bài" : "Đăng bài viết"}
      description={post.title}
      footer={(
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={busy}>Hủy</Button>
          <Button size="sm" onClick={() => void submit()} disabled={busy}
            startIcon={busy ? <LoaderCircle size={15} className="animate-spin" /> : schedule ? <CalendarClock size={15} /> : <Send size={15} />}>
            {schedule ? "Hẹn giờ đăng" : "Đăng ngay"}
          </Button>
        </>
      )}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {[
            { v: false, label: "Đăng ngay", hint: "Hiển thị ngay trên web" },
            { v: true, label: "Hẹn giờ", hint: "Tự hiển thị khi tới giờ" },
          ].map((o) => (
            <button key={o.label} type="button" onClick={() => { setSchedule(o.v); setError(null); }}
              className={cn(
                "rounded-xl border p-3 text-left transition",
                schedule === o.v
                  ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500 dark:bg-brand-500/10"
                  : "border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600",
              )}>
              <span className="block text-theme-sm font-semibold text-gray-800 dark:text-white/90">{o.label}</span>
              <span className="mt-0.5 block text-theme-xs text-gray-500 dark:text-gray-400">{o.hint}</span>
            </button>
          ))}
        </div>
        {schedule && (
          <label className="block">
            <span className="mb-1.5 block text-theme-sm font-medium text-gray-700 dark:text-gray-300">Thời điểm đăng</span>
            <Input type="datetime-local" value={at} min={toLocalInputValue(new Date())}
              onChange={(e) => { setAt(e.target.value); setError(null); }} />
            {error && <span className="mt-1 block text-theme-xs text-error-500">{error}</span>}
          </label>
        )}
        {!post.coverImageUrl && (
          <p className="rounded-lg bg-warning-50 px-3 py-2 text-theme-xs text-warning-700 dark:bg-warning-500/10 dark:text-warning-300">
            Bài viết chưa có ảnh bìa — hệ thống sẽ từ chối đăng. Hãy mở bài và thêm ảnh bìa trước.
          </p>
        )}
        <p className="text-theme-xs text-gray-500 dark:text-gray-400">Điều kiện đăng: có ảnh bìa và nội dung tối thiểu 100 ký tự.</p>
      </div>
    </Modal>
  );
}

function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  if (totalPages <= 1) return null;
  const pages: (number | "…")[] = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) pages.push(i);
    else if (pages[pages.length - 1] !== "…") pages.push("…");
  }
  const btn = "inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-theme-sm transition disabled:opacity-40";
  return (
    <nav className="flex items-center gap-1" aria-label="Phân trang">
      <button type="button" className={cn(btn, "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5")}
        disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước"><ChevronLeft size={16} /></button>
      {pages.map((p, i) => p === "…" ? (
        <span key={`gap-${i}`} className="px-1 text-gray-400">…</span>
      ) : (
        <button key={p} type="button" onClick={() => onChange(p)} aria-current={p === page ? "page" : undefined}
          className={cn(btn, p === page ? "bg-brand-500 font-semibold text-white" : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5")}>
          {p}
        </button>
      ))}
      <button type="button" className={cn(btn, "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5")}
        disabled={page >= totalPages} onClick={() => onChange(page + 1)} aria-label="Trang sau"><ChevronRight size={16} /></button>
    </nav>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function PostsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const { hasPermission, user } = useAuth();
  const rights = useMemo<PostRights>(() => ({
    canManage: hasPermission(PERMS.PostsManage),
    canPublish: hasPermission(PERMS.PostsPublish),
    userId: user?.id ?? null,
  }), [hasPermission, user]);

  // Bộ lọc nằm trên URL → quay lại từ trang soạn bài vẫn giữ nguyên.
  const [params, setParams] = useSearchParams();
  const rawTab = params.get("status");
  const tab: Tab = TABS.some((t) => t.key === rawTab) ? (rawTab as Tab) : "all";
  const mine = params.get("mine") === "1";
  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);

  const updateParams = useCallback((patch: Record<string, string | null>) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v); else next.delete(k);
      }
      if (!("page" in patch)) next.delete("page");
      return next;
    }, { replace: true });
  }, [setParams]);

  // Ô tìm kiếm: gõ → debounce → ghi lên URL. `pushedQ` phân biệt thay đổi do mình ghi với thay đổi từ ngoài (xóa bộ lọc, back).
  const [searchInput, setSearchInput] = useState(q);
  const pushedQ = useRef(q);
  useEffect(() => {
    if (q === pushedQ.current) return;
    pushedQ.current = q;
    setSearchInput(q);
  }, [q]);
  useEffect(() => {
    const v = searchInput.trim();
    if (v === pushedQ.current) return;
    const t = setTimeout(() => { pushedQ.current = v; updateParams({ q: v || null }); }, 350);
    return () => clearTimeout(t);
  }, [searchInput, updateParams]);

  const [list, setList] = useState<{ key: string; data: PagedResult<PostListItem> | null; error: string | null } | null>(null);
  const [counts, setCounts] = useState<Partial<Record<Tab, number>>>({});
  const [categories, setCategories] = useState<string[]>([...POST_CATEGORY_SUGGESTIONS]);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [publishTarget, setPublishTarget] = useState<PostListItem | null>(null);
  const reload = () => setReloadKey((k) => k + 1);

  // Danh sách — kết quả gắn với khóa truy vấn; khi đang tải vẫn giữ dữ liệu cũ (mờ đi).
  const listKey = `${tab}|${mine}|${q}|${category}|${page}|${reloadKey}`;
  useEffect(() => {
    let alive = true;
    postApi.adminList({ status: tab, mine, search: q || undefined, category: category || undefined, page, pageSize: PAGE_SIZE })
      .then((res) => { if (alive) setList({ key: listKey, data: res, error: null }); })
      .catch((err) => { if (alive) setList({ key: listKey, data: null, error: postErrorMessage(err) }); });
    return () => { alive = false; };
  }, [listKey, tab, mine, q, category, page]);
  const loading = list?.key !== listKey;
  const data = list?.data ?? null;
  const error = loading ? null : list?.error ?? null;

  // Số lượng theo từng tab (cùng bộ lọc tìm kiếm / chuyên mục / của tôi)
  useEffect(() => {
    let alive = true;
    Promise.all(TABS.map((t) =>
      postApi.adminList({ status: t.key, mine, search: q || undefined, category: category || undefined, page: 1, pageSize: 1 })
        .then((r) => [t.key, r.totalCount] as const)
        .catch(() => [t.key, undefined] as const),
    )).then((entries) => {
      if (!alive) return;
      const next: Partial<Record<Tab, number>> = {};
      for (const [k, v] of entries) if (v !== undefined) next[k] = v;
      setCounts(next);
    });
    return () => { alive = false; };
  }, [mine, q, category, reloadKey]);

  // Chuyên mục: gợi ý + chuyên mục đã có bài đăng
  useEffect(() => {
    postApi.categories()
      .then((list) => setCategories((prev) => Array.from(new Set([...prev, ...list.map((c) => c.category)]))))
      .catch(() => { /* giữ danh sách gợi ý */ });
  }, []);

  // ── Actions ──
  const runStatus = async (p: PostListItem, target: PostStatus, successTitle: string, opts?: { confirm?: ConfirmOptions; publishAt?: string | null }) => {
    if (opts?.confirm && !(await confirm(opts.confirm))) return false;
    setBusyId(p.id);
    try {
      await postApi.changeStatus(p.id, { status: target, publishAt: opts?.publishAt ?? null });
      toast.success(successTitle, p.title);
      reload();
      return true;
    } catch (err) {
      toast.error("Không thể cập nhật trạng thái", postErrorMessage(err));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (p: PostListItem) => {
    const ok = await confirm({
      title: "Xóa bài viết?",
      message: `"${p.title}" sẽ bị xóa vĩnh viễn và không thể khôi phục.`,
      confirmLabel: "Xóa bài viết",
      variant: "danger",
    });
    if (!ok) return;
    setBusyId(p.id);
    try {
      await postApi.remove(p.id);
      toast.success("Đã xóa bài viết", p.title);
      if (data && data.items.length === 1 && page > 1) updateParams({ page: String(page - 1) });
      else reload();
    } catch (err) {
      toast.error("Xóa thất bại", postErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const buildActions = (p: PostListItem) => {
    const a = getPostActions(p, rights);
    const items: MenuItem[] = [];
    let primary: MenuItem | null = null;

    const submit: MenuItem = {
      key: "submit", label: "Gửi duyệt", icon: <Send size={15} />,
      onClick: () => void runStatus(p, "PENDING", "Đã gửi bài chờ duyệt", {
        confirm: { title: "Gửi bài chờ duyệt?", message: "Người duyệt sẽ xem và đăng bài. Bài cần ảnh bìa và nội dung tối thiểu 100 ký tự.", confirmLabel: "Gửi duyệt", variant: "info" },
      }),
    };
    const publish: MenuItem = {
      key: "publish", label: p.status === "PENDING" ? "Duyệt & đăng" : "Đăng", icon: <Send size={15} />,
      onClick: () => setPublishTarget(p),
    };

    if (a.publish) { if (p.status === "PENDING") primary = publish; else items.push(publish); }
    if (a.submit) { if (p.status === "DRAFT") primary = submit; else items.push(submit); }
    if (a.withdraw) items.push({
      key: "withdraw", label: "Rút về nháp", icon: <RotateCcw size={15} />,
      onClick: () => void runStatus(p, "DRAFT", "Đã rút bài về nháp", {
        confirm: { title: "Rút bài về nháp?", message: "Bài sẽ rời hàng chờ duyệt để bạn tiếp tục chỉnh sửa.", confirmLabel: "Rút về nháp", variant: "warning" },
      }),
    });
    if (a.hide) items.push({
      key: "hide", label: "Gỡ khỏi web", icon: <EyeOff size={15} />,
      onClick: () => void runStatus(p, "HIDDEN", "Đã gỡ bài khỏi trang web", {
        confirm: { title: "Gỡ bài viết?", message: `"${p.title}" sẽ không còn hiển thị trên trang blog.`, confirmLabel: "Gỡ bài", variant: "warning" },
      }),
    });
    if (a.toDraft) items.push({
      key: "toDraft", label: p.status === "PENDING" ? "Trả về nháp" : "Về nháp", icon: <RotateCcw size={15} />,
      onClick: () => void runStatus(p, "DRAFT", "Đã chuyển bài về nháp", {
        confirm: {
          title: p.status === "PENDING" ? "Trả bài về nháp?" : "Chuyển bài về nháp?",
          message: p.status === "PUBLISHED" ? "Bài sẽ bị ẩn khỏi trang web cho tới khi được đăng lại." : "Tác giả có thể tiếp tục chỉnh sửa và gửi duyệt lại.",
          confirmLabel: "Về nháp", variant: "warning",
        },
      }),
    });
    if (a.delete) items.push({ key: "delete", label: "Xóa", icon: <Trash2 size={15} />, danger: true, onClick: () => void handleDelete(p) });
    return { a, primary, items };
  };

  const filtersActive = !!(q || category || mine);
  const total = data?.totalCount ?? 0;
  const pendingCount = counts.PENDING ?? 0;

  return (
    <div className="space-y-5">
      {/* ── Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-title-sm font-bold text-gray-900 dark:text-white">Bài viết (Blog)</h1>
          <p className="mt-1 text-theme-sm text-gray-500 dark:text-gray-400">
            {counts.all !== undefined ? `${counts.all.toLocaleString("vi-VN")} bài viết` : "Quản lý nội dung blog"}
            {counts.PUBLISHED !== undefined && ` · ${counts.PUBLISHED} đã đăng`}
            {pendingCount > 0 && ` · ${pendingCount} chờ duyệt`}
          </p>
        </div>
        {(rights.canManage || rights.canPublish) && (
          <Link to="/admin/posts/new"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-500 px-4 text-theme-sm font-medium text-white shadow-sm transition hover:bg-brand-600 active:scale-[0.97]">
            <Plus size={16} /> Viết bài mới
          </Link>
        )}
      </div>

      {rights.canPublish && pendingCount > 0 && tab !== "PENDING" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 dark:border-warning-500/30 dark:bg-warning-500/10">
          <p className="text-theme-sm text-warning-800 dark:text-warning-300">
            Có <strong>{pendingCount}</strong> bài viết đang chờ bạn duyệt.
          </p>
          <button type="button" onClick={() => updateParams({ status: "PENDING" })}
            className="text-theme-sm font-semibold text-warning-800 underline-offset-2 hover:underline dark:text-warning-300">
            Xem hàng chờ →
          </button>
        </div>
      )}

      <Card className="p-0">
        {/* ── Tabs ── */}
        <div className="flex gap-1 overflow-x-auto border-b border-gray-100 px-3 pt-2 no-scrollbar dark:border-gray-800" role="tablist">
          {TABS.map((t) => {
            const active = tab === t.key;
            const c = counts[t.key];
            return (
              <button key={t.key} type="button" role="tab" aria-selected={active}
                onClick={() => updateParams({ status: t.key === "all" ? null : t.key })}
                className={cn(
                  "relative inline-flex shrink-0 items-center gap-2 px-3 py-2.5 text-theme-sm font-medium transition",
                  active ? "text-brand-600 dark:text-brand-400" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200",
                )}>
                {t.label}
                {c !== undefined && (
                  <span className={cn(
                    "rounded-full px-1.5 py-px text-[11px] font-semibold",
                    t.key === "PENDING" && c > 0
                      ? "bg-warning-100 text-warning-700 dark:bg-warning-500/20 dark:text-warning-300"
                      : active ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300" : "bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400",
                  )}>{c}</span>
                )}
                {active && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand-500" />}
              </button>
            );
          })}
        </div>

        {/* ── Filters ── */}
        <div className="flex flex-col gap-3 border-b border-gray-100 p-4 md:flex-row md:items-center dark:border-gray-800">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Tìm theo tiêu đề hoặc mô tả…"
              className="h-10 pl-9 pr-9" aria-label="Tìm bài viết" />
            {searchInput && (
              <button type="button" onClick={() => setSearchInput("")} aria-label="Xóa tìm kiếm"
                className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-white/10">
                <X size={14} />
              </button>
            )}
          </div>
          <Select value={category} onChange={(e) => updateParams({ category: e.target.value || null })}
            className="h-10 md:w-56" aria-label="Lọc theo chuyên mục">
            <option value="">Tất cả chuyên mục</option>
            {(category && !categories.includes(category) ? [...categories, category] : categories).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
          <div className="shrink-0">
            <Switch checked={mine} onChange={(v) => updateParams({ mine: v ? "1" : null })} label="Chỉ bài của tôi" />
          </div>
        </div>

        {/* ── Table ── */}
        {loading && (!data || data.items.length === 0) ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
            ))}
          </div>
        ) : error ? (
          <div className="px-6 py-14 text-center">
            <p className="font-semibold text-gray-700 dark:text-gray-300">Không tải được danh sách bài viết</p>
            <p className="mt-1 text-theme-sm text-gray-500 dark:text-gray-400">{error}</p>
            <Button size="sm" variant="outline" className="mt-4" onClick={reload}>Thử lại</Button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <FileText size={40} className="mx-auto text-gray-300 dark:text-gray-600" />
            <p className="mt-3 font-semibold text-gray-700 dark:text-gray-300">
              {filtersActive || tab !== "all" ? "Không có bài viết phù hợp" : "Chưa có bài viết nào"}
            </p>
            <p className="mt-1 text-theme-sm text-gray-500 dark:text-gray-400">
              {filtersActive || tab !== "all" ? "Thử đổi trạng thái hoặc bỏ bớt bộ lọc." : "Viết bài đầu tiên để chia sẻ kinh nghiệm chọn laptop với khách hàng."}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {(filtersActive || tab !== "all") && (
                <Button size="sm" variant="outline" onClick={() => { setSearchInput(""); setParams(new URLSearchParams(), { replace: true }); }}>
                  Xóa bộ lọc
                </Button>
              )}
              <Link to="/admin/posts/new" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-500 px-3 text-theme-sm font-medium text-white hover:bg-brand-600">
                <Plus size={15} /> Viết bài mới
              </Link>
            </div>
          </div>
        ) : (
          <div className={cn("overflow-x-auto transition-opacity", loading && "pointer-events-none opacity-60")}>
            <table className="w-full min-w-[900px] text-theme-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left dark:border-gray-800">
                  {["Bài viết", "Chuyên mục", "Tác giả", "Trạng thái", "Ngày đăng", "Lượt xem", ""].map((h, i) => (
                    <th key={i} className={cn(
                      "px-4 py-3 text-theme-xs font-semibold uppercase tracking-wider text-gray-400 first:pl-5 last:pr-5",
                      h === "Lượt xem" && "text-right",
                    )}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.items.map((p) => {
                  const { a, primary, items } = buildActions(p);
                  const live = isLive(p);
                  const scheduled = isScheduled(p);
                  const busy = busyId === p.id;
                  return (
                    <tr key={p.id} className="transition-colors hover:bg-gray-50 dark:hover:bg-white/[0.02]">
                      <td className="py-3 pl-5 pr-4">
                        <div className="flex items-center gap-3">
                          <Thumb url={p.coverImageUrl} />
                          <div className="min-w-0 max-w-md">
                            <Link to={`/admin/posts/${p.id}`}
                              className="line-clamp-2 font-semibold text-gray-900 transition hover:text-brand-600 dark:text-white dark:hover:text-brand-400">
                              {p.title}
                            </Link>
                            <div className="mt-0.5 flex items-center gap-2 text-theme-xs text-gray-400">
                              {p.isFeatured && (
                                <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-warning-600 dark:text-warning-400">
                                  <Star size={11} className="fill-current" /> Nổi bật
                                </span>
                              )}
                              <span className="truncate font-mono">/blog/{p.slug}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-300">
                        {p.category || <span className="text-gray-300 dark:text-gray-600">—</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Avatar name={p.authorName} url={p.authorAvatarUrl} />
                          <span className="max-w-[140px] truncate text-gray-700 dark:text-gray-300">
                            {p.authorName || "—"}
                            {a.isOwner && <span className="ml-1 text-theme-xs text-gray-400">(bạn)</span>}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3"><StatusBadge post={p} /></td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {p.publishedAt ? (
                          <span className={cn(scheduled ? "text-blue-light-600 dark:text-blue-light-400" : "text-gray-700 dark:text-gray-300")}
                            title={scheduled ? "Hẹn giờ đăng" : undefined}>
                            {scheduled && <span className="mr-1 font-semibold">Hẹn giờ</span>}
                            {formatDateTime(p.publishedAt)}
                          </span>
                        ) : (
                          <span className="text-theme-xs text-gray-400">
                            Sửa {formatDate(p.updatedAt ?? p.createdAt)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-gray-700 dark:text-gray-300">
                        <span className="inline-flex items-center gap-1"><Eye size={13} className="text-gray-400" />{p.viewCount.toLocaleString("vi-VN")}</span>
                      </td>
                      <td className="py-3 pl-4 pr-5">
                        <div className="flex items-center justify-end gap-1">
                          {busy && <LoaderCircle size={15} className="mr-1 animate-spin text-brand-500" />}
                          <Link to={`/admin/posts/${p.id}`}
                            className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-theme-xs font-medium text-brand-600 transition hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-500/10">
                            {a.edit ? <><Pencil size={14} /> Sửa</> : <><Eye size={14} /> Xem</>}
                          </Link>
                          {primary && (
                            <button type="button" disabled={busy} onClick={primary.onClick}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand-50 px-2.5 text-theme-xs font-semibold text-brand-600 transition hover:bg-brand-100 disabled:opacity-50 dark:bg-brand-500/15 dark:text-brand-300 dark:hover:bg-brand-500/25">
                              {primary.icon}{primary.label}
                            </button>
                          )}
                          {live && (
                            <a href={`/blog/${p.slug}`} target="_blank" rel="noopener noreferrer" title="Xem trên web" aria-label="Xem trên web"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-white">
                              <ExternalLink size={15} />
                            </a>
                          )}
                          <RowMenu items={items} disabled={busy} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Footer ── */}
        {data && data.items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-5 py-3 dark:border-gray-800">
            <p className="text-theme-xs text-gray-500 dark:text-gray-400">
              Hiển thị {(data.pageNumber - 1) * data.pageSize + 1}–{(data.pageNumber - 1) * data.pageSize + data.items.length} / {total.toLocaleString("vi-VN")} bài
            </p>
            <Pagination page={data.pageNumber} totalPages={data.totalPages}
              onChange={(p) => updateParams({ page: p > 1 ? String(p) : null })} />
          </div>
        )}
      </Card>

      {publishTarget && (
        <PublishModal
          post={publishTarget}
          onClose={() => setPublishTarget(null)}
          onConfirm={async (publishAt) => {
            const ok = await runStatus(
              publishTarget,
              "PUBLISHED",
              publishAt ? `Đã hẹn giờ đăng lúc ${formatDateTime(publishAt)}` : "Đã đăng bài viết",
              { publishAt },
            );
            if (ok) setPublishTarget(null);
          }}
        />
      )}
    </div>
  );
}
