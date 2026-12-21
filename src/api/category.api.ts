import { apiClient, API_V1, unwrap } from "./client";
import type {
  ApiResponse,
  Category,
  CreateCategoryRequest,
  PagedResult,
  PaginationQuery,
  UpdateCategoryRequest,
} from "./types";

const BASE = `${API_V1}/categories`;

/**
 * Body mà backend thực sự nhận (CategoryCreateRequestDto / CategoryUpdateRequestDto):
 * chỉ có name, description (và slug khi sửa), bọc trong `requestDto`.
 */
export type CategoryCreateBody = Pick<CreateCategoryRequest, "description"> & { name: string };
export type CategoryUpdateBody = Pick<UpdateCategoryRequest, "id" | "description"> & {
  name: string;
  slug: string;
};

export interface CategoryListQuery {
  pageNumber?: number;
  pageSize?: number;
  /** Lọc theo tên (LIKE). */
  name?: string;
}

export const categoryApi = {
  // Public
  getAll: (query: PaginationQuery = {}) =>
    unwrap(
      apiClient.get<ApiResponse<PagedResult<Category>>>(BASE, { params: query }),
    ),

  /**
   * Danh sách cho trang quản trị. GetAllCategoriesQuery của backend đọc phân trang/lọc từ
   * thuộc tính lồng `QueryParams` nên gửi kèm cả khoá `QueryParams.*` (khoá phẳng giữ lại cho tương thích).
   */
  list: ({ pageNumber = 1, pageSize = 50, name }: CategoryListQuery = {}) =>
    unwrap(
      apiClient.get<ApiResponse<PagedResult<Category>>>(BASE, {
        params: {
          pageNumber,
          pageSize,
          "QueryParams.PageNumber": pageNumber,
          "QueryParams.PageSize": pageSize,
          ...(name ? { "QueryParams.Name": name } : {}),
        },
      }),
    ),

  getById: (id: number) =>
    unwrap(apiClient.get<ApiResponse<Category>>(`${BASE}/${id}`)),

  // Admin — CreateCategoryCommand / UpdateCategoryCommand nhận { requestDto: {...} }
  create: ({ name, description }: CategoryCreateBody) =>
    unwrap(
      apiClient.post<ApiResponse<Category>>(BASE, {
        requestDto: { name, description: description ?? null },
      }),
    ),

  update: ({ id, name, description, slug }: CategoryUpdateBody) =>
    unwrap(
      apiClient.put<ApiResponse<Category>>(`${BASE}/${id}`, {
        id,
        requestDto: { id, name, description: description ?? null, slug },
      }),
    ),

  /** Trả về false nếu không tìm thấy danh mục. */
  delete: (id: number) =>
    unwrap(apiClient.delete<ApiResponse<boolean>>(`${BASE}/${id}`)),
};
