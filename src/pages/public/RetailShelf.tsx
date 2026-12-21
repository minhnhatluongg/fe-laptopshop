import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { advise, fieldNames, priorities, policies, uses, type Field, type Use, type Machine } from "./advice";
import "./comparison.css";
import { ArrowUpRight, BookOpen, BriefcaseBusiness, Camera, ChevronDown, CodeXml, Film, Gamepad2, CheckCircle2, ArrowRight, Check, ChevronLeft, ChevronRight, CirclePlus, Gift, Rotate3D, ShoppingCart, Star, X, Zap } from "lucide-react";
import type { Product } from "@/api/types";
import { SaveLaptop } from "@/components/common/SavedLaptops";
import { GiftHoverBadge } from "@/components/product/GiftHoverBadge";
import { computeDiscountPrice, formatDiscount, formatVND } from "@/utils/format";
import { getImageUrl } from "@/utils/image";

export const priceOf = (p: Product) => Math.round(computeDiscountPrice(p.price, p.discount));

type Choice = {
  selected: Product[];
  compare: (product: Product) => void;
  itemUrl: (product: Product) => string;
};
type Controls = Choice & {
  onAdd?: (product: Product, button: HTMLElement) => Promise<void>;
};

const ranges = [
  { label: "Dưới 20 triệu", matches: (price: number) => price < 20e6 },
  { label: "20 – 30 triệu", matches: (price: number) => price >= 20e6 && price <= 30e6 },
  { label: "Trên 30 triệu", matches: (price: number) => price > 30e6 },
];

function specs(p: Product) {
  const detail = p.productSpecifications?.[0];
  return {
    cpu: p.cpu || detail?.cpu,
    gpu: p.gpu || detail?.gpu,
    ram: p.ram || detail?.ram || p.description?.match(/(\d+GB)\s+(?:DDR|LP|Unified)/i)?.[1],
    ssd: p.storage || detail?.storage || p.description?.match(/(\d+(?:GB|TB)\s+(?:SSD|NVMe|Flash))/i)?.[1],
    screen: p.screen || detail?.screen,
  };
}

function Thumbnail({ product: p }: { product: Product }) {
  const fallback = "/images/popout/products/" + (p.gpu ? "samurai" : "alpine") + ".webp";
  const src = getImageUrl(p.mainImageUrl || p.productImages?.find(i => i.isMain)?.imageUrl || p.productImages?.[0]?.imageUrl);
  const [missing, setMissing] = useState(false);
  return <>
    <img alt="" loading="lazy" src={src && !missing ? src : fallback} onError={() => setMissing(true)} />
    {(!src || missing) && <small>Ảnh minh họa</small>}
  </>;
}

export function LaptopCard({ product: p, selected, compare, onAdd, itemUrl }: Controls & { product: Product }) {
  const [busy, setBusy] = useState(false);
  const checked = selected.some(item => item.id === p.id);
  const spec = specs(p);
  const price = priceOf(p);
  const url = itemUrl(p);
  const [altView, setAltView] = useState(false);
  const images = p.productImages?.filter(i => i.isActive !== false && i.imageUrl);
  const second = images?.find(i => !i.isMain && i.imageUrl !== (p.mainImageUrl ?? images[0]?.imageUrl));
  const photo = !onAdd ? { ...p, mainImageUrl: new URL("/images/catalog/" + p.slug + ".webp", window.location.origin).href } : p;
  const alternate = !onAdd ? p : second ? { ...p, mainImageUrl: second.imageUrl } : undefined;
  return (
    <article className="retail-card">
      <div className="retail-photo">
        <Link to={url} aria-label={"Xem " + p.name}>
          <Thumbnail key={String(altView)} product={altView && alternate ? alternate : photo} />
        </Link>
        <SaveLaptop product={p} />
        {alternate && <button className="photo-switch" aria-label={"Đổi ảnh " + p.name} aria-pressed={altView}
          onClick={() => setAltView(!altView)}><i /><i /></button>}
        {price < p.price && p.discount != null && <b>−{formatDiscount(p.discount)}</b>}
        {p.hasGifts && onAdd && <div><GiftHoverBadge productId={p.id} /></div>}
        {!onAdd && p.slug === "samurai" && <Gift className="retail-bonus" size={19} aria-label="Có quà tặng" />}
      </div>
      <div className="retail-summary">
        <div className="sku-meta"><span>{p.brandName}</span>
          {!!p.totalReviews && <span><Star size={13} fill="#ffa416" stroke="none" />{p.averageRating?.toFixed(1)} <em>({p.totalReviews})</em></span>}
        </div>
        <h3><Link to={url}>{p.name}</Link></h3>
        <p>{[spec.cpu, spec.ram, spec.ssd?.replace(/ SSD$/i, ""), spec.gpu || spec.screen].filter(Boolean).join(" · ")}</p>
        <div className="retail-cost">
          <strong>{formatVND(price)}</strong>
          {price < p.price && <del>{formatVND(p.price)}</del>}
        </div>
        <div className="retail-opinion">

          <button onClick={() => compare(p)} aria-pressed={checked} aria-label={"So sánh " + p.name}>
            {checked ? <Check size={15} /> : <CirclePlus size={15} />}{checked ? "Đã chọn" : "So sánh"}
          </button>
          {onAdd ? <button className="retail-buy" aria-label={"Thêm vào giỏ " + p.name} disabled={busy || p.inStock === 0}
          onClick={async e => {
            setBusy(true);
            try { await onAdd(p, e.currentTarget); } finally { setBusy(false); }
          }}><ShoppingCart size={16} />{p.inStock === 0 ? "Hết hàng" : busy ? "Đang thêm…" : "Thêm giỏ"}</button>
          : <Link className="retail-buy" to={url}><Rotate3D size={17} /> Xem 360°</Link>}
        </div>
      </div>
    </article>
  );
}

