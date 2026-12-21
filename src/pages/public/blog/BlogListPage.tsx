import { useCallback, useEffect, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Clock, Eye, Newspaper, Search, X } from "lucide-react";
import { postApi, type PostCategoryCount, type PostListItem } from "@/api/post.api";
import type { PagedResult } from "@/api/types";
import { SectionTitle } from "@/components/common/StoreSections";
import { cn } from "@/utils/cn";
import { formatDate } from "@/utils/format";
import { getImageUrl, IMAGE_PLACEHOLDER } from "@/utils/image";

const PAGE_SIZE = 12;
const SITE = "Blog E-LaptopShop";
const TAGLINE = "Kinh nghiệm chọn laptop, mẹo dùng máy bền bỉ và tin công nghệ mới nhất từ đội ngũ tư vấn E-LaptopShop.";

// ── Shared bits ───────────────────────────────────────────────────────────────
function Cover({ url, alt, className, eager }: { url?: string | null; alt: string; className?: string; eager?: boolean }) {
  return (
    <img
      src={url ? getImageUrl(url) : IMAGE_PLACEHOLDER}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      onError={(e) => { if (e.currentTarget.src !== IMAGE_PLACEHOLDER) e.currentTarget.src = IMAGE_PLACEHOLDER; }}
      className={cn("h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]", className)}
    />
  );
}

function AuthorDot({ name, avatar }: { name?: string | null; avatar?: string | null }) {
  const [broken, setBroken] = useState(false);
  const initial = (name?.trim().split(/\s+/).pop()?.[0] ?? "E").toUpperCase();
  return avatar && !broken ? (
    <img src={getImageUrl(avatar)} alt="" className="h-6 w-6 shrink-0 rounded-full object-cover" onError={() => setBroken(true)} />
  ) : (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-500 text-[11px] font-bold text-white">{initial}</span>
  );
}

function Meta({ post, light }: { post: PostListItem; light?: boolean }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5 text-theme-xs", light ? "text-white/80" : "text-gray-500 dark:text-gray-400")}>
      <span className="flex min-w-0 items-center gap-1.5">
        <AuthorDot name={post.authorName} avatar={post.authorAvatarUrl} />
        <span className={cn("truncate font-medium", light ? "text-white" : "text-gray-700 dark:text-gray-200")}>{post.authorName || "E-LaptopShop"}</span>
      </span>
      {post.publishedAt && <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>}
      <span className="inline-flex items-center gap-1"><Clock size={12} />{post.readingMinutes} phút đọc</span>
      <span className="inline-flex items-center gap-1"><Eye size={12} />{post.viewCount.toLocaleString("vi-VN")}</span>
    </div>
  );
}

function CategoryChip({ name, light }: { name: string; light?: boolean }) {
  return (
    <span className={cn(
      "inline-flex max-w-full truncate rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide",
      light ? "bg-[var(--shop-yellow)] text-[#09142e]" : "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300",
    )}>{name}</span>
  );
}

// ── Cards ─────────────────────────────────────────────────────────────────────
function PostCard({ post }: { post: PostListItem }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white transition-all duration-200 hover:-translate-y-1 hover:border-brand-200 hover:shadow-theme-lg dark:border-gray-800 dark:bg-white/[0.03] dark:hover:border-brand-500/30">
      <div className="aspect-[16/10] overflow-hidden bg-gray-100 dark:bg-gray-800">
        <Cover url={post.coverImageUrl} alt={post.title} />
      </div>
      <div className="flex flex-1 flex-col p-5">
        {post.category && <div><CategoryChip name={post.category} /></div>}
        <h3 className="mt-2.5 line-clamp-2 font-be-vietnam text-lg font-bold leading-snug text-gray-900 transition group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-400">
          <Link to={`/blog/${post.slug}`} className="after:absolute after:inset-0">{post.title}</Link>
        </h3>
        {post.excerpt && <p className="mt-2 line-clamp-3 text-theme-sm leading-relaxed text-gray-600 dark:text-gray-400">{post.excerpt}</p>}
        <div className="mt-auto pt-4"><Meta post={post} /></div>
      </div>
    </article>
  );
}

