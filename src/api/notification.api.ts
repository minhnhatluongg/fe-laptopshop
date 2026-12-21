import { apiClient, API_V1, unwrap } from "./client";
import type { ApiResponse, NotificationList, SendNotificationRequest } from "./types";

const BASE = `${API_V1}/notifications`;

export const notificationApi = {
  // Customer
  getMine: (params: { page?: number; pageSize?: number; unreadOnly?: boolean } = {}) =>
    unwrap(apiClient.get<ApiResponse<NotificationList>>(BASE, { params })),

  unreadCount: () =>
    unwrap(apiClient.get<ApiResponse<number>>(`${BASE}/unread-count`)),

  markRead: (id: number) =>
    unwrap(apiClient.put<ApiResponse<unknown>>(`${BASE}/${id}/read`)),

  markAllRead: () =>
    unwrap(apiClient.put<ApiResponse<unknown>>(`${BASE}/read-all`)),

  // Admin
  send: (body: SendNotificationRequest) =>
    unwrap(apiClient.post<ApiResponse<{ sent: number }>>(`${BASE}/send`, body)),
};