type ShelfProps = Controls & { sale?: boolean; href: string; products: Product[] };

export function RetailShelf({ sale, products, href, ...controls }: ShelfProps) {
  const [filter, setFilter] = useState("");
  const row = useRef<HTMLDivElement>(null);
  const filters = sale ? ranges.map(({ label, matches }) => ({
    label, items: products.filter(p => matches(priceOf(p))),
  })).filter(group => group.items.length) :
    [...new Set(products.map(p => p.brandName))].filter(Boolean).map(name => ({
      label: name!, items: products.filter(p => p.brandName === name),
    }));
  const group = filters.find(f => f.label === filter);
  const items = group?.items ?? products;
  function slide(step: number) {
    const track = row.current!;
    const end = track.scrollWidth - track.clientWidth;
    const left = track.scrollLeft;
    const target = step > 0 && left >= end - 2 ? 0 : step < 0 && left < 2 ? end : left + step * track.clientWidth * .85;
    track.scrollTo({ left: target });
  }
  return (
    <section className={sale ? "retail-deals" : "retail-fresh"} id={sale ? "deals" : "new"}>
      <header>
        {sale ? <h2><Zap fill="currentColor" />FLASH SALE</h2> : <h2 className="shop-heading">Laptop nổi bật</h2>}
        {sale && !controls.onAdd && <small>Dữ liệu mẫu</small>}
        {filters.length > 1 && <div className="retail-filters no-scrollbar" aria-label={sale ? "Lọc giá" : "Lọc theo hãng"}>
          {["", ...filters.map(f => f.label)].map(label =>
            <button key={label} aria-pressed={(group?.label ?? "") === label} onClick={() => {
              setFilter(label);
              row.current?.scrollTo({ left: 0, behavior: "instant" });
            }}>{label || "Tất cả"}</button>
          )}
        </div>}
        <Link to={href}>Xem tất cả <ArrowRight size={16} /></Link>
      </header>
      <div className="retail-track">
        <div className="retail-row" ref={row} data-items={items.length}>
          {items.map(product => <LaptopCard key={product.id} product={product} {...controls} />)}
        </div>
        {[-1, 1].map(step => <button className="retail-scroll" key={step} onClick={() => slide(step)}
          aria-label={step === -1 ? "Máy trước" : "Máy tiếp theo"}>
          {step === -1 ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
        </button>)}
      </div>
    </section>
  );
}

export function Comparison({ selected, compare, itemUrl, clear }: Choice & { clear: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [params, setParams] = useSearchParams();
  const demo = import.meta.env.DEV && selected.every(p => p.id < 0);
  const autoOpen = demo && !!params.get("compare") && !params.has("item");
  const [use, setUse] = useState<Use>("dev");
  const [web, setWeb] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (autoOpen && selected.length > 1 && !dialog.current?.open) dialog.current?.showModal();
  }, [autoOpen, selected.length]);
  const scenario = use === "dev" && web ? "web" : use;
  const machines: Machine[] = selected.map(p => ({
    id: p.id, name: p.name, price: priceOf(p), ...specs(p), weight: p.weight || p.productSpecifications?.[0]?.weight,
  }));
  const advice = advise(machines, scenario);
  const main = priorities[scenario];
  const extra = (Object.keys(fieldNames) as Field[]).filter(key =>
    !main.includes(key) && (key !== "weight" || machines.some(m => m.weight)));
  const image = (p: Product) => demo ? { ...p, mainImageUrl: new URL("/images/catalog/" + p.slug + ".webp", window.location.origin).href } : p;
  const icons = { dev: CodeXml, photo: Camera, video: Film, office: BriefcaseBusiness, gaming: Gamepad2, study: BookOpen };
  const openingProduct = useRef(false);
  function closeLink() {
    if (openingProduct.current) {
      openingProduct.current = false;
      return;
    }
    if (!autoOpen) return;
    setParams(current => {
      const next = new URLSearchParams(current);
      next.delete("compare");
      return next;
    }, { replace: true });
  }
  return (
    <>
      <aside className="retail-selection" aria-label="Máy đã chọn">
        {selected.map(p => <button key={p.id} aria-label={"Bỏ " + p.name} title={p.name} onClick={() => compare(p)}>
          <Thumbnail product={image(p)} /><X size={13} />
        </button>)}
        <button disabled={selected.length < 2} onClick={() => dialog.current?.showModal()}>
          {selected.length < 2 ? "Chọn thêm máy" : "So sánh " + selected.length + " máy"}
        </button>
        <button onClick={clear} aria-label="Xóa lựa chọn"><X size={19} /></button>
      </aside>
      <dialog ref={dialog} className="retail-comparison" aria-label="So sánh laptop" onClose={closeLink}
        onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        <div className="compare-inner">
          <header>
            <h2>Máy nào hợp với bạn?</h2>
            {demo && <small>Dữ liệu mẫu</small>}
            <form method="dialog"><button aria-label="Đóng so sánh"><X size={20} /></button></form>
          </header>
          <div className="compare-body">
            <div className="work-options" role="group" aria-label="Bạn thường dùng máy để làm gì?">
              {(Object.keys(uses) as Use[]).map(key => {
                const Icon = icons[key];
                return <button key={key} onClick={() => setUse(key)} aria-pressed={use === key}>
                  <Icon size={17} />{uses[key]}
                </button>;
              })}
            </div>
            <section className={"verdict for-" + use}>
              <img src={"/images/advice/" + use + ".webp"} alt="" />
              <div>
                {use === "dev" ? <div className="dev-choice" role="group" aria-label="Công việc lập trình">
                  <button aria-pressed={!web} onClick={() => setWeb(false)}>Docker & máy ảo</button>
                  <button aria-pressed={web} onClick={() => setWeb(true)}>Web cơ bản</button>
                </div> : <span>{use === "photo" ? "Ảnh đăng web" : uses[use]}</span>}
                <div aria-live="polite" aria-atomic="true">
                  <h3>{advice.title}</h3>
                  <p>{advice.reason}</p>
                  {advice.priceNote && <p className="price-difference">{advice.priceNote}</p>}
                </div>
              </div>
            </section>
            {advice.caution && <p className="advice-detail">{advice.caution}</p>}
            <div className={"compare-table" + (selected.length === 3 ? " three-machines" : "")} tabIndex={0} role="region" aria-label="Đối chiếu cấu hình">
              <table>
                <thead><tr><th scope="col">Đang so sánh</th>{selected.map(p => {
                  const picked = p.id === advice.pick?.id;
                  return <th key={p.id} scope="col" className={picked ? "chosen" : ""}>
                    <Link to={autoOpen ? (() => {
                      const next = new URLSearchParams(params);
                      next.delete("compare");
                      next.set("item", p.slug);
                      return "?" + next;
                    })() : itemUrl(p)} onClick={e => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                      openingProduct.current = true;
                      dialog.current?.close();
                    }}>
                      <Thumbnail product={image(p)} />
                      <span>{p.name} <ArrowUpRight size={14} /></span>
                    </Link>
                    {picked && <small><CheckCircle2 size={14} />Gợi ý cho bạn</small>}
                  </th>;
                })}</tr></thead>
                <tbody>
                  <tr><th scope="row">Giá bán</th>{machines.map(m => <td key={m.id}><strong>
                    {m.price > 0 ? formatVND(m.price) : "Liên hệ"}
                  </strong></td>)}</tr>
                  {[...main, ...(expanded ? extra : [])].map(field =>
                    <tr key={field}>
                      <th scope="row">{fieldNames[field]}</th>
                      {machines.map(m => <td key={m.id} className={advice.deciding === field && advice.pick?.id === m.id ? "key-value" : ""}>
                        {m[field] || <span>Chưa rõ</span>}
                      </td>)}
                    </tr>)}
                </tbody>
              </table>
            </div>
            <button className="all-specs" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? "Thu gọn thông số" : "Xem đầy đủ thông số"}<ChevronDown size={16} />
            </button>
            <details className="advice-method">
              <summary>Vì sao có gợi ý này?</summary>
              {advice.caution !== policies[scenario] && <p>{policies[scenario]}</p>}
              <p>Gợi ý dựa trên thông số đã công bố. Nếu các máy cùng đáp ứng tiêu chí đang xét, ưu tiên giá sau giảm thấp hơn. Kết quả chưa bao gồm đo hiệu năng thực tế.</p>
              {use === "video" && <a href="https://helpx.adobe.com/premiere/desktop/get-started/technical-requirements/adobe-premiere-pro-technical-requirements.html" target="_blank" rel="noreferrer">Cấu hình Adobe Premiere khuyến nghị ↗</a>}
              {use === "photo" && <a href="https://helpx.adobe.com/photoshop/desktop/get-started/learn-the-basics/calibrate-and-profile-your-monitor.html" target="_blank" rel="noreferrer">Hướng dẫn hiệu chuẩn màu của Adobe ↗</a>}
            </details>
          </div>
        </div>
      </dialog>
    </>
  );
}