function FeaturedLarge({ post }: { post: PostListItem }) {
  return (
    <article className="group relative isolate flex min-h-[360px] overflow-hidden rounded-3xl bg-[#08142f] lg:row-span-2 lg:min-h-[480px]">
      <div className="absolute inset-0 -z-10"><Cover url={post.coverImageUrl} alt={post.title} eager /></div>
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#030a19] via-[#030a19]/60 to-transparent" />
      <div className="mt-auto max-w-2xl p-6 md:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white backdrop-blur">★ Nổi bật</span>
          {post.category && <CategoryChip name={post.category} light />}
        </div>
        <h2 className="mt-3 font-be-vietnam text-2xl font-extrabold leading-tight tracking-tight text-white md:text-3xl">
          <Link to={`/blog/${post.slug}`} className="after:absolute after:inset-0">{post.title}</Link>
        </h2>
        {post.excerpt && <p className="mt-3 line-clamp-2 text-theme-sm leading-relaxed text-white/80 md:text-base">{post.excerpt}</p>}
        <div className="mt-4"><Meta post={post} light /></div>
      </div>
    </article>
  );
}

function FeaturedSmall({ post }: { post: PostListItem }) {
  return (
    <article className="group relative flex gap-4 overflow-hidden rounded-2xl border border-gray-200 bg-white p-3 transition hover:border-brand-200 hover:shadow-theme-md dark:border-gray-800 dark:bg-white/[0.03] dark:hover:border-brand-500/30 sm:flex-col sm:p-0 lg:flex-row lg:p-3">
      <div className="aspect-[4/3] w-32 shrink-0 overflow-hidden rounded-xl bg-gray-100 dark:bg-gray-800 sm:aspect-[16/9] sm:w-full sm:rounded-none lg:aspect-[4/3] lg:w-44 lg:rounded-xl">
        <Cover url={post.coverImageUrl} alt={post.title} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col py-1 sm:px-4 sm:pb-4 lg:px-0 lg:pb-1">
        {post.category && <div><CategoryChip name={post.category} /></div>}
        <h3 className="mt-2 line-clamp-3 font-be-vietnam text-base font-bold leading-snug text-gray-900 transition group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-400">
          <Link to={`/blog/${post.slug}`} className="after:absolute after:inset-0">{post.title}</Link>
        </h3>
        <div className="mt-auto pt-3 text-theme-xs text-gray-500 dark:text-gray-400">
          {post.publishedAt && formatDate(post.publishedAt)} · {post.readingMinutes} phút đọc
        </div>
      </div>
    </article>
  );
}

function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
      <div className="aspect-[16/10] animate-pulse bg-gray-100 dark:bg-gray-800" />
      <div className="space-y-3 p-5">
        <div className="h-4 w-20 animate-pulse rounded-full bg-gray-100 dark:bg-gray-800" />
        <div className="h-5 w-11/12 animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
        <div className="h-5 w-2/3 animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
        <div className="h-3 w-full animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
        <div className="h-3 w-4/5 animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
        <div className="h-6 w-1/2 animate-pulse rounded-full bg-gray-100 pt-2 dark:bg-gray-800" />
      </div>
    </div>
  );
}

