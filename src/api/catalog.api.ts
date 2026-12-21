import { API_V1, apiClient, unwrap } from "./client";
import type { ApiResponse, PagedResult } from "./types";
import type { BannerDto } from "./banner.api";

export interface CatalogGroup {
  code: string;
  name: string;
  displayOrder: number;
  productCount: number;
}

export interface CatalogItem {
  id: number;
  slug: string;
  name: string;
  groupCode?: string | null;
  imageUrl?: string | null;
  mainImageUrl?: string | null;
  listPrice: number;
  finalPrice: number;
  discountPercent: number;
  isAvailable: boolean;
  priceFrom?: boolean;
  specSummary?: string[];
  sku?: string | null;
}

type HomeSection = {
  title: string;
  source: string;
  items: { product: CatalogItem }[];
};
export interface CatalogHome {
  banners: BannerDto[];
  groups: { group: CatalogGroup; products: CatalogItem[] }[];
  featured: HomeSection;
  onSale: HomeSection;
  bestSellers: HomeSection;
}

export type SearchResults = {
  items: CatalogItem[];
  groups: { code: string; name: string; count: number }[];
};

export type CatalogFilters = {
  price: { min?: number; max?: number };
  brands: { id: number; name: string }[];
  attributes: { code: string; name: string; options: { key: string; value: string }[] }[];
};

function get<T>(path: string, params?: URLSearchParams | Record<string, string | number>, signal?: AbortSignal) {
  return unwrap(apiClient.get<ApiResponse<T>>(API_V1 + path, { params, signal }));
}

export const catalogApi = {
  groups: () => get<CatalogGroup[]>("/Catalog/groups"),
  home: () => get<CatalogHome>("/Catalog/home", { days: 30, limit: 8 }),
  quick: (q: string, signal: AbortSignal) =>
    get<SearchResults>("/Catalog/search/quick", { q, limit: 8 }, signal),
  filters: (group: string, signal: AbortSignal) =>
    get<CatalogFilters>("/Catalog/filters", { group }, signal),
  products: (params: URLSearchParams, signal: AbortSignal) =>
    get<PagedResult<CatalogItem>>("/Products/GetAllProducts", params, signal),
};
