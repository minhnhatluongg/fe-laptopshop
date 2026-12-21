import { apiClient, API_V1, unwrap } from "./client";
import type { ApiResponse, PagedResult } from "./types";
import { getApiErrorMessage } from "@/utils/apiError";

// =============================================================
// Blog / Posts — mirrors E_LaptopShop.Application.DTOs.PostDtos
// =============================================================

export type PostStatus = "DRAFT" | "PENDING" | "PUBLISHED" | "HIDDEN";

export interface PostListItem {
  id: number;
  title: string;
  slug: string;
  excerpt?: string | null;
  coverImageUrl?: string | null;
  category?: string | null;
  isFeatured: boolean;
  status: PostStatus;
  authorUserId?: number | null;
  authorName?: string | null;
  authorAvatarUrl?: string | null;
  /** UTC ISO. Có thể ở tương lai khi bài được hẹn giờ đăng. */
  publishedAt?: string | null;
  viewCount: number;
  readingMinutes: number;
  createdAt: string;
  updatedAt?: string | null;
}

export interface PostDetail extends PostListItem {
  /** HTML đã được server làm sạch (sanitize). */
  content?: string | null;
  related: PostListItem[];
}

export interface PostPublicQuery {
  search?: string;
  category?: string;
  featured?: boolean;
  page?: number;
  pageSize?: number;
}

export interface PostAdminQuery extends PostPublicQuery {
  /** Bỏ trống hoặc "all" = tất cả trạng thái. */
  status?: PostStatus | "all";
  mine?: boolean;
}

export interface UpsertPostRequest {
  title: string;
  /** Để trống → server sinh từ tiêu đề. */
  slug?: string | null;
  /** Để trống → server tự trích từ nội dung. */
  excerpt?: string | null;
  content?: string | null;
  coverImageUrl?: string | null;
  category?: string | null;
  isFeatured: boolean;
}

export interface ChangePostStatusRequest {
  status: PostStatus;
  /** Hẹn giờ đăng (UTC ISO). Bỏ trống = đăng ngay. */
  publishAt?: string | null;
}

export interface PostCategoryCount {
  category: string;
  count: number;
}

const BASE = `${API_V1}/posts`;

/**
 * Backend lưu UTC nhưng trả DateTime không kèm "Z" → trình duyệt sẽ hiểu nhầm là giờ địa phương.
 * Chuẩn hoá ngay tại tầng API để mọi trang hiển thị/so sánh giờ đúng.
 */
