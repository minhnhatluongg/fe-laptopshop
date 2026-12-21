import { useEffect, useMemo, useState } from "react";
import { notificationApi } from "@/api/notification.api";
import { userApi } from "@/api/user.api";
import { useToast } from "@/context/ToastContext";
import { getApiErrorMessage } from "@/utils/apiError";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, Input, Textarea } from "@/components/ui/Input";
import type { User } from "@/api/types";
import { cn } from "@/utils/cn";

export default function NotificationsPage() {
  const toast = useToast();

  const [mode, setMode]   = useState<"all" | "one">("all");
  const [users, setUsers] = useState<User[]>([]);
  const [userId, setUserId] = useState<number | "">("");
  const [search, setSearch] = useState("");

  const [title, setTitle] = useState("");
  const [body, setBody]   = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    userApi.getAll().then(setUsers).catch(() => setUsers([]));
  }, []);

  const filteredUsers = useMemo(() => {
    const s = search.trim().toLowerCase();
    const list = !s ? users : users.filter((u) =>
      (u.email ?? "").toLowerCase().includes(s) ||
      `${u.firstName ?? ""} ${u.lastName ?? ""}`.toLowerCase().includes(s));
    return list.slice(0, 50);
  }, [users, search]);

  const canSend = title.trim().length > 0 && (mode === "all" || userId !== "");

  const send = async () => {
    if (!canSend) {
      toast.warning(mode === "one" && userId === "" ? "Hãy chọn người nhận" : "Vui lòng nhập tiêu đề");
      return;
    }
    setSending(true);
    try {
      const res = await notificationApi.send({
        userId: mode === "all" ? null : Number(userId),
        title: title.trim(),
        body: body.trim() || undefined,
        type: "ADMIN",
      });
      toast.success("Đã gửi thông báo", `Tới ${res.sent} người dùng`);
      setTitle(""); setBody("");
      if (mode === "one") setUserId("");
    } catch (e) {
      toast.error("Gửi thất bại", getApiErrorMessage(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5 p-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Gửi thông báo</h1>
        <p className="mt-0.5 text-theme-sm text-gray-500">
          Gửi thông báo tới một người dùng cụ thể hoặc tất cả người dùng. Thông báo hiển thị ở chuông trên thanh điều hướng.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        {/* Form */}
        <Card className="space-y-5">
          {/* Recipient */}
          <div>
            <p className="mb-2 text-theme-sm font-medium text-gray-700 dark:text-gray-300">Người nhận</p>
            <div className="inline-flex rounded-lg border border-gray-200 p-0.5 dark:border-gray-700">
              {([
                { v: "all", label: "Tất cả người dùng" },
                { v: "one", label: "Một người dùng" },
              ] as const).map((o) => (
                <button key={o.v} type="button" onClick={() => setMode(o.v)}
                  className={cn(
                    "h-9 rounded-md px-3.5 text-theme-sm font-medium transition-colors",
                    mode === o.v ? "bg-brand-500 text-white" : "text-gray-600 hover:text-brand-500 dark:text-gray-400",
                  )}>
                  {o.label}
                </button>
              ))}
            </div>
            {mode === "all" && (
              <p className="mt-2 text-theme-xs text-gray-400">
                Sẽ tạo một thông báo cho mỗi người dùng đang hoạt động ({users.length} người).
              </p>
            )}
          </div>

          {/* User picker */}
          {mode === "one" && (
            <Field label="Chọn người dùng" required>
              <Input value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo email / tên..." className="mb-2" />
              <select
                value={userId}
                onChange={(e) => setUserId(e.target.value ? Number(e.target.value) : "")}
                size={6}
                className="w-full rounded-lg border border-gray-200 bg-white p-1 text-theme-sm text-gray-800 focus:border-brand-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
              >
                {filteredUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {`${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || u.email} — {u.email}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <Field label="Tiêu đề" required hint={`${title.length}/150`}>
            <Input value={title} maxLength={150} onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Ưu đãi cuối tuần dành cho bạn" />
          </Field>

          <Field label="Nội dung" hint={`${body.length}/1000`}>
            <Textarea value={body} rows={4} maxLength={1000} onChange={(e) => setBody(e.target.value)}
              placeholder="Nội dung chi tiết của thông báo (tùy chọn)" />
          </Field>

          <div className="flex justify-end border-t border-gray-100 pt-4 dark:border-gray-800">
            <Button onClick={() => void send()} disabled={sending || !canSend}
              startIcon={
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4z" />
                </svg>
              }>
              {sending ? "Đang gửi..." : mode === "all" ? "Gửi tất cả" : "Gửi thông báo"}
            </Button>
          </div>
        </Card>

        {/* Live preview */}
        <Card>
          <p className="mb-3 text-theme-xs font-semibold uppercase tracking-wider text-gray-400">Xem trước</p>
          <div className="rounded-2xl border border-gray-200 p-4 dark:border-gray-800">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-500 dark:bg-brand-500/15 dark:text-brand-400">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 11l18-5v12L3 14v-3z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-theme-sm font-semibold text-gray-900 dark:text-white">
                  {title.trim() || "Tiêu đề thông báo"}
                </p>
                {(body.trim() || true) && (
                  <p className="mt-0.5 text-theme-xs text-gray-500 dark:text-gray-400">
                    {body.trim() || "Nội dung thông báo sẽ hiển thị ở đây."}
                  </p>
                )}
                <p className="mt-1 text-[11px] text-gray-400">Vừa xong</p>
              </div>
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
