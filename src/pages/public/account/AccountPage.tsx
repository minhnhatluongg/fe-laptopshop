import { useEffect, useRef, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { SectionTitle } from "@/components/common/StoreSections";
import { authApi } from "@/api/auth.api";
import { fileApi } from "@/api/file.api";
import { userAddressApi } from "@/api/userAddress.api";
import { useConfirm } from "@/components/ui/ConfirmModal";
import { getImageUrl } from "@/utils/image";
import type { UserAddress, UserProfile } from "@/api/types";

// ─── Layout wrapper ──────────────────────────────────────────────────────────
export function AccountLayout() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <FullscreenSpinner />;
  if (!isAuthenticated) return <Navigate to="/auth/login" state={{ from: "/account" }} replace />;

  const navItems = [
    { to: "/account",           label: "Thông tin cá nhân", end: true },
    { to: "/account/addresses", label: "Địa chỉ giao hàng" },
    { to: "/account/password",  label: "Đổi mật khẩu" },
    { to: "/account/wallet",    label: "Ví của tôi" },
    { to: "/account/orders",    label: "Đơn hàng" },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 lg:px-6">
      <SectionTitle label="Thành viên LaptopShop" title="Tài khoản của bạn" image="popout/office" />

      <div className="mt-6 flex flex-col gap-6 lg:flex-row">
        {/* Sidebar nav */}
        <nav aria-label="Tài khoản" className="flex flex-wrap gap-1 rounded-2xl border border-gray-200 bg-white p-2 lg:sticky lg:top-20 lg:w-56 lg:shrink-0 lg:flex-col lg:self-start dark:border-gray-800 dark:bg-gray-900">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `grow rounded-lg px-2 py-2.5 text-center text-xs font-medium whitespace-nowrap transition-colors sm:px-4 sm:text-sm lg:text-left ${
                  isActive
                    ? "bg-brand-500 text-white"
                    : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Page content */}
        <div className="flex-1 min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

// ─── Profile tab ─────────────────────────────────────────────────────────────
export function ProfileTab() {
  const { refresh, user } = useAuth();
  const confirm = useConfirm();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // default shipping address
  const [defaultAddr, setDefaultAddr] = useState<UserAddress | null>(null);

  // avatar upload state
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    authApi.getMyProfile()
      .then(setProfile)
      .catch(() => setError("Không tải được thông tin"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    userAddressApi.getDefaultByUser(user.id)
      .then(setDefaultAddr)
      .catch(() => setDefaultAddr(null));
  }, [user?.id]);

  const handleSave = async () => {
    if (!profile) return;
    setError(null);
    setSuccess(false);
    setSaving(true);
    try {
      const updated = await authApi.updateMyProfile({
        firstName: profile.firstName,
        lastName: profile.lastName,
        phone: profile.phone ?? undefined,
        gender: profile.gender ?? undefined,
        dateOfBirth: profile.dateOfBirth,
      });
      setProfile(updated);
      setSuccess(true);
      await refresh();
      setTimeout(() => setSuccess(false), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lưu thất bại");
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (file: File) => {
    setAvatarUploading(true);
    setAvatarProgress(0);
    try {
      const uploaded = await fileApi.upload(file, setAvatarProgress, "avatars");
      const res = await authApi.updateAvatar(uploaded.sysFileId);
      // Fix #3: cập nhật local profile state + refresh AuthContext
      setProfile((prev) => prev ? { ...prev, avatarUrl: res.avatarUrl } : prev);
      await refresh(); // AuthContext.user.avatarUrl cập nhật → Header re-render
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload avatar thất bại");
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleDeleteAvatar = async () => {
    if (!profile?.avatarUrl) return;
    if (!await confirm({ title: "Xoá ảnh đại diện?", message: "Ảnh đại diện sẽ bị xoá.", variant: "danger", confirmLabel: "Xoá ảnh", cancelLabel: "Huỷ" })) return;
    try {
      await authApi.deleteAvatar();
      setProfile((prev) => prev ? { ...prev, avatarUrl: null } : prev);
      await refresh(); // cập nhật Header
    } catch (e) {
      setError(e instanceof Error ? e.message : "Xoá avatar thất bại");
    }
  };

  if (loading) return <CardSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      {/* Avatar card */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
        <h2 className="mb-4 text-lg font-semibold text-gray-900 dark:text-white">Ảnh đại diện</h2>
        <div className="flex items-center gap-5">
          <div className="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-500 font-outfit text-3xl font-bold text-white sm:size-24">
            {profile?.firstName?.[0]?.toUpperCase() || user?.fullName?.[0]?.toUpperCase() || "L"}
            {profile?.avatarUrl && <img
              key={profile.avatarUrl}
              src={getImageUrl(profile.avatarUrl)}
              onError={e => { e.currentTarget.hidden = true; }}
              alt="Ảnh đại diện"
              className="absolute inset-0 size-full object-cover"
            />}
            {avatarUploading && (
              <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50">
                <span className="text-xs font-bold text-white">{avatarProgress}%</span>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={avatarUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-10 items-center rounded-lg bg-brand-500 px-4 text-theme-sm font-medium text-white hover:bg-brand-600 disabled:opacity-60"
            >
              {avatarUploading ? `Đang tải... ${avatarProgress}%` : "Thay đổi ảnh"}
            </button>
            {profile?.avatarUrl && (
              <button
                type="button"
                onClick={() => void handleDeleteAvatar()}
                className="inline-flex h-10 items-center rounded-lg border border-error-200 px-4 text-theme-sm font-medium text-error-500 hover:bg-error-50 dark:border-error-500/30 dark:hover:bg-error-500/10"
              >
                Xoá ảnh
              </button>
            )}
            </div>
            <p className="text-theme-xs text-gray-500">JPG, PNG, WEBP — tối đa 5MB</p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleAvatarChange(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>
      </div>

      {/* Info card */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
        <h2 className="mb-4 text-lg font-semibold text-gray-900 dark:text-white">Thông tin cá nhân</h2>

        {error && (
          <div className="mb-4 rounded-lg bg-error-50 px-4 py-3 text-theme-sm text-error-600 dark:bg-error-500/15 dark:text-error-400">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 rounded-lg bg-success-50 px-4 py-3 text-theme-sm text-success-600 dark:bg-success-500/15 dark:text-success-500">
            Cập nhật thành công!
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Họ">
            <input
              className={inputCls}
              value={profile?.firstName ?? ""}
              onChange={(e) => setProfile((p) => p ? { ...p, firstName: e.target.value } : p)}
            />
          </Field>
          <Field label="Tên">
            <input
              className={inputCls}
              value={profile?.lastName ?? ""}
              onChange={(e) => setProfile((p) => p ? { ...p, lastName: e.target.value } : p)}
            />
          </Field>
          <Field label="Email" hint="Không thể thay đổi email">
            <input className={inputCls} value={profile?.email ?? ""} disabled />
          </Field>
          <Field label="Số điện thoại">
            <input
              className={inputCls}
              value={profile?.phone ?? ""}
              onChange={(e) => setProfile((p) => p ? { ...p, phone: e.target.value } : p)}
            />
          </Field>
          <Field label="Giới tính">
            <select
              className={inputCls}
              value={profile?.gender ?? ""}
              onChange={(e) => setProfile((p) => p ? { ...p, gender: e.target.value } : p)}
            >
              <option value="">-- Chọn --</option>
              <option value="Male">Nam</option>
              <option value="Female">Nữ</option>
              <option value="Other">Khác</option>
            </select>
          </Field>
          <Field label="Ngày sinh">
            <input
              type="date"
              className={inputCls}
              value={profile?.dateOfBirth?.split("T")[0] ?? ""}
              onChange={(e) => setProfile((p) => p ? { ...p, dateOfBirth: e.target.value } : p)}
            />
          </Field>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex h-11 items-center rounded-lg bg-brand-500 px-6 text-theme-sm font-medium text-white hover:bg-brand-600 disabled:opacity-60"
          >
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </button>
        </div>
      </div>

      {/* Shipping address card */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Địa chỉ giao hàng</h2>
          <Link
            to="/account/addresses"
            className="inline-flex items-center gap-1.5 text-theme-sm font-medium text-brand-500 hover:text-brand-600"
          >
            Quản lý
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </Link>
        </div>

        {defaultAddr ? (
          <div className="flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50/60 p-4 dark:border-brand-500/20 dark:bg-brand-500/[0.06]">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 dark:bg-brand-500/20">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-brand-500">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-theme-sm font-semibold text-gray-900 dark:text-white">
                  {defaultAddr.fullName ?? defaultAddr.recipientName}
                </p>
                <span className="rounded-full bg-brand-500 px-2 py-0.5 text-[10px] font-semibold text-white">Mặc định</span>
              </div>
              <p className="mt-0.5 text-theme-sm text-gray-500">{defaultAddr.phone}</p>
              <p className="mt-1 text-theme-sm text-gray-600 dark:text-gray-400">
                {[defaultAddr.addressLine, defaultAddr.ward, defaultAddr.district, defaultAddr.city]
                  .filter(Boolean).join(", ")}
              </p>
            </div>
            <Link to="/account/addresses" className="shrink-0 text-theme-xs text-brand-500 hover:text-brand-600 font-medium">
              Sửa
            </Link>
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-xl border border-dashed border-gray-200 p-4 dark:border-gray-700">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-400">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
                </svg>
              </div>
              <p className="text-theme-sm text-gray-500">Chưa có địa chỉ giao hàng nào</p>
            </div>
            <Link
              to="/account/addresses"
              className="inline-flex h-9 items-center rounded-lg bg-brand-500 px-3 text-theme-xs font-medium text-white hover:bg-brand-600"
            >
              + Thêm ngay
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
const inputCls =
  "h-11 w-full rounded-lg border border-gray-200 bg-white px-3 text-theme-sm text-gray-800 placeholder:text-gray-400 focus:border-brand-400 focus:outline-none disabled:bg-gray-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200 dark:disabled:bg-gray-800";

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-theme-sm font-medium text-gray-700 dark:text-gray-300">
        {label}
      </span>
      {children}
      {hint && <span className="mt-1 block text-theme-xs text-gray-500">{hint}</span>}
    </label>
  );
}

function CardSkeleton({ rows }: { rows: number }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-10 animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
        ))}
      </div>
    </div>
  );
}

function FullscreenSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-gray-200 border-t-brand-500" />
    </div>
  );
}
