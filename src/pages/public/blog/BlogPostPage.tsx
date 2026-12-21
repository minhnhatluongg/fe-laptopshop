import { useEffect, useMemo, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Clock, Copy, Eye, FileQuestion, Share2 } from "lucide-react";
import { postApi, resolveContentImages, type PostDetail, type PostListItem } from "@/api/post.api";
import "@/components/blog/post-content.css";
import { useToast } from "@/context/ToastContext";
import { cn } from "@/utils/cn";
import { formatDate, formatDateTime } from "@/utils/format";
import { getImageUrl, IMAGE_PLACEHOLDER } from "@/utils/image";

const SITE = "Blog E-LaptopShop";

// ── Helpers ───────────────────────────────────────────────────────────────────
function Avatar({ name, url, size = 44 }: { name?: string | null; url?: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  const initial = (name?.trim().split(/\s+/).pop()?.[0] ?? "E").toUpperCase();
  return url && !broken ? (
    <img src={getImageUrl(url)} alt={name ?? ""} width={size} height={size} onError={() => setBroken(true)}
      className="shrink-0 rounded-full object-cover ring-2 ring-white dark:ring-gray-900" style={{ width: size, height: size }} />
  ) : (
    <span className="flex shrink-0 items-center justify-center rounded-full bg-brand-500 font-bold text-white ring-2 ring-white dark:ring-gray-900"
      style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {initial}
    </span>
  );
}

const FacebookIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.62 23.1 24 18.1 24 12.07z" />
  </svg>
);

function ShareButtons({ url, title, compact }: { url: string; title: string; compact?: boolean }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Đã sao chép liên kết", title);
    } catch {
      // Trình duyệt chặn clipboard (http, iframe…) → dùng cách cũ
      const ta = document.createElement("textarea");
      ta.value = url;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) { setCopied(true); toast.success("Đã sao chép liên kết", title); }
      else toast.error("Không sao chép được", "Hãy sao chép liên kết trên thanh địa chỉ.");
    }
  };

  const nativeShare = async () => {
    try { await navigator.share({ title, url }); } catch { /* người dùng hủy */ }
  };

  const fb = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
  const btn = "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 text-theme-sm font-semibold text-gray-700 transition hover:border-brand-300 hover:text-brand-600 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-300 dark:hover:border-brand-500/40 dark:hover:text-brand-300";
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!compact && <span className="mr-1 text-theme-sm font-semibold text-gray-700 dark:text-gray-300">Chia sẻ bài viết</span>}
      <button type="button" onClick={() => void copy()} className={btn} aria-label="Sao chép liên kết">
        {copied ? <Check size={16} className="text-success-500" /> : <Copy size={16} />}
        <span className={cn(compact && "hidden sm:inline")}>{copied ? "Đã sao chép" : "Sao chép link"}</span>
      </button>
      <a href={fb} target="_blank" rel="noopener noreferrer" className={cn(btn, "hover:border-[#1877f2] hover:text-[#1877f2]")} aria-label="Chia sẻ lên Facebook">
        <FacebookIcon /> <span className={cn(compact && "hidden sm:inline")}>Facebook</span>
      </a>
      {canNativeShare && (
        <button type="button" onClick={() => void nativeShare()} className={cn(btn, "sm:hidden")} aria-label="Chia sẻ">
          <Share2 size={16} />
        </button>
      )}
    </div>
  );
}

function RelatedCard({ post }: { post: PostListItem }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white transition-all duration-200 hover:-translate-y-1 hover:border-brand-200 hover:shadow-theme-lg dark:border-gray-800 dark:bg-white/[0.03] dark:hover:border-brand-500/30">
      <div className="aspect-[16/10] overflow-hidden bg-gray-100 dark:bg-gray-800">
        <img src={post.coverImageUrl ? getImageUrl(post.coverImageUrl) : IMAGE_PLACEHOLDER} alt={post.title} loading="lazy"
          onError={(e) => { if (e.currentTarget.src !== IMAGE_PLACEHOLDER) e.currentTarget.src = IMAGE_PLACEHOLDER; }}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
      </div>
      <div className="flex flex-1 flex-col p-5">
        {post.category && (
          <span className="w-fit rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
            {post.category}
          </span>
        )}
        <h3 className="mt-2.5 line-clamp-2 font-be-vietnam text-base font-bold leading-snug text-gray-900 transition group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-400">
          <Link to={`/blog/${post.slug}`} className="after:absolute after:inset-0">{post.title}</Link>
        </h3>
        <p className="mt-auto pt-3 text-theme-xs text-gray-500 dark:text-gray-400">
          {post.publishedAt && formatDate(post.publishedAt)} · {post.readingMinutes} phút đọc
        </p>
      </div>
    </article>
  );
}

/** Thanh tiến độ đọc ở mép trên màn hình. */
function ReadingProgress({ target }: { target: React.RefObject<HTMLElement | null> }) {
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const paint = () => {
      frame = 0;
      const el = target.current;
      const bar = barRef.current;
      if (!el || !bar) return;
      const rect = el.getBoundingClientRect();
      const total = rect.height - window.innerHeight * 0.6;
      const progress = total <= 0 ? 1 : Math.min(1, Math.max(0, -rect.top / total));
      bar.style.transform = `scaleX(${progress})`;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };
    paint();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [target]);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px]" aria-hidden="true">
      <div ref={barRef} className="h-full origin-left bg-brand-500" style={{ transform: "scaleX(0)" }} />
    </div>
  );
}

