import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Armchair, ChevronRight, Keyboard, Laptop, Mouse, Package, PcCase } from "lucide-react";
import { catalogApi, type CatalogGroup, type CatalogItem, type CatalogHome } from "@/api/catalog.api";
import { formatVND } from "@/utils/format";
import { getImageUrl, IMAGE_PLACEHOLDER } from "@/utils/image";

const icons: Record<string, typeof Package> = {
  pc: PcCase, "ghe-gaming": Armchair, chuot: Mouse, "ban-phim": Keyboard, laptop: Laptop,
};
export const groupIcon = (code: string) => icons[code] ?? Package;
export const groupLink = (code: string) => code === "laptop" ? "/products" : "/gear/" + encodeURIComponent(code);
export const productLink = (item: CatalogItem) => "/products/" + encodeURIComponent(item.slug);

const Groups = createContext<CatalogGroup[]>([]);
export function CatalogProvider({ children }: { children: ReactNode }) {
  const [groups, setGroups] = useState<CatalogGroup[]>([]);
  useEffect(() => {
    let active = true;
    catalogApi.groups().then(data => {
      if (active) setGroups(data.slice().sort((a, b) => a.displayOrder - b.displayOrder));
    }).catch(() => { /* Product pages can still load independently. */ });
    return () => { active = false; };
  }, []);
  return <Groups.Provider value={groups}>{children}</Groups.Provider>;
}
export const useGroups = () => useContext(Groups);
export const useGearGroups = () => useGroups().filter(group => group.code !== "laptop");

export function CatalogImage({ item, className, loading }: {
  item: CatalogItem; className?: string; loading?: "lazy" | "eager";
}) {
  const sku = item.sku?.match(/^DEMO-((?:PC|GHE-GAMING|CHUOT|BAN-PHIM)-[1-4])$/i);
  const fallback = sku ? "/images/market/" + sku[1].toLowerCase() + ".webp?fallback" : IMAGE_PLACEHOLDER;
  const src = getImageUrl(item.imageUrl || item.mainImageUrl) || fallback;
  return <img src={src} alt="" className={className} loading={loading} onError={event => {
    const image = event.currentTarget;
    if (image.src === IMAGE_PLACEHOLDER) return;
    image.src = image.getAttribute("src") === fallback ? IMAGE_PLACEHOLDER : fallback;
  }} />;
}

export function CatalogCards({ items }: { items: CatalogItem[] }) {
  return <div className="gear-cards">{items.map(item => (
    <Link key={item.id} to={productLink(item)} className="gear-card">
      {item.discountPercent > 0 && <span className="gear-off">-{item.discountPercent}%</span>}
      <CatalogImage item={item} loading="lazy" />
      <h3>{item.name}</h3>
      <p>{item.specSummary?.join(" · ")}</p>
      {!item.isAvailable && <small>Hết hàng</small>}
      {item.listPrice > item.finalPrice && <del>{formatVND(item.listPrice)}</del>}
      <strong>{item.priceFrom && "Từ "}{formatVND(item.finalPrice)} <ChevronRight size={17} /></strong>
    </Link>
  ))}</div>;
}

export function CatalogShelves({ home }: { home: CatalogHome }) {
  const groups = home.groups.filter(({ group, products }) => group.code !== "laptop" && products.length);
  const sections = [home.onSale, home.featured, home.bestSellers].filter(section => section?.items.length);
  return <div className="gear-shelves">
    {groups.map(({ group, products }) => {
      const Icon = groupIcon(group.code);
      return <section key={group.code} className="gear-section">
        <header>
          <h2><Icon />{group.name}</h2>
          <Link to={groupLink(group.code)}>Xem tất cả <ChevronRight size={16} /></Link>
        </header>
        <CatalogCards items={products.slice(0, 4)} />
      </section>;
    })}
    {sections.map((section, i) => <section key={i} className="gear-section">
      <header><h2>{section.title}</h2></header>
      <CatalogCards items={section.items.slice(0, 4).map(entry => entry.product)} />
    </section>)}
  </div>;
}
