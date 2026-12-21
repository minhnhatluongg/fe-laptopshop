import { useLayoutEffect } from "react";
import { Link, Outlet, useLocation, useNavigationType } from "react-router-dom";
import { CatalogProvider } from "@/pages/public/market/Catalog";
import { PublicHeader } from "./PublicHeader";
import { PublicFooter } from "./PublicFooter";
import "./storefront.css";
import "./retail.css";
import "./shop.css";
import { SavedProvider } from "@/components/common/SavedLaptops";

export function PublicLayout() {
  const { pathname, search } = useLocation();
  const preview = import.meta.env.DEV && new URLSearchParams(search).get("preview") === "images";
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    if (navigation !== "POP" && !window.location.hash) window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="laptop-shop flex min-h-screen flex-col" data-page={pathname.split("/")[1] || "home"}>
      <SavedProvider key={String(preview)} preview={preview}>
        <CatalogProvider>
          <PublicHeader />
          <main className="min-w-0 flex-1">
            {preview && (
              <div className="flex flex-wrap items-center justify-center gap-3 bg-amber-100 px-3 py-2 text-xs text-amber-950">
                Đang xem dữ liệu mẫu
                <Link className="font-semibold underline underline-offset-2" to={pathname} replace>
                  Xem dữ liệu từ backend
                </Link>
              </div>
            )}
            <Outlet />
          </main>
          <PublicFooter />
        </CatalogProvider>
      </SavedProvider>
    </div>
  );
}