export function asUtcIso<T extends string | null | undefined>(value: T): T {
  if (!value) return value;
  return (/([zZ]|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`) as T;
}

function normalizeItem<T extends PostListItem>(p: T): T {
  return {
    ...p,
    publishedAt: asUtcIso(p.publishedAt),
    createdAt: asUtcIso(p.createdAt),
    updatedAt: asUtcIso(p.updatedAt),
  };
}

const normalizeDetail = (d: PostDetail): PostDetail => ({
  ...normalizeItem(d),
  related: (d.related ?? []).map(normalizeItem),
});

const normalizePage = (r: PagedResult<PostListItem>): PagedResult<PostListItem> => ({
  ...r,
  items: (r.items ?? []).map(normalizeItem),
});

/** Bỏ các tham số rỗng để query string gọn. */
function clean<T extends object>(q: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(q) as [keyof T, T[keyof T]][]) {
    if (v === undefined || v === null || v === "") continue;
    out[k] = v;
  }
  return out;
}

export const postApi = {
  // ── Công khai ──
  list: (q: PostPublicQuery = {}) =>
    unwrap(apiClient.get<ApiResponse<PagedResult<PostListItem>>>(BASE, { params: clean(q) })).then(normalizePage),

  categories: () =>
    unwrap(apiClient.get<ApiResponse<PostCategoryCount[]>>(`${BASE}/categories`)),

  /** Tăng lượt xem; trả kèm `related`. */
  getBySlug: (slug: string) =>
    unwrap(apiClient.get<ApiResponse<PostDetail>>(`${BASE}/slug/${encodeURIComponent(slug)}`)).then(normalizeDetail),

  // ── Quản trị ──
  adminList: (q: PostAdminQuery = {}) =>
    unwrap(
      apiClient.get<ApiResponse<PagedResult<PostListItem>>>(`${BASE}/admin`, {
        params: clean({ ...q, mine: q.mine || undefined }),
      }),
    ).then(normalizePage),

  adminGet: (id: number) =>
    unwrap(apiClient.get<ApiResponse<PostDetail>>(`${BASE}/admin/${id}`)).then(normalizeDetail),

  create: (body: UpsertPostRequest) =>
    unwrap(apiClient.post<ApiResponse<PostDetail>>(`${BASE}/admin`, body)).then(normalizeDetail),

  update: (id: number, body: UpsertPostRequest) =>
    unwrap(apiClient.put<ApiResponse<PostDetail>>(`${BASE}/admin/${id}`, body)).then(normalizeDetail),

  /** `publishAt` gửi dạng UTC ISO (có "Z"). */
  changeStatus: (id: number, body: ChangePostStatusRequest) =>
    unwrap(apiClient.post<ApiResponse<PostDetail>>(`${BASE}/admin/${id}/status`, body)).then(normalizeDetail),

  remove: (id: number) =>
    unwrap(apiClient.delete<ApiResponse<null>>(`${BASE}/admin/${id}`)),
};

// =============================================================
// Hằng số & helper dùng chung cho trang blog
// =============================================================

export const POST_STATUS_META: Record<
  PostStatus,
  { label: string; color: "light" | "warning" | "success" | "error" }
> = {
  DRAFT: { label: "Nháp", color: "light" },
  PENDING: { label: "Chờ duyệt", color: "warning" },
  PUBLISHED: { label: "Đã đăng", color: "success" },
  HIDDEN: { label: "Đã gỡ", color: "error" },
};

export const POST_CATEGORY_SUGGESTIONS = [
  "Giới thiệu",
  "Tư vấn chọn máy",
  "Tin công nghệ",
  "Khuyến mãi",
  "Hướng dẫn",
] as const;

/** Giới hạn do server kiểm tra. */
export const POST_LIMITS = {
  titleMin: 5,
  titleMax: 200,
  excerptMax: 500,
  categoryMax: 50,
  coverMax: 500,
  /** Số ký tự văn bản tối thiểu để gửi duyệt / đăng. */
  publishMinChars: 100,
} as const;

/** Slug giống server: bỏ dấu tiếng Việt, đ→d, chỉ giữ a-z 0-9 và "-". */
export function toSlug(text: string): string {
  const s = text
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\- ]/g, "")
    .replace(/ /g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return s.length > 200 ? s.slice(0, 200).replace(/-+$/, "") : s;
}

/** Văn bản thuần từ HTML (giải mã entity, gộp khoảng trắng). */
export function htmlToPlainText(html?: string | null): string {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html.replace(/<[^>]+>/g, " $& "), "text/html");
  return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
}

export function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

/** ~200 từ/phút, tối thiểu 1 phút (khớp server). */
export function readingMinutesOf(words: number): number {
  return Math.max(1, Math.round(words / 200));
}

/** Bài đã đăng nhưng giờ đăng ở tương lai → đang hẹn giờ. */
export function isScheduled(p: Pick<PostListItem, "status" | "publishedAt">): boolean {
  return p.status === "PUBLISHED" && !!p.publishedAt && new Date(p.publishedAt).getTime() > Date.now();
}

/** Bài đang hiển thị trên web (đã đăng và đã tới giờ). */
export function isLive(p: Pick<PostListItem, "status" | "publishedAt">): boolean {
  return p.status === "PUBLISHED" && !!p.publishedAt && new Date(p.publishedAt).getTime() <= Date.now();
}

/**
 * Ảnh trong nội dung có thể là đường dẫn tương đối của server ("/uploads/...").
 * Trang công khai chạy ở domain khác API nên cần đổi sang URL tuyệt đối.
 */
export function resolveContentImages(html: string, resolve: (path: string) => string): string {
  return html.replace(
    /(<img\b[^>]*?\bsrc=)(["'])(\/(?!\/)[^"']*)\2/gi,
    (_m, pre: string, q: string, path: string) => `${pre}${q}${resolve(path)}${q}`,
  );
}

// =============================================================
// Quyền thao tác — phản chiếu PostService (server vẫn kiểm tra lại)
// =============================================================

export interface PostRights {
  canManage: boolean;
  canPublish: boolean;
  userId: number | null;
}

export interface PostAllowedActions {
  isOwner: boolean;
  edit: boolean;
  /** DRAFT/HIDDEN → PENDING (người viết không có quyền đăng). */
  submit: boolean;
  /** Người viết rút bài đang chờ duyệt về nháp. */
  withdraw: boolean;
  /** → PUBLISHED (đăng ngay hoặc hẹn giờ). */
  publish: boolean;
  /** PUBLISHED → HIDDEN. */
  hide: boolean;
  /** Người duyệt trả bài về nháp. */
  toDraft: boolean;
  delete: boolean;
}

export function getPostActions(
  post: Pick<PostListItem, "status" | "authorUserId">,
  { canManage, canPublish, userId }: PostRights,
): PostAllowedActions {
  const isOwner = userId != null && post.authorUserId === userId;
  const s = post.status;
  const any = canManage || canPublish;
  return {
    isOwner,
    edit: canPublish || (any && isOwner && s !== "PUBLISHED"),
    submit: !canPublish && any && isOwner && (s === "DRAFT" || s === "HIDDEN"),
    withdraw: !canPublish && any && isOwner && s === "PENDING",
    publish: canPublish && s !== "PUBLISHED",
    hide: canPublish && s === "PUBLISHED",
    toDraft: canPublish && s !== "DRAFT",
    delete: canPublish || (any && isOwner && s === "DRAFT"),
  };
}

/** Thông điệp lỗi thân thiện, có xử lý riêng 403 / 404. */
export function postErrorMessage(err: unknown): string {
  const status = (err as { response?: { status?: number } })?.response?.status;
  if (status === 403)
    return getApiErrorMessage(err, "Bạn không có quyền thực hiện thao tác này.");
  if (status === 404) return getApiErrorMessage(err, "Không tìm thấy bài viết.");
  return getApiErrorMessage(err);
}

/** Đổi giá trị <input type="datetime-local"> (giờ địa phương) sang UTC ISO. */
export function localInputToUtcIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Giá trị mặc định cho <input type="datetime-local">: giờ địa phương, làm tròn phút. */
export function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
