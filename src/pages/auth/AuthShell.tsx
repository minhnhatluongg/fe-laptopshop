import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/utils/cn";
import { ShopLogo } from "@/components/common/ShopLogo";

function MiniLogo() {
  return <Link to="/" className="inline-flex"><ShopLogo /></Link>;
}

function BrandPanel() {
  return (
    <aside className="account-photo">
      <Link to="/" className="inline-flex w-fit items-center gap-3 font-outfit text-2xl font-bold">
        <ShopLogo inverse />
      </Link>
      <div>
        <p className="store-kicker">Thành viên LaptopShop</p>
        <h2>Góc riêng <br /><em>của bạn.</em></h2>
        <p>Theo dõi đơn hàng, quản lý địa chỉ giao hàng và xem ưu đãi thành viên ở một nơi.</p>
        <Link to="/about">Về LaptopShop ↗</Link>
      </div>
    </aside>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="laptop-shop grid min-h-[100dvh] lg:grid-cols-2">
      <BrandPanel />
      <main className="flex min-w-0 items-center justify-center bg-white px-4 py-10 dark:bg-gray-950 sm:px-6">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <MiniLogo />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * AuthInput — input có icon trái, toggle hiện/ẩn mật khẩu, error + hint.
 * ────────────────────────────────────────────────────────────────────────── */
export function AuthInput({
  icon, label, type = "text", value, onChange, placeholder, required,
  error, hint, autoComplete, name,
}: {
  icon: ReactNode;
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  error?: ReactNode;
  hint?: ReactNode;
  autoComplete?: string;
  name?: string;
}) {
  const [showPw, setShowPw] = useState(false);
  const isPassword = type === "password";
  const inputType = isPassword ? (showPw ? "text" : "password") : type;

  return (
    <div>
      <label className="block text-theme-sm font-medium text-gray-700 dark:text-gray-300">
        {label}{required && <span className="ml-0.5 text-error-500">*</span>}
      </label>
      <div className="relative mt-1.5">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
          {icon}
        </span>
        <input
          type={inputType}
          name={name}
          required={required}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={cn(
            "h-11 w-full rounded-xl border bg-white pl-10 text-theme-sm text-gray-800 placeholder:text-gray-400 transition-colors focus:outline-none focus:ring-4 dark:bg-gray-900 dark:text-gray-200",
            isPassword ? "pr-10" : "pr-3",
            error
              ? "border-error-400 focus:border-error-400 focus:ring-error-500/10"
              : "border-gray-200 focus:border-brand-400 focus:ring-brand-500/10 dark:border-gray-800",
          )}
        />
        {isPassword && (
          <button type="button" onClick={() => setShowPw((v) => !v)}
            aria-label={showPw ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            className="absolute right-0 top-1/2 grid size-11 -translate-y-1/2 place-items-center text-gray-500 transition-colors hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300">
            {showPw ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" /><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
            )}
          </button>
        )}
      </div>
      {error ? <p className="mt-1 text-theme-xs text-error-500">{error}</p>
        : hint ? <div className="mt-1.5">{hint}</div> : null}
    </div>
  );
}

/* ── Shared auth icons (stroke 1.75, đồng bộ toàn trang) ── */
const ico = (children: ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);
export const AuthIcons = {
  user:  () => ico(<><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>),
  email: () => ico(<><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></>),
  phone: () => ico(<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 11.5a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.6 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />),
  lock:  () => ico(<><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>),
  key:   () => ico(<><circle cx="7.5" cy="15.5" r="5.5" /><path d="m21 2-9.6 9.6" /><path d="m15.5 7.5 3 3L22 7l-3-3" /></>),
};
