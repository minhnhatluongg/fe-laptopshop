import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { X } from "lucide-react";
import type { Brand, Category, Product } from "@/api/types";
import { computeDiscountPrice, formatVND } from "@/utils/format";

const createdAt = "2026-01-01T00:00:00Z";
export const brands: Brand[] = ["Apple", "ASUS", "Dell", "Lenovo", "MSI", "HP", "Acer"].map((name, i) => ({
  id: i + 1, name, slug: name.toLowerCase(), isActive: true, createdAt,
}));

export const categories: Category[] = [
  ["Gaming", "gaming"], ["Văn phòng", "air"], ["Đồ họa", "studio"], ["Khuyến mãi", "deals"],
].map(([name, slug], i) => ({
  id: i + 2, name, slug, displayOrder: i, parentId: 1, isActive: true, createdAt,
}));

const displays: Record<string, string> = {
  sky: '13.6″ Liquid Retina', samurai: '16″ 165 Hz', bloom: '14″ 2.2K', alpine: '14″ WUXGA',
  dragon: '15.6″ 144 Hz', amber: '14″ OLED', neon: '14″ OLED', dune: '14″ WUXGA', pulse: '15.6″ 144 Hz',
};

function laptop(slug: string, name: string, price: number, discount: number, cpu: string, gpu?: string) {
  const brand = brands.find(b => name.startsWith(b.name))!;
  return {
    name, slug, screen: displays[slug], brandName: brand.name, brandSlug: brand.slug, price, discount, cpu, gpu,
    mainImageUrl: new URL(`/images/popout/products/${slug}.webp`, window.location.origin).href,
    storage: gpu ? "1TB SSD" : "512GB SSD", ram: "16GB", inStock: 10, isActive: true,
    averageRating: 4.5 + (discount % 5) / 10, totalReviews: 19 + discount * 3,
  };
}

export const products: Product[] = [
  laptop("sky", "Apple MacBook Air 13 M4", 25990000, 8, "Apple M4"),
  laptop("samurai", "ASUS ROG Strix G16", 38990000, 12, "Core i7-14650HX", "RTX 4060"),
  laptop("bloom", "Dell Inspiron 14 Plus", 23490000, 10, "Core Ultra 5"),
  laptop("alpine", "Lenovo IdeaPad Slim 5", 17990000, 6, "Ryzen 7 8845HS"),
  laptop("dragon", "MSI Katana 15 B13V", 28490000, 15, "Core i7-13620H", "RTX 4060"),
  laptop("amber", "ASUS Zenbook 14 OLED", 27490000, 9, "Core Ultra 7"),
  laptop("neon", "HP OMEN Transcend 14 OLED", 42990000, 14, "Core Ultra 7", "RTX 4060"),
  laptop("dune", "Lenovo ThinkPad E14 Gen 6", 20490000, 7, "Core Ultra 5"),
  laptop("pulse", "Acer Nitro V 15", 21990000, 11, "Core i5-13420H", "RTX 4050"),
].map((p, index) => ({ ...p, id: -(index + 1) }));

const collections = [
  ["Gaming", "laptop-gaming", ["samurai", "dragon", "neon", "pulse"]],
  ["Văn phòng", "laptop-van-phong", ["alpine", "sky", "dune"]],
  ["Đồ họa", "laptop-do-hoa", ["amber", "neon", "samurai"]],
  ["Học tập", "laptop-hoc-tap", ["bloom", "alpine", "sky"]],
] as const;

export const catalogCategories: Category[] = collections.map(([name, slug], i) => ({
  id: i + 1, name, slug, displayOrder: i, isActive: true, createdAt,
}));

