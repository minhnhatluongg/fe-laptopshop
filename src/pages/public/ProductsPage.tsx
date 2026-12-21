import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { brandApi } from "@/api/brand.api";
import { categoryApi } from "@/api/category.api";
import { productApi } from "@/api/product.api";
import type { Brand, Category, Product, ProductFilter } from "@/api/types";
import { ArrowDownUp, ArrowRight, ArrowUpRight, BadgePercent, BriefcaseBusiness, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Rows3, Search, Gamepad2, GraduationCap, Grid2X2, Laptop, LayoutGrid, List, Palette, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { Comparison, LaptopCard } from "./RetailShelf";
import { useShopping } from "./useShopping";

const budgets = [
  { value: "20", label: "Dưới 20 triệu", min: 0, max: 19999999 },
  { value: "30", label: "20 – 30 triệu", min: 20000000, max: 30000000 },
  { value: "more", label: "Trên 30 triệu", min: 30000001, max: undefined },
];
const PAGE_SIZES = [12, 24, 48];
const SORT_OPTIONS = [
  { value: "newest",        label: "Mới nhất",         sortBy: "createdAt",    asc: false },
  { value: "price-asc",     label: "Giá tăng dần",     sortBy: "price",        asc: true  },
  { value: "price-desc",    label: "Giá giảm dần",     sortBy: "price",        asc: false },
  { value: "discount",      label: "Khuyến mãi cao",   sortBy: "discount",     asc: false },
  { value: "name",          label: "Tên A→Z",           sortBy: "name",         asc: true  },
];

function useDebounce<T>(value: T, delay = 400): T {
  const [dv, setDv] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDv(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return dv;
}

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const preview = import.meta.env.DEV && searchParams.get("preview") === "images";

  const [demo, setDemo] = useState<typeof import("./homePreview")>();
  const [failed, setFailed] = useState(false);
  const budget = budgets.find(b => b.value === searchParams.get("budget"));
  const saleOnly = searchParams.get("sale") === "1";
  const [brands, setBrands]         = useState<Brand[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts]     = useState<Product[]>([]);
  const [total, setTotal]           = useState(0);
  const [loading, setLoading]       = useState(true);

  // Category links, toolbar actions and browser history share one set of filters.
  const search = searchParams.get("search") ?? "";
  const sort = searchParams.get("sort") ?? "newest";
  const brandSlug = searchParams.get("brand") ?? "";
  const catSlug = searchParams.get("category") ?? "";
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
  const pageSize = PAGE_SIZES.find(size => size === Number(searchParams.get("size"))) ?? PAGE_SIZES[0];

  function applyFilters(changes: Record<string, string>) {
    const next = new URLSearchParams(searchParams);
    if (!("view" in changes)) next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setSearchParams(next, { replace: true });
  }
  const setPage = (next: number) => {
    applyFilters({ page: next > 1 ? String(next) : "" });
    results.current?.scrollIntoView();
  };
  const clearFilters = () => applyFilters({ search: "", category: "", brand: "", sale: "", budget: "" });

  const debouncedSearch = useDebounce(search);

  // Resolve slug → id for API
  const brandId    = useMemo(
    () => brands.find((b) => b.slug === brandSlug)?.id,
    [brands, brandSlug],
  );
  const categoryId = useMemo(
    () => categories.find((c) => c.slug === catSlug)?.id,
    [categories, catSlug],
  );

  const sortOpt = SORT_OPTIONS.find((s) => s.value === sort) ?? SORT_OPTIONS[0];

  const filter = useMemo<ProductFilter>(
    () => ({
      pageNumber: page,
      pageSize,
      search: debouncedSearch || undefined,
      brandId,
      categoryId,
      minPrice: budget?.min,
      maxPrice: budget?.max,
      minDiscount: saleOnly ? 1 : undefined,
      isActive: true,
      sortBy:    sortOpt.sortBy,
      sortOrder: sortOpt.asc ? "asc" : "desc",
    }),
    [page, pageSize, debouncedSearch, brandId, categoryId, sortOpt, budget, saleOnly],
  );

  // Load options once
  useEffect(() => {
    if (preview) return;
    let active = true;
    Promise.allSettled([
      brandApi.getActive(),
      categoryApi.getAll({ pageSize: 100 }),
    ]).then(([b, c]) => {
      if (!active) return;
      if (b.status === "fulfilled") setBrands(b.value);
      if (c.status === "fulfilled") setCategories(c.value.items ?? []);
    });
    return () => { active = false; };
  }, [preview]);

  useEffect(() => {
    let current = true;
    async function load() {
      setLoading(true);
      setFailed(false);
      try {
        const result = preview ? null : await productApi.getAll(filter).catch(() => null);
        if (!current) return;
        if (import.meta.env.DEV && preview) {
          const demo = await import("./homePreview");
          if (!current) return;
          setDemo(demo);
          const data = demo.catalog(catSlug, brandSlug, debouncedSearch, sort, page, pageSize, budget?.min, budget?.max, saleOnly);
          setBrands(demo.brands);
          setCategories(demo.catalogCategories);
          setProducts(data.items);
          setTotal(data.totalCount);
        } else {
          setFailed(!result);
          setProducts(result?.items ?? []);
          setTotal(result?.totalCount ?? 0);
        }
      } finally {
        if (current) setLoading(false);
      }
    }
    void load();
    return () => { current = false; };
  }, [filter, preview, catSlug, brandSlug, debouncedSearch, sort, page, pageSize, budget, saleOnly]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  // API categories hiện chỉ trả {id, name, slug, description} — KHÔNG có parentId/isActive/displayOrder.
  // Phải robust với các field thiếu, nếu không filter sẽ rỗng và mục "Danh mục" chỉ còn nút "Tất cả".
  const displayCats = useMemo(() => {
    const hasHierarchy = categories.some((c) => c.parentId != null);
    // Có phân cấp → ưu tiên danh mục con; catalog phẳng → hiển thị tất cả.
    const list = hasHierarchy ? categories.filter((c) => c.parentId != null) : categories;
    // Chỉ loại mục đã tắt khi backend thực sự trả isActive === false (undefined vẫn giữ).
    return list
      .filter((c) => c.isActive !== false)
      .slice()
      .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  }, [categories]);


  const [draft, setDraft] = useState({ category: "", budget: "", brand: "", sale: "" });
  const [guide, setGuide] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const results = useRef<HTMLElement>(null);
  const listMode = searchParams.get("view") === "list";
  const itemUrl = (p: Product) => {
    if (!preview) return "/products/" + p.slug;
    const next = new URLSearchParams(searchParams);
    next.set("item", p.slug);
    return "?" + next;
  };
  const { controls, clear } = useShopping(preview, itemUrl);
  const brand = brands.find(b => b.slug === brandSlug);
  const category = categories.find(c => c.slug === catSlug);
  const filters = [
    { key: "category", label: category?.name || catSlug },
    { key: "brand", label: brand?.name || brandSlug },
    { key: "budget", label: budget?.label },
    { key: "search", label: search },
    { key: "sale", label: saleOnly ? "Đang giảm giá" : "" },
  ].filter(f => !!f.label);
  function showOptions(finder: boolean) {
    setGuide(finder);
    setDraft({ category: catSlug, budget: budget?.value || "", brand: finder ? "" : brandSlug, sale: !finder && saleOnly ? "1" : "" });
    dialog.current?.showModal();
  }
  return (
    <div className="retail-wrap shop-catalog">
      {demo && <demo.Offers />}
      <section className="finder-hero">
        <img src="/images/catalog/guide.webp" alt="" fetchPriority="high" />
        <div>
          <h1>Laptop <span>đúng gu.</span></h1>
          <p>Chọn theo nhu cầu, vừa tầm ngân sách.</p>
          <button className="ink-action" onClick={() => showOptions(true)}>
            <Sparkles size={17} /> Tìm máy phù hợp <ArrowUpRight size={17} />
          </button>
        </div>
      </section>

      <section className="catalog-main" ref={results} aria-label="Danh sách laptop">
        <header className="catalog-heading">
          <h2>Khám phá laptop</h2>
          <div className="use-tabs no-scrollbar" aria-label="Nhu cầu">
            <button aria-pressed={!catSlug} onClick={() => applyFilters({ category: "" })}><LayoutGrid />Tất cả</button>
            {displayCats.map(c => {
              const Icon = /gaming/.test(c.slug) ? Gamepad2 : /van-phong|office/.test(c.slug) ? BriefcaseBusiness :
                /do-hoa|studio/.test(c.slug) ? Palette : /hoc-tap/.test(c.slug) ? GraduationCap : Laptop;
              return <button aria-pressed={c.slug === catSlug} key={c.id} onClick={() => applyFilters({ category: c.slug })}>
                <Icon />{c.name.replace(/^laptop\s+/i, "")}
              </button>;
            })}
          </div>
        </header>
        <div className="catalog-toolbar">
          <button className="all-filters" onClick={() => showOptions(false)}>
            <SlidersHorizontal size={16} />Bộ lọc{filters.length ? " (" + filters.length + ")" : ""}
          </button>
          <Pick label="Thương hiệu" reset="Tất cả thương hiệu" value={brandSlug} change={brand => applyFilters({ brand })}
            options={brands.filter(b => b.slug).map(b => ({ label: b.name, value: b.slug! }))} />
          <Pick label="Giá niêm yết" reset="Tất cả mức giá" value={budget?.value || ""} change={budget => applyFilters({ budget })} options={budgets} />
          <button className="sale-switch" aria-pressed={saleOnly} onClick={() => applyFilters({ sale: saleOnly ? "" : "1" })}>
            <BadgePercent size={17} /> Đang giảm giá
          </button>
          <Pick label="Sắp xếp" value={sortOpt.value} change={sort => applyFilters({ sort })} options={SORT_OPTIONS} variant="sort" />
          <div className="layout-switch">
            <button aria-label="Dạng lưới" aria-pressed={!listMode} onClick={() => applyFilters({ view: "" })}><Grid2X2 /></button>
            <button aria-label="Dạng danh sách" aria-pressed={listMode} onClick={() => applyFilters({ view: "list" })}><List /></button>
          </div>
        </div>
        {!!filters.length && <div className="active-filters">
          {filters.map(f => <button key={f.key} onClick={() => applyFilters({ [f.key]: "" })}>{f.label}<X size={14} /></button>)}
          <button onClick={clearFilters}>Xóa tất cả</button>
        </div>}
        {loading ? <div className="catalog-grid" role="status" aria-label="Đang tải">
          {Array.from({ length: 4 }, (_, i) => <div className="catalog-skeleton" key={i} />)}
        </div> : products.length ? (
          <div className={"catalog-grid" + (listMode ? " is-list" : "")}>
            {products.map(product => <LaptopCard key={product.id} product={product} {...controls} />)}
          </div>
        ) : <div className="catalog-empty">
          <Laptop size={36} />
          <h3>{failed ? "Chưa tải được danh mục" : "Chưa có laptop phù hợp"}</h3>
          {failed ? <button onClick={() => window.location.reload()}>Tải lại</button> :
            filters.length ? <button onClick={clearFilters}>Xóa bộ lọc và xem tất cả</button> : <Link to="/contact">Nhận tư vấn</Link>}
        </div>}
        {total > 0 && !loading && (
          <div className="catalog-end">
            <Pick label="Hiển thị mỗi trang" variant="size" value={String(pageSize)}
              options={PAGE_SIZES.map(size => ({ value: String(size), label: size + " / trang" }))}
              change={size => {
                applyFilters({ size });
                results.current?.scrollIntoView();
              }} />
            {totalPages > 1 && (
              <nav aria-label="Phân trang" className="catalog-pages">
                <PaginationBtn label="Trang đầu" disabled={page <= 1} onClick={() => setPage(1)}><ChevronsLeft /></PaginationBtn>
                <PaginationBtn label="Trang trước" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft /></PaginationBtn>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const p = Math.max(1, Math.min(page - 2, totalPages - 4)) + i;
                  return (
                    <button key={p} type="button" aria-label={`Trang ${p}`}
                      aria-current={p === page ? "page" : undefined} onClick={() => setPage(p)}>
                      {p}
                    </button>
                  );
                })}
                <PaginationBtn label="Trang sau" disabled={page >= totalPages} onClick={() => setPage(page + 1)}><ChevronRight /></PaginationBtn>
                <PaginationBtn label="Trang cuối" disabled={page >= totalPages} onClick={() => setPage(totalPages)}><ChevronsRight /></PaginationBtn>
              </nav>
            )}
          </div>
        )}
      </section>
      {!!controls.selected.length && <Comparison {...controls} clear={clear} />}
      <dialog className="shop-sheet" ref={dialog} aria-label={guide ? "Tìm máy phù hợp" : "Bộ lọc"}
        onClick={e => { if (e.target === dialog.current) dialog.current?.close(); }}>
        <div>
          <form method="dialog"><h2>{guide ? "Tìm máy phù hợp" : "Bộ lọc"}</h2><button aria-label="Đóng"><X /></button></form>
          <fieldset>
            <legend>{guide ? "Bạn dùng laptop để làm gì?" : "Nhu cầu"}</legend>
            {displayCats.map(c => <button key={c.id} aria-pressed={draft.category === c.slug}
              onClick={() => setDraft({ ...draft, category: draft.category === c.slug ? "" : c.slug })}>{c.name}</button>)}
          </fieldset>
          <fieldset>
            <legend>{guide ? "Ngân sách của bạn" : "Khoảng giá"} <small>Giá niêm yết</small></legend>
            {budgets.map(b => <button key={b.value} aria-pressed={draft.budget === b.value}
              onClick={() => setDraft({ ...draft, budget: draft.budget === b.value ? "" : b.value })}>{b.label}</button>)}
          </fieldset>
          {!guide && <>
            <fieldset>
              <legend>Thương hiệu</legend>
              {brands.filter(b => b.slug).map(b => <button key={b.id} aria-pressed={draft.brand === b.slug}
                onClick={() => setDraft({ ...draft, brand: draft.brand === b.slug ? "" : b.slug! })}>{b.name}</button>)}
            </fieldset>
            <label className="discount-only"><input type="checkbox" checked={!!draft.sale}
              onChange={e => setDraft({ ...draft, sale: e.target.checked ? "1" : "" })} />Chỉ xem máy đang giảm giá</label>
          </>}
          <div className="sheet-actions">
            <button onClick={() => setDraft({ category: "", brand: "", budget: "", sale: "" })}>Đặt lại</button>
            <button className="ink-action" onClick={() => {
              applyFilters(guide ? { ...draft, search: "", sort: "price-asc" } : draft);
              dialog.current?.close();
              results.current?.scrollIntoView();
            }}>Xem kết quả <ArrowRight size={16} /></button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

function Pick({ label, value, change, options, variant = "filter", reset }: {
  label: string; value: string; change: (value: string) => void;
  options: { value: string; label: string }[]; variant?: "filter" | "sort" | "size"; reset?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const hovering = useRef(false);
  const searchable = options.length > 8;
  const items = reset ? [{ value: "", label: reset }, ...options] : options;
  const matches = items.filter(item => item.label.toLowerCase().includes(query.trim().toLowerCase()));
  const current = options.find(o => o.value === value)?.label ?? label;
  const activeId = matches[active] ? id + "-" + active : undefined;

  function expand() {
    hovering.current = false;
    setQuery("");
    setActive(Math.max(0, items.findIndex(item => item.value === value)));
    setOpen(true);
  }

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function select(next: string) {
    close();
    if (next !== value) change(next);
  }

  useLayoutEffect(() => {
    if (!open) return;
    const menu = panel.current!;
    const button = trigger.current!;
    function position() {
      const rect = button.getBoundingClientRect();
      if (!rect.width) return setOpen(false);
      const below = window.innerHeight - rect.bottom - 16;
      const above = rect.top - 88; // Reserve the sticky header.
      const up = below < menu.scrollHeight && above > below;
      menu.classList.toggle("opens-up", up);
      menu.style.maxHeight = Math.max(100, up ? above : below) + "px";
      const left = variant === "sort" ? rect.right - menu.offsetWidth : rect.left;
      menu.style.left = Math.max(12, Math.min(left, window.innerWidth - menu.offsetWidth - 12)) - rect.left + "px";
    }
    position();
    menu.querySelector<HTMLElement>("input, [role=listbox]")?.focus({ preventScroll: true });
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, [open, variant]);

  useLayoutEffect(() => {
    if (open && activeId && !hovering.current) {
      document.getElementById(activeId)?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [open, activeId, query]);

  return (
    <div className={`catalog-picker ${variant}-pick`}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button type="button" ref={trigger} className="shop-pick"
        aria-label={label + (current !== label ? ", " + current : "")}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined}
        onClick={() => open ? close() : expand()}
        onKeyDown={e => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); expand(); }
        }}>
        {variant === "sort" && <ArrowDownUp size={16} />}
        {variant === "size" && <Rows3 size={16} />}
        <span>{current}</span><ChevronDown size={15} />
      </button>
      {open && (
        <div ref={panel} className="pick-panel"
          onKeyDown={e => {
            hovering.current = false;
            if (e.key === "Escape") close();
            else if (e.key === "Enter" || (!searchable && e.key === " ")) {
              if (matches[active]) select(matches[active].value);
            } else if (e.key === "ArrowDown") setActive(Math.min(active + 1, Math.max(0, matches.length - 1)));
            else if (e.key === "ArrowUp") setActive(Math.max(active - 1, 0));
            else if (!searchable && e.key === "Home") setActive(0);
            else if (!searchable && e.key === "End") setActive(matches.length - 1);
            else return;
            e.preventDefault();
            e.stopPropagation();
          }}>
          {searchable && <label className="pick-search">
            <Search size={16} />
            <input role="combobox" aria-controls={id} aria-expanded="true" aria-activedescendant={activeId}
              aria-label="Tìm thương hiệu" placeholder="Tìm thương hiệu" autoComplete="off"
              value={query} onChange={e => { setQuery(e.target.value); setActive(0); }} />
          </label>}
          <div id={id} role="listbox" aria-label={label} tabIndex={searchable ? -1 : 0}
            aria-activedescendant={searchable ? undefined : activeId} className="pick-list"
            onMouseDown={e => e.preventDefault()}>
            {matches.map((item, i) => (
              <div key={item.value} id={id + "-" + i} role="option" aria-selected={item.value === value}
                data-active={active === i} onMouseMove={() => { hovering.current = true; setActive(i); }} onClick={() => select(item.value)}>
                {item.label}{item.value === value && <Check size={16} strokeWidth={2.5} />}
              </div>
            ))}
          </div>
          {!matches.length && <p role="status">Không tìm thấy thương hiệu</p>}
        </div>
      )}
    </div>
  );
}

function PaginationBtn({ label, disabled, onClick, children }: {
  label: string; disabled: boolean; onClick: () => void; children: React.ReactNode;
}) {
  return <button type="button" aria-label={label} disabled={disabled} onClick={onClick}>{children}</button>;
}
