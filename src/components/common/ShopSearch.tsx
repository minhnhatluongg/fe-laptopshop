import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Search, X } from "lucide-react";
import { catalogApi, type SearchResults } from "@/api/catalog.api";
import { formatVND } from "@/utils/format";
import { CatalogImage, productLink, useGearGroups } from "@/pages/public/market/Catalog";

export function ShopSearch({ onOpen }: { onOpen: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const groups = useGearGroups();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults>();
  const [status, setStatus] = useState<"loading" | "ready" | "error">("ready");
  const term = query.trim();
  const searchUrl = (group = "all") => "/gear/" + encodeURIComponent(group) + "?search=" + encodeURIComponent(term);

  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const data = await catalogApi.quick(term, controller.signal);
        if (!controller.signal.aborted) {
          setResults(data);
          setStatus("ready");
        }
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }, 260);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [term]);

  useEffect(() => {
    dialog.current?.close();
  }, [pathname]);

  function change(value: string) {
    setQuery(value);
    if (term !== value.trim()) {
      setResults(undefined);
      setStatus("loading");
    }
  }

  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        trigger.current?.click();
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);

  function open() {
    onOpen();
    dialog.current?.showModal();
    input.current?.focus();
  }

  return (
    <>
      <button type="button" aria-label="Tìm sản phẩm" aria-haspopup="dialog" onClick={open}
        className="retail-search" ref={trigger}>
        <span>Bạn tìm gì hôm nay?</span><b><Search size={17} />Tìm kiếm</b>
      </button>
      <dialog ref={dialog} aria-label="Tìm sản phẩm" onClose={() => change("")}
        onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}
        className="shop-search mx-auto w-[min(94vw,580px)] overflow-y-auto rounded-2xl bg-white text-gray-900 shadow-2xl backdrop:bg-gray-950/60 backdrop:backdrop-blur-sm dark:bg-gray-900 dark:text-white">
        <div className="p-4 sm:p-6">
          <form className="flex items-center gap-2" role="search" onSubmit={e => {
            e.preventDefault();
            if (!term) return;
            dialog.current?.close();
            navigate(searchUrl());
          }}>
            <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-gray-300 px-3 focus-within:border-brand-500 dark:border-gray-600">
              <Search size={19} className="shrink-0 text-brand-500 dark:text-brand-400" />
              <input ref={input} type="search" aria-label="Tên sản phẩm" autoComplete="off" maxLength={100} value={query}
                placeholder="Tên sản phẩm, thương hiệu…" onChange={e => change(e.target.value)}
                className="h-12 w-full min-w-0 bg-transparent text-base outline-none" />
            </div>
            <button type="button" aria-label="Đóng tìm kiếm" onClick={() => dialog.current?.close()}
              className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-gray-100 dark:hover:bg-white/10"><X size={21} /></button>
          </form>
          {!term ? (
            <div className="mt-5">
              <h2 className="mb-3 font-semibold">Gợi ý tìm kiếm</h2>
              <div className="flex flex-wrap gap-2">
                {["MacBook", "ASUS", ...groups.map(group => group.name)].map(key => (
                  <button key={key} type="button" onClick={() => { change(key); input.current?.focus(); }}
                    className="rounded-full bg-gray-100 px-4 py-2 text-sm hover:text-brand-600 dark:bg-white/10 dark:hover:text-brand-400">{key}</button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-3 text-sm">
              <p className="text-gray-600 dark:text-gray-300" role="status">
                {status === "loading" ? "Đang tìm sản phẩm…" : status === "error" ? "Chưa tải được gợi ý." :
                  results?.items.length === 0 ? "Chưa tìm thấy sản phẩm phù hợp." : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                {results?.groups.map(g =>
                  <Link key={g.code} to={searchUrl(g.code)} onClick={() => dialog.current?.close()}
                    className="rounded-full bg-gray-100 px-3 py-2 dark:bg-white/10">{g.name} ({g.count})</Link>)}
              </div>
              {results?.items.map(p => (
                <Link key={p.id} to={productLink(p)} onClick={() => dialog.current?.close()}
                  className="flex items-center gap-3 rounded-xl p-2 hover:bg-gray-50 dark:hover:bg-white/5">
                  <CatalogImage item={p} className="h-12 w-16 rounded-lg bg-white object-contain" />
                  <span className="min-w-0 flex-1 font-semibold">{p.name}
                    <span className="block text-brand-600 dark:text-brand-400">{formatVND(p.finalPrice)}</span>
                  </span>
                  <ArrowRight size={16} />
                </Link>
              ))}
              <Link to={searchUrl()} onClick={() => dialog.current?.close()}
                className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-500 font-semibold text-white">
                Xem tất cả kết quả <ArrowRight size={16} />
              </Link>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