export function catalog(category: string, brand: string, search: string, sort: string, page: number, size: number, minPrice = 0, maxPrice = Infinity, saleOnly = false) {
  const slugs: readonly string[] | undefined = collections.find(([, slug]) => slug === category)?.[2];
  const words = search.trim().toLowerCase().split(/\s+/);
  const items = products.filter(p =>
    p.price >= minPrice && p.price <= maxPrice && (!saleOnly || (p.discount ?? 0) > 0) &&
    (!slugs || slugs.includes(p.slug)) && (!brand || p.brandSlug === brand) &&
    words.every(word => [p.name, p.cpu, p.gpu, p.ram].join(" ").toLowerCase().includes(word))
  );
  if (sort === "name") items.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "discount") items.sort((a, b) => (b.discount ?? 0) - (a.discount ?? 0));
  if (sort.startsWith("price-")) items.sort((a, b) => (computeDiscountPrice(a.price, a.discount) - computeDiscountPrice(b.price, b.discount)) * (sort === "price-asc" ? 1 : -1));
  return { items: items.slice((page - 1) * size, page * size), totalCount: items.length };
}

const bonusProduct = "samurai";
export const bonusUrl = `?preview=images&item=${bonusProduct}`;

function ModelPreview({ product }: { product: Product }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const container = host.current!;
    const element = document.createElement("laptop-model");
    element.setAttribute("model", product.slug);
    element.className = "absolute inset-0";
    const fail = () => setFailed(true);
    element.addEventListener("modelerror", fail);
    container.append(element);
    const script = document.querySelector<HTMLScriptElement>('script[src="/models/turntable.js"]') ?? document.createElement("script");
    if (!customElements.get("laptop-model")) {
      script.addEventListener("error", fail);
      if (!script.isConnected) {
        script.src = "/models/turntable.js";
        script.onerror = () => script.remove();
        document.head.append(script);
      }
    }
    return () => {
      script.removeEventListener("error", fail);
      element.removeEventListener("modelerror", fail);
      element.remove();
    };
  }, [product.slug]);
  return (
    <div className="relative mb-4 h-[clamp(270px,44svh,400px)] overflow-hidden rounded-2xl bg-white">
      <img src={product.mainImageUrl!} alt={product.name} className="h-full w-full object-contain" />
      <div ref={host} hidden={failed} />
      {failed && <p className="absolute inset-x-0 bottom-1 text-center text-xs text-gray-600">Ảnh tĩnh · Thiết bị chưa hỗ trợ trình xem 3D</p>}
    </div>
  );
}

export function Offers() {
  const [params, setParams] = useSearchParams();
  const item = products.find(p => p.slug === params.get("item"));
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (item) dialog.current?.showModal();
  }, [item]);

  return (
    <>
      {item && (
        <dialog ref={dialog} aria-labelledby="preview-title" onClose={() => {
          const next = new URLSearchParams(params);
          next.delete("item");
          setParams(next, { replace: true });
        }}
          className="m-auto max-h-[94dvh] w-[min(94%,610px)] rounded-2xl bg-white p-4 text-gray-900 backdrop:bg-gray-950/55 sm:p-6 dark:bg-gray-900 dark:text-white">
          <form method="dialog" className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">Máy 3D minh họa · Dữ liệu mẫu</span>
            <button aria-label="Đóng" className="grid size-10 place-items-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800"><X size={20} /></button>
          </form>
          <ModelPreview key={item.slug} product={item} />
          <h2 id="preview-title" className="text-2xl font-bold">{item.name}</h2>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">{[item.cpu, item.gpu, item.ram, item.storage, item.screen].filter(Boolean).join(" · ")}</p>
          <p className="mt-4 text-xl font-bold text-brand-600 dark:text-brand-400">{formatVND(computeDiscountPrice(item.price, item.discount))}</p>
          {!!item.discount && <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
            <del>{formatVND(item.price)}</del> · Tiết kiệm {formatVND(item.price - computeDiscountPrice(item.price, item.discount))}
          </p>}
          {item.slug === bonusProduct && (
            <div className="mt-4 flex items-center gap-3 rounded-xl bg-blue-950 p-3 text-sm font-semibold text-white">
              <img src="/images/popout/bonus.webp" alt="" className="size-16 rounded-lg object-cover object-[85%]" />
              Tặng tai nghe gaming và chuột không dây khi mua máy.
            </div>
          )}
        </dialog>
      )}
    </>
  );
}
