import { useEffect, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { catalogApi, type CatalogFilters, type CatalogItem } from "@/api/catalog.api";
import type { PagedResult } from "@/api/types";
import { CatalogCards, useGroups } from "./Catalog";

export default function CatalogPage() {
  const [params] = useSearchParams();
  const { group = params.get("group") || "all" } = useParams();
  if (params.get("cart") === "1") return <Navigate replace to="/cart" />;
  if (params.has("item")) {
    const next = new URLSearchParams(params);
    next.delete("item");
    return <Navigate replace to={{ search: next.toString() }} />;
  }
  return <Listing key={group} group={group} />;
}

function Listing({ group }: { group: string }) {
  const groups = useGroups();
  const [params, setParams] = useSearchParams();
  const query = (params.get("search") || params.get("q") || "").trim();
  const page = Math.max(1, Number.parseInt(params.get("page") || "", 10) || 1);
  const sort = params.get("sort");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<CatalogFilters>();
  const [result, setResult] = useState<PagedResult<CatalogItem>>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (group === "all") return;
    const controller = new AbortController();
    catalogApi.filters(group, controller.signal).then(setFilters).catch(() => {});
    return () => controller.abort();
  }, [group]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const request = new URLSearchParams({ group, isActive: "true", pageNumber: String(page), pageSize: "12" });
    if (query) request.set("search", query);
    if (sort === "price" || sort === "sale") {
      request.set("sortBy", sort === "price" ? "finalPrice" : "discount");
      request.set("isAscending", String(sort === "price"));
    }
    for (const key of ["finalPriceMin", "finalPriceMax", "brandId", "inStock", "onSale", "attr"]) {
      for (const value of params.getAll(key)) if (value) request.append(key, value);
    }
    setResult(undefined);
    setError(false);
    catalogApi.products(request, signal).then(data => {
      if (!signal.aborted) setResult(data);
    }).catch(() => { if (!signal.aborted) setError(true); });
    return () => controller.abort();
  }, [group, page, query, sort, params, retry]);

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.delete("page");
    if (value) next.set(key, value); else next.delete(key);
    setParams(next);
  }

  const title = group === "all" ? "Tất cả sản phẩm" : groups.find(g => g.code === group)?.name ?? "Sản phẩm";
  const search = query ? "?search=" + encodeURIComponent(query) : "";
  return <div className="retail-wrap gear-page">
    <nav><Link to="/">Trang chủ</Link> / <Link to="/gear/all">Sản phẩm</Link></nav>
    <h1>{query ? "Kết quả cho “" + query + "”" : title}</h1>
    <p role="status">{error ? "Không tải được sản phẩm." : !result ? "Đang tải sản phẩm…" :
      result.totalCount ? result.totalCount + " sản phẩm" : "Chưa tìm thấy sản phẩm phù hợp."}</p>
    <nav className="gear-nav" aria-label="Nhóm sản phẩm">
      {[{ code: "all", name: "Tất cả" }, ...groups].map(g =>
        <Link key={g.code} aria-current={group === g.code ? "page" : undefined}
          to={"/gear/" + encodeURIComponent(g.code) + search}>{g.name}</Link>)}
      <button aria-pressed={sort === "price"} onClick={() => update("sort", sort === "price" ? "" : "price")}>Giá thấp trước</button>
      <button aria-pressed={sort === "sale"} onClick={() => update("sort", sort === "sale" ? "" : "sale")}>Giảm nhiều nhất</button>
    </nav>
    <button type="button" className="gear-filter-toggle" aria-expanded={filtersOpen} aria-controls="gear-filters"
      onClick={() => setFiltersOpen(!filtersOpen)}>{filtersOpen ? "Ẩn bộ lọc" : "Bộ lọc sản phẩm"}</button>
    <form key={params.toString()} id="gear-filters" className="gear-filters" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const next = new URLSearchParams();
      if (sort) next.set("sort", sort);
      if (query) next.set("search", query);
      for (const [key,value] of data) if (value) next.append(key, String(value));
      setParams(next);
      setFiltersOpen(false);
    }}>
      <input type="number" min="0" name="finalPriceMin" aria-label="Giá từ" placeholder="Giá từ (₫)" defaultValue={params.get("finalPriceMin") ?? ""} />
      <input type="number" min="0" name="finalPriceMax" aria-label="Giá đến" placeholder="Giá đến (₫)" defaultValue={params.get("finalPriceMax") ?? ""} />
      {!!filters?.brands.length && <select name="brandId" aria-label="Thương hiệu" defaultValue={params.get("brandId") ?? ""}>
        <option value="">Thương hiệu</option>
        {filters.brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>}
      {filters?.attributes.filter(a => a.options.length).map(a =>
        <select key={a.code} name="attr" aria-label={a.name} defaultValue={params.getAll("attr").find(v => v.startsWith(a.code + ":")) ?? ""}>
          <option value="">{a.name}</option>
          {a.options.map(o => <option key={o.key} value={a.code + ":" + o.key}>{o.value}</option>)}
        </select>)}
      <label><input type="checkbox" name="inStock" value="true" defaultChecked={params.get("inStock") === "true"} /> Còn hàng</label>
      <label><input type="checkbox" name="onSale" value="true" defaultChecked={params.get("onSale") === "true"} /> Đang giảm giá</label>
      <button type="submit">Lọc</button>
      <button type="button" onClick={() => setParams(query ? { search: query } : {})}>Xóa lọc</button>
    </form>
    {error && <button onClick={() => setRetry(n => n + 1)}>Thử lại</button>}
    {result && <CatalogCards items={result.items} />}
    {result && (page > 1 || result.totalPages > 1) && <nav className="gear-pagination" aria-label="Phân trang">
      <button disabled={page <= 1} onClick={() => update("page", String(page - 1))}>Trang trước</button>
      {page} / {result.totalPages}
      <button disabled={page >= result.totalPages} onClick={() => update("page", String(page + 1))}>Trang sau</button>
    </nav>}
  </div>;
}