function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  if (totalPages <= 1) return null;
  const pages: (number | "…")[] = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) pages.push(i);
    else if (pages[pages.length - 1] !== "…") pages.push("…");
  }
  const base = "inline-flex h-10 min-w-10 items-center justify-center rounded-xl px-3 text-theme-sm font-semibold transition disabled:pointer-events-none disabled:opacity-40";
  const idle = "border border-gray-200 bg-white text-gray-700 hover:border-brand-300 hover:text-brand-600 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-300";
  return (
    <nav className="mt-10 flex flex-wrap items-center justify-center gap-2" aria-label="Phân trang">
      <button type="button" className={cn(base, idle)} disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước">
        <ChevronLeft size={18} />
      </button>
      {pages.map((p, i) => p === "…" ? (
        <span key={`gap-${i}`} className="px-1 text-gray-400">…</span>
      ) : (
        <button key={p} type="button" onClick={() => onChange(p)} aria-current={p === page ? "page" : undefined}
          className={cn(base, p === page ? "bg-brand-500 text-white shadow-sm" : idle)}>
          {p}
        </button>
      ))}
      <button type="button" className={cn(base, idle)} disabled={page >= totalPages} onClick={() => onChange(page + 1)} aria-label="Trang sau">
        <ChevronRight size={18} />
      </button>
    </nav>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function BlogListPage() {
  const [params, setParams] = useSearchParams();
  const category = params.get("category") ?? "";
  const q = params.get("q") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const showFeatured = !category && !q && page === 1;

  const [categories, setCategories] = useState<PostCategoryCount[]>([]);
  const [featured, setFeatured] = useState<PostListItem[]>([]);
  const [featuredLoading, setFeaturedLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<{ key: string; data: PagedResult<PostListItem> | null } | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const updateParams = useCallback((patch: Record<string, string | null>) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v); else next.delete(k);
      }
      if (!("page" in patch)) next.delete("page");
      return next;
    });
  }, [setParams]);

  // Ô tìm kiếm (debounce, ghi lên ?q=)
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
    const t = setTimeout(() => { pushedQ.current = v; updateParams({ q: v || null }); }, 400);
    return () => clearTimeout(t);
  }, [searchInput, updateParams]);

  useEffect(() => {
    postApi.categories().then(setCategories).catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    postApi.list({ featured: true, pageSize: 3 })
      .then((r) => setFeatured(r.items))
      .catch(() => setFeatured([]))
      .finally(() => setFeaturedLoading(false));
  }, []);

  // Kết quả gắn với khóa truy vấn → "đang tải" = khóa hiện tại chưa có kết quả.
  const listKey = `${category}|${q}|${page}|${reloadKey}`;
  useEffect(() => {
    let alive = true;
    postApi.list({ category: category || undefined, search: q || undefined, page, pageSize: PAGE_SIZE })
      .then((r) => { if (alive) setResult({ key: listKey, data: r }); })
      .catch(() => { if (alive) setResult({ key: listKey, data: null }); });
    return () => { alive = false; };
  }, [listKey, category, q, page]);
  const loading = result?.key !== listKey;
  const data = loading ? null : result?.data ?? null;
  const error = !loading && !data;

  const goPage = (p: number) => {
    updateParams({ page: p > 1 ? String(p) : null });
    const top = gridRef.current?.getBoundingClientRect().top;
    if (top !== undefined) window.scrollTo({ top: window.scrollY + top - 140, behavior: "smooth" });
  };

  // Trang 1 không có bộ lọc: bỏ bài đã hiện ở khối "Nổi bật" để tránh lặp.
  const featuredIds = new Set(showFeatured ? featured.map((f) => f.id) : []);
  const gridItems = (data?.items ?? []).filter((p) => !featuredIds.has(p.id));
  const hideGrid = showFeatured && !loading && gridItems.length === 0 && (data?.totalPages ?? 0) <= 1 && featured.length > 0;
  const filtered = !!(category || q);

  const title = category ? `${category} | ${SITE}` : q ? `Tìm "${q}" | ${SITE}` : `${SITE} | Tư vấn chọn laptop & tin công nghệ`;
  const description = category
    ? `Bài viết chuyên mục ${category} trên blog E-LaptopShop: kinh nghiệm, hướng dẫn và tin tức về laptop.`
    : TAGLINE;

  return (
    <div className="mx-auto max-w-screen-2xl px-4 py-10 md:px-8 md:py-12">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta property="og:type" content="website" />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
      </Helmet>

      <SectionTitle label="Tin tức & tư vấn" title="Blog E-LaptopShop" image="popout/study">
        <p>{TAGLINE}</p>
      </SectionTitle>

      {/* ── Featured ── */}
      {showFeatured && (featuredLoading || featured.length > 0) && (
        <section aria-labelledby="featured-title" className="mb-12">
          <h2 id="featured-title" className="shop-heading mb-5 font-be-vietnam text-xl font-extrabold text-gray-900 dark:text-white md:text-2xl">
            Bài viết nổi bật
          </h2>
          {featuredLoading ? (
            <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr] lg:grid-rows-2">
              <div className="min-h-[360px] animate-pulse rounded-3xl bg-gray-100 dark:bg-gray-800 lg:row-span-2 lg:min-h-[480px]" />
              <div className="h-40 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800 lg:h-auto" />
              <div className="h-40 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800 lg:h-auto" />
            </div>
          ) : (
            <div className={cn("grid gap-4", featured.length > 1 && "lg:grid-cols-[1.6fr_1fr] lg:grid-rows-2")}>
              <FeaturedLarge post={featured[0]} />
              {featured.length > 1 && (
                <div className="grid gap-4 sm:grid-cols-2 lg:contents">
                  {featured.slice(1).map((p) => <FeaturedSmall key={p.id} post={p} />)}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ── Filters ── */}
      <div ref={gridRef} className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 no-scrollbar lg:mx-0 lg:flex-wrap lg:px-0" role="tablist" aria-label="Chuyên mục">
          <button type="button" role="tab" aria-selected={!category} onClick={() => updateParams({ category: null })}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-theme-sm font-semibold transition",
              !category
                ? "border-brand-500 bg-brand-500 text-white"
                : "border-gray-200 bg-white text-gray-700 hover:border-brand-300 hover:text-brand-600 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-300",
            )}>
            Tất cả
          </button>
          {categories.map((c) => {
            const active = category === c.category;
            return (
              <button key={c.category} type="button" role="tab" aria-selected={active}
                onClick={() => updateParams({ category: active ? null : c.category })}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-theme-sm font-semibold transition",
                  active
                    ? "border-brand-500 bg-brand-500 text-white"
                    : "border-gray-200 bg-white text-gray-700 hover:border-brand-300 hover:text-brand-600 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-300",
                )}>
                {c.category} <span className="opacity-70">{c.count}</span>
              </button>
            );
          })}
        </div>
        <div className="relative w-full shrink-0 lg:w-80">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm bài viết…" aria-label="Tìm bài viết"
            className="h-11 w-full rounded-xl border border-gray-200 bg-white pl-10 pr-10 text-theme-sm text-gray-800 placeholder:text-gray-400 transition focus:border-brand-400 focus:outline-none focus:ring-3 focus:ring-brand-500/15 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200 [&::-webkit-search-cancel-button]:hidden" />
          {searchInput && (
            <button type="button" onClick={() => setSearchInput("")} aria-label="Xóa tìm kiếm"
              className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-white/10">
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* ── Grid ── */}
      {!hideGrid && (
        <section className="mt-8" aria-labelledby="latest-title" aria-busy={loading}>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <h2 id="latest-title" className="shop-heading font-be-vietnam text-xl font-extrabold text-gray-900 dark:text-white md:text-2xl">
              {category || (q ? "Kết quả tìm kiếm" : "Bài viết mới nhất")}
            </h2>
            {data && !loading && filtered && (
              <p className="text-theme-sm text-gray-500 dark:text-gray-400">
                {data.totalCount.toLocaleString("vi-VN")} bài viết{q && <> cho “<b className="text-gray-700 dark:text-gray-200">{q}</b>”</>}
              </p>
            )}
          </div>

          {loading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} />)}
            </div>
          ) : error ? (
            <div className="rounded-3xl border border-gray-200 bg-white px-6 py-16 text-center dark:border-gray-800 dark:bg-white/[0.03]">
              <Newspaper size={40} className="mx-auto text-gray-300 dark:text-gray-600" />
              <p className="mt-3 font-semibold text-gray-800 dark:text-white">Không tải được bài viết</p>
              <p className="mt-1 text-theme-sm text-gray-500 dark:text-gray-400">Vui lòng kiểm tra kết nối và thử lại.</p>
              <button type="button" onClick={() => setReloadKey((k) => k + 1)}
                className="mt-5 inline-flex h-10 items-center rounded-xl bg-brand-500 px-5 text-theme-sm font-semibold text-white hover:bg-brand-600">
                Thử lại
              </button>
            </div>
          ) : gridItems.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center dark:border-gray-700 dark:bg-white/[0.02]">
              <BookOpen size={44} className="mx-auto text-gray-300 dark:text-gray-600" />
              <p className="mt-4 font-be-vietnam text-lg font-bold text-gray-800 dark:text-white">
                {filtered ? "Không tìm thấy bài viết phù hợp" : "Blog đang được chuẩn bị"}
              </p>
              <p className="mx-auto mt-1 max-w-md text-theme-sm text-gray-500 dark:text-gray-400">
                {filtered
                  ? "Thử từ khóa khác hoặc xem tất cả chuyên mục."
                  : "Những bài tư vấn chọn laptop đầu tiên sẽ sớm xuất hiện. Trong lúc chờ, bạn có thể xem các mẫu laptop mới nhất."}
              </p>
              {filtered ? (
                <button type="button" onClick={() => { setSearchInput(""); setParams(new URLSearchParams()); }}
                  className="mt-5 inline-flex h-10 items-center rounded-xl bg-brand-500 px-5 text-theme-sm font-semibold text-white hover:bg-brand-600">
                  Xem tất cả bài viết
                </button>
              ) : (
                <Link to="/products" className="shop-action mt-5">Xem sản phẩm <ArrowRight size={18} /></Link>
              )}
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {gridItems.map((p) => <PostCard key={p.id} post={p} />)}
            </div>
          )}

          {!loading && !error && data && <Pagination page={data.pageNumber} totalPages={data.totalPages} onChange={goPage} />}
        </section>
      )}
    </div>
  );
}