function PostSkeleton() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 md:px-8" aria-busy="true" aria-label="Đang tải bài viết">
      <div className="h-4 w-64 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
      <div className="mx-auto mt-10 max-w-3xl space-y-4">
        <div className="h-6 w-28 animate-pulse rounded-full bg-gray-200 dark:bg-gray-800" />
        <div className="h-10 w-full animate-pulse rounded-lg bg-gray-200 dark:bg-gray-800" />
        <div className="h-10 w-3/4 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-800" />
        <div className="flex items-center gap-3 pt-2">
          <div className="h-11 w-11 animate-pulse rounded-full bg-gray-200 dark:bg-gray-800" />
          <div className="h-4 w-56 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
        </div>
      </div>
      <div className="mt-8 aspect-[16/9] animate-pulse rounded-3xl bg-gray-200 dark:bg-gray-800" />
      <div className="mx-auto mt-10 max-w-3xl space-y-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className={cn("h-4 animate-pulse rounded bg-gray-200 dark:bg-gray-800", i % 3 === 2 ? "w-2/3" : "w-full")} />
        ))}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function BlogPostPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<{ key: string; post: PostDetail | null; status: "ready" | "notfound" | "error" } | null>(null);
  const articleRef = useRef<HTMLElement>(null);
  // Mỗi lần mở bài server tăng lượt xem → chỉ gọi 1 lần cho mỗi slug (kể cả StrictMode chạy effect 2 lần).
  const requested = useRef<string | null>(null);
  const key = `${slug}#${reloadKey}`;

  useEffect(() => {
    if (!slug || requested.current === key) return;
    requested.current = key;
    postApi.getBySlug(slug)
      .then((p) => {
        if (requested.current === key) setResult({ key, post: p, status: "ready" });
      })
      .catch((err: unknown) => {
        if (requested.current !== key) return;
        const status = (err as { response?: { status?: number } })?.response?.status;
        setResult({ key, post: null, status: status === 404 ? "notfound" : "error" });
      });
  }, [slug, key]);

  const current = result?.key === key ? result : null;
  const state = !slug ? "notfound" : current?.status ?? "loading";
  const post = current?.post ?? null;
  const content = post?.content;
  const html = useMemo(() => (content ? resolveContentImages(content, getImageUrl) : ""), [content]);

  if (state === "loading") return <PostSkeleton />;

  if (state === "notfound" || state === "error" || !post) {
    const notFound = state !== "error";
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center md:py-28">
        <Helmet>
          <title>{`${notFound ? "Không tìm thấy bài viết" : "Không tải được bài viết"} | ${SITE}`}</title>
          <meta name="robots" content="noindex" />
        </Helmet>
        <span className="flex h-20 w-20 items-center justify-center rounded-3xl bg-brand-50 text-brand-500 dark:bg-brand-500/15 dark:text-brand-300">
          <FileQuestion size={40} />
        </span>
        <h1 className="mt-6 font-be-vietnam text-2xl font-extrabold tracking-tight text-gray-900 dark:text-white md:text-3xl">
          {notFound ? "Bài viết không tồn tại" : "Không tải được bài viết"}
        </h1>
        <p className="mt-3 text-theme-sm leading-relaxed text-gray-500 dark:text-gray-400 md:text-base">
          {notFound
            ? "Có thể bài viết đã được gỡ, đổi đường dẫn hoặc chưa tới giờ đăng. Bạn có thể xem các bài viết khác trên blog."
            : "Đã có lỗi khi kết nối máy chủ. Vui lòng thử lại sau ít phút."}
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {!notFound && (
            <button type="button" onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex h-[42px] items-center rounded-[9px] border border-gray-300 bg-white px-5 text-sm font-bold text-gray-800 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200">
              Thử lại
            </button>
          )}
          <Link to="/blog" className="shop-action">Về trang Blog <ArrowRight size={18} /></Link>
          <Link to="/products" className="inline-flex h-[42px] items-center rounded-[9px] px-4 text-sm font-bold text-brand-600 hover:underline dark:text-brand-400">
            Xem laptop
          </Link>
        </div>
      </div>
    );
  }

  const url = typeof window !== "undefined" ? `${window.location.origin}/blog/${post.slug}` : `/blog/${post.slug}`;
  const description = post.excerpt || `${post.title} — ${SITE}`;
  const ogImage = post.coverImageUrl ? getImageUrl(post.coverImageUrl) : undefined;

  return (
    <div className="pb-16">
      <Helmet>
        <title>{`${post.title} | ${SITE}`}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={url} />
        <meta property="og:type" content="article" />
        <meta property="og:title" content={post.title} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={url} />
        {ogImage && <meta property="og:image" content={ogImage} />}
        {post.publishedAt && <meta property="article:published_time" content={post.publishedAt} />}
        {post.category && <meta property="article:section" content={post.category} />}
        <meta name="twitter:card" content={ogImage ? "summary_large_image" : "summary"} />
      </Helmet>
      <ReadingProgress target={articleRef} />

      <article ref={articleRef} className="mx-auto max-w-5xl px-4 pt-6 md:px-8 md:pt-10">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="text-theme-xs text-gray-500 dark:text-gray-400 md:text-theme-sm">
          <ol className="flex min-w-0 items-center gap-1.5">
            <li className="shrink-0"><Link to="/" className="hover:text-brand-600 dark:hover:text-brand-400">Trang chủ</Link></li>
            <li aria-hidden className="shrink-0"><ChevronRight size={14} /></li>
            <li className="shrink-0"><Link to="/blog" className="hover:text-brand-600 dark:hover:text-brand-400">Blog</Link></li>
            {post.category && (
              <>
                <li aria-hidden className="shrink-0"><ChevronRight size={14} /></li>
                <li className="shrink-0">
                  <Link to={`/blog?category=${encodeURIComponent(post.category)}`} className="hover:text-brand-600 dark:hover:text-brand-400">{post.category}</Link>
                </li>
              </>
            )}
            <li aria-hidden className="hidden shrink-0 sm:block"><ChevronRight size={14} /></li>
            <li aria-current="page" className="hidden min-w-0 truncate font-medium text-gray-700 dark:text-gray-300 sm:block">{post.title}</li>
          </ol>
        </nav>

        {/* Header */}
        <header className="mx-auto mt-8 max-w-3xl md:mt-12">
          {post.category && (
            <Link to={`/blog?category=${encodeURIComponent(post.category)}`}
              className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-theme-xs font-bold uppercase tracking-wide text-brand-600 transition hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-300 dark:hover:bg-brand-500/25">
              {post.category}
            </Link>
          )}
          <h1 className="mt-4 font-be-vietnam text-[28px] font-extrabold leading-[1.2] tracking-tight text-gray-900 dark:text-white md:text-[42px]">
            {post.title}
          </h1>
          {post.excerpt && (
            <p className="mt-4 text-base leading-relaxed text-gray-600 dark:text-gray-300 md:text-lg">{post.excerpt}</p>
          )}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-y border-gray-200 py-4 dark:border-gray-800">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={post.authorName} url={post.authorAvatarUrl} />
              <div className="min-w-0">
                <p className="truncate text-theme-sm font-semibold text-gray-900 dark:text-white">{post.authorName || "Đội ngũ E-LaptopShop"}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-theme-xs text-gray-500 dark:text-gray-400">
                  {post.publishedAt && (
                    <time dateTime={post.publishedAt} title={formatDateTime(post.publishedAt)}>{formatDate(post.publishedAt)}</time>
                  )}
                  <span className="inline-flex items-center gap-1"><Clock size={12} />{post.readingMinutes} phút đọc</span>
                  <span className="inline-flex items-center gap-1"><Eye size={12} />{post.viewCount.toLocaleString("vi-VN")} lượt xem</span>
                </p>
              </div>
            </div>
            <ShareButtons url={url} title={post.title} compact />
          </div>
        </header>

        {/* Cover */}
        {post.coverImageUrl && (
          <figure className="mt-8 overflow-hidden rounded-2xl bg-gray-100 dark:bg-gray-800 md:mt-10 md:rounded-3xl">
            <img src={getImageUrl(post.coverImageUrl)} alt={post.title} fetchPriority="high"
              className="aspect-[16/9] w-full object-cover" />
          </figure>
        )}

        {/* Content — HTML đã được server sanitize */}
        <div className="mx-auto mt-10 max-w-3xl md:mt-12">
          {html ? (
            <div className="post-content" dangerouslySetInnerHTML={{ __html: html }} />
          ) : (
            <p className="text-center text-theme-sm italic text-gray-400">Bài viết chưa có nội dung.</p>
          )}

          <div className="mt-12 flex flex-col gap-5 rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between">
            <ShareButtons url={url} title={post.title} />
            <Link to="/blog" className="inline-flex items-center gap-1.5 text-theme-sm font-semibold text-brand-600 hover:underline dark:text-brand-400">
              <ArrowLeft size={16} /> Tất cả bài viết
            </Link>
          </div>
        </div>
      </article>

      {/* Related */}
      {post.related.length > 0 && (
        <section aria-labelledby="related-title" className="mx-auto mt-16 max-w-screen-xl px-4 md:px-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 id="related-title" className="shop-heading font-be-vietnam text-xl font-extrabold text-gray-900 dark:text-white md:text-2xl">
              Bài viết liên quan
            </h2>
            <Link to={post.category ? `/blog?category=${encodeURIComponent(post.category)}` : "/blog"}
              className="inline-flex items-center gap-1.5 text-theme-sm font-semibold text-brand-600 dark:text-brand-400">
              Xem thêm <ArrowRight size={16} />
            </Link>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {post.related.map((r) => <RelatedCard key={r.id} post={r} />)}
          </div>
        </section>
      )}
    </div>
  );
}
