import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { notificationApi } from "@/api/notification.api";
import { useAuth } from "@/context/AuthContext";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import type { Notification } from "@/api/types";
import { cn } from "@/utils/cn";

const POLL_MS = 45_000;

// Icon theo loại thông báo (line-icon, đồng bộ toàn app)
const TYPE_ICON: Record<string, string> = {
  LoyaltyTierUp: "M12 2 9 9l-7 .5 5.5 4.5L6 21l6-3.5L18 21l-1.5-7L22 9.5 15 9z", // sao/thăng hạng
  LoyaltyPoints: "M12 2 9 9l-7 .5 5.5 4.5L6 21l6-3.5L18 21l-1.5-7L22 9.5 15 9z",
  ADMIN: "M3 11l18-5v12L3 14v-3z|M11.6 16.8a3 3 0 1 1-5.8-1.6", // loa thông báo
  Order: "M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z|M3 6h18|M16 10a4 4 0 0 1-8 0",
  default: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9|M13.7 21a2 2 0 0 1-3.4 0",
};

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  const diff = Math.max(0, Date.now() - then);
  const m = Math.floor(diff / 60000);
  if (m < 1) return "Vừa xong";
  if (m < 60) return `${m} phút trước`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} giờ trước`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} ngày trước`;
  return new Date(iso).toLocaleDateString("vi-VN");
}

export function NotificationBell() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen]       = useState(false);
  const [unread, setUnread]   = useState(0);
  const [items, setItems]     = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Notification | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const refreshCount = useCallback(async () => {
    try { setUnread(await notificationApi.unreadCount()); } catch { /* silent */ }
  }, []);

  // Poll unread count khi đã đăng nhập
  useEffect(() => {
    if (!isAuthenticated) { setUnread(0); setItems([]); return; }
    void refreshCount();
    const id = setInterval(() => void refreshCount(), POLL_MS);
    return () => clearInterval(id);
  }, [isAuthenticated, refreshCount]);

  // Outside click
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await notificationApi.getMine({ page: 1, pageSize: 10 });
      setItems(res.items);
      setUnread(res.unread);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, []);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) void loadList();
  };

  const onItemClick = async (n: Notification) => {
    // Mở pop-up chi tiết để đọc rõ + đánh dấu đã đọc
    setSelected(n);
    setOpen(false);
    if (!n.isRead) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
      try { await notificationApi.markRead(n.id); } catch { void refreshCount(); }
    }
  };

  const markAll = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
    setUnread(0);
    try { await notificationApi.markAllRead(); } catch { void refreshCount(); }
  };

  if (!isAuthenticated) return null;

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={toggle}
        aria-label="Thông báo"
        className="relative flex h-11 w-11 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-error-500 px-1 text-[10px] font-bold leading-none text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[22rem] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-theme-xl dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <span className="font-outfit text-base font-semibold text-gray-900 dark:text-white">
              Thông báo {unread > 0 && <span className="ml-1 text-theme-xs font-normal text-gray-400">({unread} chưa đọc)</span>}
            </span>
            {unread > 0 && (
              <button type="button" onClick={() => void markAll()}
                className="text-theme-xs font-medium text-brand-500 hover:text-brand-600">
                Đánh dấu đã đọc
              </button>
            )}
          </div>

          {loading ? (
            <div className="space-y-2 p-3">
              {[1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />)}
            </div>
          ) : items.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400 dark:bg-gray-800">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" />
                </svg>
              </div>
              <p className="text-theme-sm text-gray-400">Chưa có thông báo nào</p>
            </div>
          ) : (
            <ul className="max-h-96 divide-y divide-gray-50 overflow-y-auto custom-scrollbar dark:divide-gray-800">
              {items.map((n) => {
                const iconPath = TYPE_ICON[n.type] ?? TYPE_ICON.default;
                const Inner = (
                  <div className="flex items-start gap-3 px-4 py-3">
                    <span className={cn(
                      "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                      n.isRead ? "bg-gray-100 text-gray-400 dark:bg-gray-800" : "bg-brand-50 text-brand-500 dark:bg-brand-500/15 dark:text-brand-400",
                    )}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                        {iconPath.split("|").map((d, i) => <path key={i} d={d} />)}
                      </svg>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-theme-sm leading-snug", n.isRead ? "font-medium text-gray-600 dark:text-gray-400" : "font-semibold text-gray-900 dark:text-white")}>
                        {n.title}
                      </p>
                      {n.body && <p className="mt-0.5 line-clamp-2 text-theme-xs text-gray-500 dark:text-gray-400">{n.body}</p>}
                      <p className="mt-1 text-[11px] text-gray-400">{timeAgo(n.createdAt)}</p>
                    </div>
                    {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />}
                  </div>
                );
                return (
                  <li key={n.id}>
                    <button type="button" onClick={() => void onItemClick(n)}
                      className="block w-full text-left transition-colors hover:bg-gray-50 dark:hover:bg-white/5">
                      {Inner}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="border-t border-gray-100 px-4 py-2.5 text-center dark:border-gray-800">
            <Link to="/account" onClick={() => setOpen(false)}
              className="text-theme-xs font-medium text-gray-500 hover:text-brand-500">
              Xem trong tài khoản
            </Link>
          </div>
        </div>
      )}

      {/* Pop-up chi tiết thông báo */}
      <Modal open={selected !== null} onClose={() => setSelected(null)} size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setSelected(null)}>Đóng</Button>
            {selected?.url && (
              <Button onClick={() => { const u = selected.url!; setSelected(null); navigate(u); }}>
                Xem chi tiết
              </Button>
            )}
          </>
        }>
        {selected && (
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-500 dark:bg-brand-500/15 dark:text-brand-400">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                {(TYPE_ICON[selected.type] ?? TYPE_ICON.default).split("|").map((d, i) => <path key={i} d={d} />)}
              </svg>
            </div>
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">{selected.title}</h3>
            {selected.body && (
              <p className="mt-2 whitespace-pre-line text-left text-theme-sm leading-relaxed text-gray-600 dark:text-gray-400">
                {selected.body}
              </p>
            )}
            <p className="mt-3 text-theme-xs text-gray-400">{timeAgo(selected.createdAt)}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
