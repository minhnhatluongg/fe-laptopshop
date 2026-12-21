import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft, CalendarClock, CircleAlert, CircleCheck, ExternalLink, Eye, EyeOff, ImageOff, ImagePlus,
  Link2, LoaderCircle, Lock, Pencil, RefreshCw, RotateCcw, Save, Send, Star, Trash2, Upload, X,
} from "lucide-react";
import {
  countWords, getPostActions, htmlToPlainText, isLive, isScheduled, localInputToUtcIso, POST_CATEGORY_SUGGESTIONS,
  POST_LIMITS, POST_STATUS_META, postApi, postErrorMessage, readingMinutesOf, toLocalInputValue, toSlug,
  type PostDetail, type PostRights, type PostStatus, type UpsertPostRequest,
} from "@/api/post.api";
import { fileApi } from "@/api/file.api";
import { PERMS } from "@/auth/permissions";
import { RichTextEditor } from "@/components/blog/RichTextEditor";
import "@/components/blog/post-content.css";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useConfirm, type ConfirmOptions } from "@/components/ui/ConfirmModal";
import { Field, Input, Switch, Textarea } from "@/components/ui/Input";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { getApiErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { formatDate, formatDateTime } from "@/utils/format";
import { getImageUrl } from "@/utils/image";

// ── Form model ────────────────────────────────────────────────────────────────
interface FormState {
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  coverImageUrl: string;
  isFeatured: boolean;
  content: string;
}

const EMPTY_FORM: FormState = {
  title: "", slug: "", category: "", excerpt: "", coverImageUrl: "", isFeatured: false, content: "",
};

const fromPost = (p: PostDetail): FormState => ({
  title: p.title,
  slug: p.slug,
  category: p.category ?? "",
  excerpt: p.excerpt ?? "",
  coverImageUrl: p.coverImageUrl ?? "",
  isFeatured: p.isFeatured,
  content: p.content ?? "",
});

/** Bỏ đoạn trống cuối bài (TipTap tự thêm khi đặt con trỏ sau ảnh/danh sách) để không báo "chưa lưu" nhầm. */
const normalizeContent = (html: string) => html.replace(/(?:<p><\/p>|<p><br\s*\/?><\/p>)+$/i, "");

const sameForm = (a: FormState, b: FormState) =>
  (Object.keys(a) as (keyof FormState)[]).every((k) =>
    k === "content" ? normalizeContent(a.content) === normalizeContent(b.content) : a[k] === b[k]);

const isValidCover = (url: string) => /^(https?:\/\/|\/)/i.test(url);

function validateForm(f: FormState): string | null {
  const title = f.title.trim();
  if (title.length < POST_LIMITS.titleMin || title.length > POST_LIMITS.titleMax)
    return `Tiêu đề cần từ ${POST_LIMITS.titleMin} đến ${POST_LIMITS.titleMax} ký tự.`;
  if (f.excerpt.trim().length > POST_LIMITS.excerptMax) return `Mô tả ngắn tối đa ${POST_LIMITS.excerptMax} ký tự.`;
  if (f.category.trim().length > POST_LIMITS.categoryMax) return `Chuyên mục tối đa ${POST_LIMITS.categoryMax} ký tự.`;
  const cover = f.coverImageUrl.trim();
  if (cover && (cover.length > POST_LIMITS.coverMax || !isValidCover(cover)))
    return "Ảnh bìa phải là đường dẫn http(s) hoặc ảnh đã tải lên.";
  if (f.content.length > 500_000) return "Nội dung quá dài (tối đa khoảng 500 KB HTML).";
  return null;
}

const toRequest = (f: FormState): UpsertPostRequest => ({
  title: f.title.trim(),
  slug: f.slug.trim() || null,
  excerpt: f.excerpt.trim() || null,
  content: f.content || null,
  coverImageUrl: f.coverImageUrl.trim() || null,
  category: f.category.trim() || null,
  isFeatured: f.isFeatured,
});

// ── Small UI pieces ───────────────────────────────────────────────────────────
function SectionTitle({ children, hint }: { children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="mb-3">
      <h3 className="text-theme-sm font-semibold text-gray-800 dark:text-white/90">{children}</h3>
      {hint && <p className="mt-0.5 text-theme-xs text-gray-500 dark:text-gray-400">{hint}</p>}
    </div>
  );
}

function StatusBadge({ status, publishedAt }: { status: PostStatus; publishedAt?: string | null }) {
  const meta = POST_STATUS_META[status];
  if (isScheduled({ status, publishedAt }))
    return <Badge color="info" size="md" startIcon={<CalendarClock size={13} />}>Hẹn giờ</Badge>;
  return <Badge color={meta.color} size="md">{meta.label}</Badge>;
}

// ── Cover picker ──────────────────────────────────────────────────────────────
function CoverPicker({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [urlMode, setUrlMode] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);

  const upload = async (file: File) => {
    if (!file.type.startsWith("image/")) { toast.error("Tệp không hợp lệ", "Vui lòng chọn một tệp ảnh."); return; }
    if (file.size > 10 * 1024 * 1024) { toast.error("Ảnh quá lớn", "Ảnh bìa tối đa 10 MB."); return; }
    setUploading(true);
    setProgress(0);
    try {
      const res = await fileApi.upload(file, setProgress, "posts");
      onChange(res.fileUrl.startsWith("/") || /^https?:\/\//i.test(res.fileUrl) ? res.fileUrl : `/${res.fileUrl}`);
    } catch (err) {
      toast.error("Tải ảnh thất bại", getApiErrorMessage(err));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const applyUrl = () => {
    const v = urlInput.trim();
    if (!/^https?:\/\/\S+$/i.test(v)) { toast.error("Đường dẫn không hợp lệ", "Đường dẫn ảnh phải bắt đầu bằng http:// hoặc https://"); return; }
    onChange(v);
    setUrlMode(false);
    setUrlInput("");
  };

  const src = value ? getImageUrl(value) : "";
  const broken = !!src && brokenSrc === src;

  return (
    <div className="space-y-3">
      <div className="relative aspect-video overflow-hidden rounded-xl border border-dashed border-gray-300 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50">
        {src && !broken ? (
          <img src={src} alt="Ảnh bìa" className="h-full w-full object-cover" onError={() => setBrokenSrc(src)} />
        ) : (
          <button type="button" disabled={disabled || uploading} onClick={() => fileRef.current?.click()}
            className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-gray-400 transition hover:text-brand-500 disabled:cursor-not-allowed disabled:hover:text-gray-400">
            {broken ? <ImageOff size={26} /> : <ImagePlus size={26} />}
            <span className="text-theme-xs font-medium">{broken ? "Không tải được ảnh này" : "Chọn ảnh bìa"}</span>
            <span className="text-[11px]">Khuyến nghị 1200×675 (16:9)</span>
          </button>
        )}
        {uploading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 text-white">
            <LoaderCircle size={22} className="animate-spin" />
            <span className="text-theme-xs font-semibold">Đang tải lên… {progress}%</span>
          </div>
        )}
        {src && !disabled && !uploading && (
          <button type="button" onClick={() => onChange("")} aria-label="Bỏ ảnh bìa" title="Bỏ ảnh bìa"
            className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-black/75">
            <X size={15} />
          </button>
        )}
      </div>

      {!disabled && (
        urlMode ? (
          <div className="flex gap-2">
            <Input autoFocus value={urlInput} placeholder="https://…/anh-bia.jpg" className="h-9"
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyUrl(); } if (e.key === "Escape") setUrlMode(false); }} />
            <Button size="sm" onClick={applyUrl}>Dùng</Button>
            <Button size="sm" variant="ghost" onClick={() => setUrlMode(false)} aria-label="Hủy"><X size={15} /></Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={uploading} startIcon={<Upload size={15} />} onClick={() => fileRef.current?.click()}>
              {value ? "Đổi ảnh" : "Tải ảnh lên"}
            </Button>
            <Button size="sm" variant="ghost" startIcon={<Link2 size={15} />} onClick={() => { setUrlInput(/^https?:/i.test(value) ? value : ""); setUrlMode(true); }}>
              Dùng URL
            </Button>
          </div>
        )
      )}
      <input ref={fileRef} type="file" accept="image/*" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
    </div>
  );
}

