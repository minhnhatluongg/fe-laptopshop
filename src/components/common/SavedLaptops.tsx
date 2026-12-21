import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { Heart, X } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import type { Product } from "@/api/types";
import { getImageUrl, IMAGE_PLACEHOLDER } from "@/utils/image";

type Saved = Pick<Product, "name" | "slug" | "mainImageUrl">;
const SavedContext = createContext<{ list: Saved[]; toggle: (product: Saved) => void } | null>(null);

export function SavedProvider({ children, preview }: { children: ReactNode; preview: boolean }) {
  const storage = "laptopshop.saved." + (preview ? "preview" : "catalog");
  const [list, setList] = useState<Saved[]>(() => {
    try {
      const data = JSON.parse(localStorage.getItem(storage) || "[]");
      return Array.isArray(data) ? data.filter(p => p?.slug && p.name) : [];
    } catch { return []; }
  });
  function toggle({ name, slug, mainImageUrl }: Saved) {
    const next = list.some(p => p.slug === slug) ? list.filter(p => p.slug !== slug)
      : [{ name, slug, mainImageUrl }, ...list];
    setList(next);
    try { localStorage.setItem(storage, JSON.stringify(next)); } catch { /* Private mode */ }
  }
  return <SavedContext.Provider value={{ list, toggle }}>{children}</SavedContext.Provider>;
}

export function SaveLaptop({ product }: { product: Product }) {
  const { list, toggle } = useContext(SavedContext)!;
  const saved = list.some(item => item.slug === product.slug);
  return <button className="heart-toggle" onClick={() => toggle(product)} aria-pressed={saved}
    aria-label={(saved ? "Bỏ lưu " : "Lưu ") + product.name}><Heart size={18} fill={saved ? "currentColor" : "none"} /></button>;
}

export function SavedLaptops() {
  const { list, toggle } = useContext(SavedContext)!;
  const dialog = useRef<HTMLDialogElement>(null);
  const [params] = useSearchParams();
  const preview = import.meta.env.DEV && params.get("preview") === "images";
  return <>
    <button className="nav-saved" aria-label="Máy đã lưu" onClick={() => dialog.current?.showModal()}>
      <Heart size={20} />{!!list.length && <span>{list.length}</span>}
    </button>
    <dialog className="shop-sheet" ref={dialog} aria-label="Máy đã lưu" onClick={e => {
      if (e.target === dialog.current) dialog.current?.close();
    }}>
      <div>
        <form method="dialog"><h2>Máy đã lưu ({list.length})</h2><button aria-label="Đóng"><X /></button></form>
        {!list.length && <p>Nhấn biểu tượng trái tim trên máy bạn thích để xem lại ở đây.</p>}
        {list.map(p => <div key={p.slug} className="saved-line">
          <Link to={preview ? "/?preview=images&item=" + p.slug : "/products/" + p.slug} onClick={() => dialog.current?.close()}>
            <img src={getImageUrl(p.mainImageUrl) || IMAGE_PLACEHOLDER} alt="" />{p.name}
          </Link>
          <button aria-label={"Bỏ lưu " + p.name} onClick={() => toggle(p)}><X size={18} /></button>
        </div>)}
        <Link className="ink-action" to={preview ? "/products?preview=images" : "/products"}
          onClick={() => dialog.current?.close()}>Khám phá laptop</Link>
      </div>
    </dialog>
  </>;
}