// ── Preview ───────────────────────────────────────────────────────────────────
function ArticlePreview({ form, authorName, minutes, publishedAt }: {
  form: FormState; authorName: string; minutes: number; publishedAt?: string | null;
}) {
  return (
    <Card className="p-0">
      <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-3 text-theme-xs font-medium text-gray-500 dark:border-gray-800 dark:text-gray-400">
        <Eye size={14} /> Xem trước — hiển thị gần giống trang blog công khai
      </div>
      <article className="mx-auto max-w-3xl px-5 py-8 md:px-8 md:py-10">
        {form.category.trim() && (
          <span className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-theme-xs font-semibold text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
            {form.category.trim()}
          </span>
        )}
        <h1 className="mt-3 font-be-vietnam text-3xl font-extrabold leading-tight tracking-tight text-gray-900 dark:text-white md:text-4xl">
          {form.title.trim() || <span className="text-gray-300 dark:text-gray-600">Chưa có tiêu đề</span>}
        </h1>
        <p className="mt-3 text-theme-sm text-gray-500 dark:text-gray-400">
          {authorName} · {formatDate(publishedAt ?? new Date())} · {minutes} phút đọc
        </p>
        {form.excerpt.trim() && (
          <p className="mt-4 text-lg leading-relaxed text-gray-600 dark:text-gray-300">{form.excerpt.trim()}</p>
        )}
        {form.coverImageUrl && (
          <img src={getImageUrl(form.coverImageUrl)} alt="" className="mt-6 aspect-video w-full rounded-2xl object-cover" />
        )}
        <div className="mt-8">
          {form.content ? (
            // HTML do TipTap tạo theo schema (không có script); server sanitize lại khi lưu.
            <div className="post-content" dangerouslySetInnerHTML={{ __html: form.content }} />
          ) : (
            <p className="text-theme-sm italic text-gray-400">Chưa có nội dung.</p>
          )}
        </div>
      </article>
    </Card>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function PostEditorPage() {
  const { id: idParam } = useParams<{ id: string }>();
  const isNew = !idParam;
  const postId = idParam && /^\d+$/.test(idParam) ? Number(idParam) : null;

  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { hasPermission, user } = useAuth();
  const rights = useMemo<PostRights>(() => ({
    canManage: hasPermission(PERMS.PostsManage),
    canPublish: hasPermission(PERMS.PostsPublish),
    userId: user?.id ?? null,
  }), [hasPermission, user]);

  const [post, setPost] = useState<PostDetail | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saved, setSaved] = useState<FormState>(EMPTY_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  /** Id (chuỗi) của bài đang nằm trong state — đã tải hoặc vừa tạo → không cần tải lại. */
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  /** null = theo mặc định (bài chỉ xem → mở sẵn chế độ xem trước). */
  const [previewPref, setPreviewPref] = useState<boolean | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [scheduleOn, setScheduleOn] = useState(false);
  const [scheduleAt, setScheduleAt] = useState(() => toLocalInputValue(new Date(Date.now() + 60 * 60 * 1000)));

  // Cùng một instance có thể chuyển từ /admin/posts/:id sang /admin/posts/new → làm mới biểu mẫu
  // (cập nhật state ngay khi render theo khuyến nghị của React, thay vì trong effect).
  const routeKey = idParam ?? "new";
  const [prevRouteKey, setPrevRouteKey] = useState(routeKey);
  if (prevRouteKey !== routeKey) {
    setPrevRouteKey(routeKey);
    if (isNew) {
      setPost(null);
      setForm(EMPTY_FORM);
      setSaved(EMPTY_FORM);
      setSlugTouched(false);
      setSavedAt(null);
      setPreviewPref(null);
      setLoadedKey(null);
      setEditorKey((k) => k + 1);
    }
  }

  // ── Load ──
  useEffect(() => {
    if (isNew || postId == null || loadedKey === String(postId)) return;
    let alive = true;
    postApi.adminGet(postId)
      .then((p) => {
        if (!alive) return;
        const f = fromPost(p);
        setPost(p);
        setForm(f);
        setSaved(f);
        // Bài từng đăng hoặc slug đã chỉnh tay → không tự đổi slug theo tiêu đề nữa
        setSlugTouched(!!p.publishedAt || p.slug !== toSlug(p.title));
        setEditorKey((k) => k + 1);
        setLoadedKey(String(postId));
      })
      .catch((err) => { if (alive) setLoadError({ key: String(postId), message: postErrorMessage(err) }); });
    return () => { alive = false; };
  }, [isNew, postId, loadedKey]);

  const idKey = postId != null ? String(postId) : null;
  const loadErrorMessage = isNew ? null
    : idKey == null ? "Không tìm thấy bài viết."
    : loadError?.key === idKey ? loadError.message : null;
  const loading = !isNew && idKey != null && loadedKey !== idKey && !loadErrorMessage;

  // ── Derived ──
  const plain = useMemo(() => htmlToPlainText(form.content), [form.content]);
  const words = countWords(plain);
  const minutes = readingMinutesOf(words);
  const dirty = !sameForm(form, saved);
  const actions = getPostActions(post ?? { status: "DRAFT", authorUserId: rights.userId }, rights);
  const readOnly = !!post && !actions.edit;
  const preview = previewPref ?? readOnly;
  const canSave = !readOnly && (rights.canManage || rights.canPublish);
  const status: PostStatus = post?.status ?? "DRAFT";
  const authorName = post?.authorName || (isNew || actions.isOwner ? user?.fullName : "") || "Tác giả";
  const publishIssues = [
    !form.coverImageUrl.trim() && "Chưa có ảnh bìa",
    plain.length < POST_LIMITS.publishMinChars && `Nội dung cần tối thiểu ${POST_LIMITS.publishMinChars} ký tự (hiện có ${plain.length})`,
  ].filter((x): x is string => !!x);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setTitle = (title: string) =>
    setForm((f) => ({ ...f, title, slug: slugTouched ? f.slug : toSlug(title) }));
  const onContentChange = useCallback((html: string) => setForm((f) => ({ ...f, content: html })), []);

  // ── Save ──
  const save = useCallback(async (opts?: { silent?: boolean }): Promise<PostDetail | null> => {
    const invalid = validateForm(form);
    if (invalid) { toast.error("Chưa thể lưu", invalid); return null; }
    const sent = form;
    setSaving(true);
    try {
      const res = post ? await postApi.update(post.id, toRequest(sent)) : await postApi.create(toRequest(sent));
      setPost(res);
      setSaved({ ...sent, slug: res.slug });
      setForm((f) => (f.slug === sent.slug ? { ...f, slug: res.slug } : f));
      setSavedAt(new Date());
      if (!opts?.silent) toast.success(post ? "Đã lưu bài viết" : "Đã lưu bản nháp", res.title);
      if (!post) {
        setLoadedKey(String(res.id));
        navigate(`/admin/posts/${res.id}`, { replace: true });
      }
      return res;
    } catch (err) {
      toast.error("Lưu thất bại", postErrorMessage(err));
      return null;
    } finally {
      setSaving(false);
    }
  }, [form, post, toast, navigate]);

  // ── Status actions ──
  const changeStatus = async (
    target: PostStatus,
    opts: { successTitle: string; publishAt?: string | null; confirm?: ConfirmOptions; requirePublishable?: boolean },
  ) => {
    if (opts.requirePublishable && publishIssues.length) {
      toast.error("Bài viết chưa đủ điều kiện", publishIssues.join(" · "));
      return;
    }
    if (opts.confirm && !(await confirm(opts.confirm))) return;
    let current = post;
    if (!current || (dirty && canSave)) {
      current = await save({ silent: true });
      if (!current) return;
    }
    setBusy(target);
    try {
      const res = await postApi.changeStatus(current.id, { status: target, publishAt: opts.publishAt ?? null });
      setPost(res);
      toast.success(opts.successTitle, res.title);
    } catch (err) {
      toast.error("Không thể cập nhật trạng thái", postErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const publish = () => {
    if (!scheduleOn) {
      void changeStatus("PUBLISHED", { successTitle: "Đã đăng bài viết", requirePublishable: true });
      return;
    }
    const iso = localInputToUtcIso(scheduleAt);
    if (!iso || new Date(iso).getTime() <= Date.now()) {
      toast.error("Thời điểm không hợp lệ", "Giờ hẹn đăng phải ở tương lai.");
      return;
    }
    void changeStatus("PUBLISHED", {
      successTitle: `Đã hẹn giờ đăng lúc ${formatDateTime(iso)}`,
      publishAt: iso,
      requirePublishable: true,
    });
  };

  const handleDelete = async () => {
    if (!post) return;
    const ok = await confirm({
      title: "Xóa bài viết?",
      message: `"${post.title}" sẽ bị xóa vĩnh viễn và không thể khôi phục.`,
      confirmLabel: "Xóa bài viết",
      variant: "danger",
    });
    if (!ok) return;
    setBusy("DELETE");
    try {
      await postApi.remove(post.id);
      setSaved(form);
      toast.success("Đã xóa bài viết", post.title);
      navigate("/admin/posts");
    } catch (err) {
      toast.error("Xóa thất bại", postErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  // ── Ctrl/⌘+S để lưu ──
  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; }, [save]);
  useEffect(() => {
    if (!canSave) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canSave]);

  // ── Cảnh báo khi rời trang mà chưa lưu ──
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    // Link nội bộ (sidebar, breadcrumb…): BrowserRouter không có useBlocker nên chặn click ở pha capture.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.closest(".ProseMirror")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      void confirm({
        title: "Rời trang khi chưa lưu?",
        message: "Các thay đổi chưa lưu của bài viết sẽ bị mất.",
        confirmLabel: "Rời trang",
        cancelLabel: "Ở lại",
        variant: "warning",
      }).then((ok) => { if (ok) navigate(url.pathname + url.search + url.hash); });
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, confirm, navigate]);

  // ── Render: loading / error ──
  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            <div className="h-28 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800" />
            <div className="h-[420px] animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800" />
          </div>
          <div className="space-y-4">
            <div className="h-56 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800" />
            <div className="h-56 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800" />
          </div>
        </div>
      </div>
    );
  }

  if (loadErrorMessage) {
    return (
      <Card className="mx-auto max-w-lg py-14 text-center">
        <CircleAlert size={40} className="mx-auto text-error-500" />
        <p className="mt-3 font-semibold text-gray-800 dark:text-white/90">Không mở được bài viết</p>
        <p className="mt-1 text-theme-sm text-gray-500 dark:text-gray-400">{loadErrorMessage}</p>
        <Link to="/admin/posts" className="mt-5 inline-flex items-center gap-1.5 text-theme-sm font-medium text-brand-600 hover:underline dark:text-brand-400">
          <ArrowLeft size={15} /> Về danh sách bài viết
        </Link>
      </Card>
    );
  }

  const saveLabel = !post || status === "DRAFT" ? "Lưu nháp" : "Lưu thay đổi";
  const live = !!post && isLive(post);
  const scheduled = !!post && isScheduled(post);
  const anyStatusAction = actions.submit || actions.withdraw || actions.publish || actions.hide || actions.toDraft || (actions.delete && !!post);

  return (
    <div className="space-y-5">
      {/* ── Header ── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to="/admin/posts" className="inline-flex items-center gap-1 text-theme-sm text-gray-500 transition hover:text-brand-600 dark:text-gray-400 dark:hover:text-brand-400">
            <ArrowLeft size={15} /> Bài viết
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-title-sm font-bold text-gray-900 dark:text-white">
              {isNew ? "Viết bài mới" : readOnly ? "Xem bài viết" : "Chỉnh sửa bài viết"}
            </h1>
            <StatusBadge status={status} publishedAt={post?.publishedAt} />
            {form.isFeatured && <Badge color="warning" startIcon={<Star size={12} className="fill-current" />}>Nổi bật</Badge>}
          </div>
          <p className="mt-1 text-theme-xs text-gray-500 dark:text-gray-400">
            {dirty
              ? <span className="font-medium text-warning-600 dark:text-warning-400">● Có thay đổi chưa lưu</span>
              : savedAt
                ? <>Đã lưu lúc {savedAt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</>
                : post?.updatedAt
                  ? <>Cập nhật lần cuối {formatDateTime(post.updatedAt)}</>
                  : isNew ? "Bài viết mới chưa được lưu" : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {live && (
            <a href={`/blog/${post.slug}`} target="_blank" rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-theme-sm font-medium text-gray-600 transition hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5">
              <ExternalLink size={15} /> Xem trên web
            </a>
          )}
          <Button variant="outline" size="sm" onClick={() => setPreviewPref(!preview)}
            startIcon={preview ? <Pencil size={15} /> : <Eye size={15} />} aria-pressed={preview}>
            {preview ? (readOnly ? "Xem dạng biểu mẫu" : "Tiếp tục soạn") : "Xem trước"}
          </Button>
          {canSave && (
            <Button size="sm" onClick={() => void save()} disabled={saving || !!busy || (!dirty && !!post)}
              startIcon={saving ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}
              title="Ctrl+S">
              {saving ? "Đang lưu…" : saveLabel}
            </Button>
          )}
        </div>
      </div>

      {/* ── Read-only notice ── */}
      {readOnly && post && (
        <div className="flex items-start gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-theme-sm text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300">
          <Lock size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Chế độ chỉ xem</p>
            <p className="mt-0.5 opacity-90">
              {!actions.isOwner
                ? `Đây là bài viết của ${post.authorName || "người khác"}. Sửa bài của người khác cần quyền "Duyệt & đăng bài".`
                : `Bài viết đã đăng. Cần quyền "Duyệt & đăng bài" để sửa nội dung đang hiển thị — hãy nhờ người duyệt chuyển bài về nháp nếu cần chỉnh sửa.`}
            </p>
          </div>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* ── Main column ── */}
        <div className="min-w-0 space-y-5">
          {preview && (
            <ArticlePreview form={form} authorName={authorName} minutes={minutes} publishedAt={post?.publishedAt} />
          )}

          <div className={cn("space-y-5", preview && "hidden")}>
            <Card className="space-y-5">
              <Field label="Tiêu đề" required
                hint={<span className="flex justify-between gap-2"><span>{POST_LIMITS.titleMin}–{POST_LIMITS.titleMax} ký tự</span><span>{form.title.trim().length}/{POST_LIMITS.titleMax}</span></span>}>
                <Input value={form.title} disabled={readOnly} maxLength={POST_LIMITS.titleMax} autoFocus={isNew}
                  placeholder="VD: 5 tiêu chí chọn laptop cho sinh viên năm nhất"
                  className="h-12 text-lg font-semibold"
                  onChange={(e) => setTitle(e.target.value)} />
              </Field>

              <Field label="Đường dẫn (slug)"
                hint={<>Hiển thị tại <span className="font-mono">/blog/{form.slug || toSlug(form.title) || "…"}</span>{!slugTouched && !readOnly && " · tự tạo theo tiêu đề"}</>}>
                <div className="flex gap-2">
                  <div className="relative min-w-0 flex-1">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-theme-xs text-gray-400">/blog/</span>
                    <Input value={form.slug} disabled={readOnly} maxLength={200}
                      className="pl-14 font-mono text-theme-sm"
                      placeholder="tu-dong-tao-tu-tieu-de"
                      onChange={(e) => { setSlugTouched(true); set("slug", e.target.value.toLowerCase().replace(/\s+/g, "-")); }}
                      onBlur={() => set("slug", toSlug(form.slug))} />
                  </div>
                  {!readOnly && slugTouched && (
                    <Button variant="outline" size="md" type="button" title="Tạo lại từ tiêu đề" aria-label="Tạo lại slug từ tiêu đề"
                      onClick={() => { setSlugTouched(false); set("slug", toSlug(form.title)); }}>
                      <RefreshCw size={15} />
                    </Button>
                  )}
                </div>
              </Field>

              <Field label="Mô tả ngắn"
                hint={<span className="flex justify-between gap-2"><span>Để trống để tự tạo từ nội dung. Hiển thị ở danh sách bài và khi chia sẻ.</span>
                  <span className={cn(form.excerpt.length > POST_LIMITS.excerptMax * 0.9 && "text-warning-600")}>{form.excerpt.length}/{POST_LIMITS.excerptMax}</span></span>}>
                <Textarea value={form.excerpt} disabled={readOnly} rows={3} maxLength={POST_LIMITS.excerptMax}
                  placeholder="Tóm tắt 1–2 câu về nội dung bài viết…"
                  onChange={(e) => set("excerpt", e.target.value)} />
              </Field>
            </Card>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-theme-sm font-medium text-gray-700 dark:text-gray-300">Nội dung</span>
                <span className="text-theme-xs text-gray-500 dark:text-gray-400">{words.toLocaleString("vi-VN")} từ · ~{minutes} phút đọc</span>
              </div>
              <RichTextEditor
                key={editorKey}
                value={form.content}
                onChange={onContentChange}
                editable={!readOnly}
                placeholder="Bắt đầu viết… Dùng Tiêu đề 2/3 để chia mục, chèn ảnh minh họa và liên kết sản phẩm."
                minHeight={420}
              />
            </div>
          </div>
        </div>

        {/* ── Sidebar ── */}
        <div className="space-y-5">
          {/* Publish */}
          <Card className="p-5 md:p-5">
            <SectionTitle>Xuất bản</SectionTitle>
            <dl className="space-y-2 text-theme-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-gray-500 dark:text-gray-400">Trạng thái</dt>
                <dd><StatusBadge status={status} publishedAt={post?.publishedAt} /></dd>
              </div>
              {post?.publishedAt && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-gray-500 dark:text-gray-400">{scheduled ? "Hẹn đăng lúc" : "Ngày đăng"}</dt>
                  <dd className="font-medium text-gray-800 dark:text-white/90">{formatDateTime(post.publishedAt)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <dt className="text-gray-500 dark:text-gray-400">Tác giả</dt>
                <dd className="truncate font-medium text-gray-800 dark:text-white/90">{authorName}</dd>
              </div>
              {post && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-gray-500 dark:text-gray-400">Lượt xem</dt>
                    <dd className="font-medium text-gray-800 dark:text-white/90">{post.viewCount.toLocaleString("vi-VN")}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-gray-500 dark:text-gray-400">Tạo lúc</dt>
                    <dd className="text-gray-700 dark:text-gray-300">{formatDateTime(post.createdAt)}</dd>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between gap-2">
                <dt className="text-gray-500 dark:text-gray-400">Thời gian đọc</dt>
                <dd className="text-gray-700 dark:text-gray-300">~{minutes} phút ({words.toLocaleString("vi-VN")} từ)</dd>
              </div>
            </dl>

            {(actions.submit || actions.publish) && (
              <ul className="mt-4 space-y-1.5 rounded-xl bg-gray-50 p-3 text-theme-xs dark:bg-white/[0.03]">
                <li className="font-semibold text-gray-600 dark:text-gray-300">Điều kiện để {actions.publish ? "đăng" : "gửi duyệt"}</li>
                {[
                  { ok: !!form.coverImageUrl.trim(), label: "Có ảnh bìa" },
                  { ok: plain.length >= POST_LIMITS.publishMinChars, label: `Nội dung ≥ ${POST_LIMITS.publishMinChars} ký tự (${Math.min(plain.length, 9999)})` },
                ].map((c) => (
                  <li key={c.label} className={cn("flex items-center gap-1.5", c.ok ? "text-success-600 dark:text-success-400" : "text-gray-500 dark:text-gray-400")}>
                    {c.ok ? <CircleCheck size={14} /> : <CircleAlert size={14} />} {c.label}
                  </li>
                ))}
              </ul>
            )}

            {anyStatusAction && (
              <div className="mt-4 space-y-2 border-t border-gray-100 pt-4 dark:border-gray-800">
                {actions.publish && (
                  <div className="space-y-2">
                    <Switch checked={scheduleOn} onChange={setScheduleOn} label="Hẹn giờ đăng" hint="Bài tự hiển thị trên web khi tới giờ" />
                    {scheduleOn && (
                      <Input type="datetime-local" value={scheduleAt} min={toLocalInputValue(new Date())} className="h-10"
                        onChange={(e) => setScheduleAt(e.target.value)} aria-label="Thời điểm đăng" />
                    )}
                    <Button fullWidth size="sm" onClick={publish} disabled={!!busy || saving}
                      startIcon={busy === "PUBLISHED" ? <LoaderCircle size={15} className="animate-spin" /> : scheduleOn ? <CalendarClock size={15} /> : <Send size={15} />}>
                      {scheduleOn ? "Hẹn giờ đăng" : status === "PENDING" ? "Duyệt & đăng ngay" : "Đăng ngay"}
                    </Button>
                  </div>
                )}
                {actions.submit && (
                  <Button fullWidth size="sm" disabled={!!busy || saving}
                    startIcon={busy === "PENDING" ? <LoaderCircle size={15} className="animate-spin" /> : <Send size={15} />}
                    onClick={() => void changeStatus("PENDING", {
                      successTitle: "Đã gửi bài chờ duyệt",
                      requirePublishable: true,
                      confirm: { title: "Gửi bài chờ duyệt?", message: "Người có quyền duyệt sẽ xem và đăng bài. Trong lúc chờ, bạn có thể rút bài về nháp.", confirmLabel: "Gửi duyệt", variant: "info" },
                    })}>
                    Gửi duyệt
                  </Button>
                )}
                {actions.withdraw && (
                  <Button fullWidth size="sm" variant="outline" disabled={!!busy || saving} startIcon={<RotateCcw size={15} />}
                    onClick={() => void changeStatus("DRAFT", {
                      successTitle: "Đã rút bài về nháp",
                      confirm: { title: "Rút bài về nháp?", message: "Bài sẽ rời hàng chờ duyệt để bạn tiếp tục chỉnh sửa.", confirmLabel: "Rút về nháp", variant: "warning" },
                    })}>
                    Rút về nháp
                  </Button>
                )}
                {actions.hide && (
                  <Button fullWidth size="sm" variant="outline" disabled={!!busy || saving} startIcon={<EyeOff size={15} />}
                    onClick={() => void changeStatus("HIDDEN", {
                      successTitle: "Đã gỡ bài khỏi trang web",
                      confirm: { title: "Gỡ bài viết?", message: "Bài sẽ không còn hiển thị trên trang blog công khai.", confirmLabel: "Gỡ bài", variant: "warning" },
                    })}>
                    Gỡ khỏi web
                  </Button>
                )}
                {actions.toDraft && (
                  <Button fullWidth size="sm" variant="outline" disabled={!!busy || saving} startIcon={<RotateCcw size={15} />}
                    onClick={() => void changeStatus("DRAFT", {
                      successTitle: "Đã chuyển bài về nháp",
                      confirm: {
                        title: status === "PENDING" ? "Trả bài về nháp?" : "Chuyển bài về nháp?",
                        message: status === "PUBLISHED" ? "Bài sẽ bị ẩn khỏi trang web cho tới khi được đăng lại." : "Tác giả có thể tiếp tục chỉnh sửa và gửi duyệt lại.",
                        confirmLabel: "Về nháp",
                        variant: "warning",
                      },
                    })}>
                    {status === "PENDING" ? "Trả về nháp" : "Về nháp"}
                  </Button>
                )}
                {actions.delete && post && (
                  <Button fullWidth size="sm" variant="ghost" disabled={!!busy || saving}
                    className="text-error-600 hover:bg-error-50 dark:text-error-400 dark:hover:bg-error-500/10"
                    startIcon={busy === "DELETE" ? <LoaderCircle size={15} className="animate-spin" /> : <Trash2 size={15} />}
                    onClick={() => void handleDelete()}>
                    Xóa bài viết
                  </Button>
                )}
                {dirty && canSave && (actions.submit || actions.publish) && (
                  <p className="text-center text-[11px] text-gray-400">Thay đổi chưa lưu sẽ được lưu trước khi đổi trạng thái.</p>
                )}
              </div>
            )}
          </Card>

          {/* Cover */}
          <Card className="p-5 md:p-5">
            <SectionTitle hint="Bắt buộc khi đăng bài. Dùng làm ảnh chia sẻ mạng xã hội.">Ảnh bìa</SectionTitle>
            <CoverPicker value={form.coverImageUrl} onChange={(v) => set("coverImageUrl", v)} disabled={readOnly} />
          </Card>

          {/* Category & featured */}
          <Card className="space-y-4 p-5 md:p-5">
            <div>
              <SectionTitle>Chuyên mục</SectionTitle>
              <Input value={form.category} disabled={readOnly} maxLength={POST_LIMITS.categoryMax} list="post-category-suggestions"
                placeholder="VD: Tư vấn chọn máy" onChange={(e) => set("category", e.target.value)} />
              <datalist id="post-category-suggestions">
                {POST_CATEGORY_SUGGESTIONS.map((c) => <option key={c} value={c} />)}
              </datalist>
              {!readOnly && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {POST_CATEGORY_SUGGESTIONS.map((c) => (
                    <button key={c} type="button" onClick={() => set("category", c)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-theme-xs font-medium transition",
                        form.category.trim() === c
                          ? "border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"
                          : "border-gray-200 text-gray-600 hover:border-brand-300 hover:text-brand-600 dark:border-gray-700 dark:text-gray-400",
                      )}>
                      {c}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="border-t border-gray-100 pt-4 dark:border-gray-800">
              <Switch checked={form.isFeatured} disabled={readOnly} onChange={(v) => set("isFeatured", v)}
                label="Bài nổi bật" hint="Ưu tiên hiển thị ở đầu trang Blog." />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
