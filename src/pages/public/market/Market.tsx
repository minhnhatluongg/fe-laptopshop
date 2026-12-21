import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, ArrowUpRight, BadgePercent, Box, ChevronDown, ChevronRight, Gift, Headset, Laptop,
  LayoutGrid, PackageCheck, ShieldCheck, Snowflake, Store, TicketPercent, Truck, Wrench, Zap } from "lucide-react";
import { formatDiscount } from "@/utils/format";
import type { CatalogHome, CatalogItem } from "@/api/catalog.api";
import { CatalogImage, groupIcon, groupLink, useGearGroups } from "./Catalog";

export function MarketBar() {
  return <nav className="market-bar no-scrollbar" aria-label="Tiện ích">
    <Link to="/sale"><Gift /> Khuyến mãi</Link>
    <Link to="/warranty"><ShieldCheck /> Tra cứu bảo hành</Link>
    <a href="/showroom/index.html"><Store /> Showroom 3D</a>
    <Link to="/account/orders"><PackageCheck /> Tra cứu đơn hàng</Link>
    <Link to="/contact"><Headset /> Hỗ trợ khách hàng</Link>
  </nav>;
}

export function DepartmentMenu({ catalog }: { catalog: string }) {
  const groups = useGearGroups();
  const menu = useRef<HTMLDetailsElement>(null);
  const location = useLocation();
  useEffect(() => { menu.current?.removeAttribute("open"); }, [location]);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) menu.current?.removeAttribute("open");
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);
  return <details ref={menu} className="departments"
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}
    onKeyDown={e => {
      if (e.key === "Escape") {
        e.currentTarget.open = false;
        e.currentTarget.querySelector("summary")?.focus();
      }
    }}>
    <summary aria-label="Danh mục"><LayoutGrid size={18} /><span>Danh mục</span><ChevronDown size={14} /></summary>
    <nav aria-label="Danh mục sản phẩm">
      <Link to={catalog}><Laptop /> Laptop <ChevronRight /></Link>
      {groups.map(({code, name}) => {
        const Icon = groupIcon(code);
        return <Link key={code} to={groupLink(code)}><Icon />{name}<ChevronRight /></Link>;
      })}
      <Link to="/sale"><BadgePercent /> Khuyến mãi <ChevronRight /></Link>
      <a href="/showroom/index.html"><Box /> Showroom 3D <ArrowUpRight /></a>
    </nav>
  </details>;
}

export function MarketLinks({ catalog, sale }: { catalog: string; sale: string }) {
  const groups = useGearGroups();
  return <nav className="market-links" aria-label="Mua sắm"><div className="retail-wrap no-scrollbar">
    <Link to={sale}><TicketPercent /> Laptop đang giảm giá</Link>
    <Link to={catalog + "sort=newest"}><Laptop /> Laptop mới về</Link>
    {groups.map(({code, name}) => {
      const Icon = groupIcon(code);
      return <Link key={code} to={groupLink(code)}><Icon />{name}</Link>;
    })}
    <a href="/showroom/index.html"><Box /> Khám phá showroom 3D</a>
  </div></nav>;
}

const campaigns = [
  { slug: "pc", tab: "Khuyến mãi PC", title: "PC Gaming", subtitle: "Cấu hình sẵn sàng" },
  { slug: "laptop", tab: "Ưu đãi laptop", title: "Laptop", subtitle: "Đón mùa lễ hội" },
  { slug: "all", tab: "Gaming Gear", title: "Giáng sinh", subtitle: "Chuyến tàu ưu đãi" },
  { slug: "ghe-gaming", tab: "Ghế gaming", title: "Ghế gaming", subtitle: "Ngồi êm, chơi đã" },
  { slug: "ban-phim", tab: "Bàn phím cơ", title: "Bàn phím", subtitle: "Đổi màu góc máy" },
];
const benefits = [
  { title: "Bảo hành", emphasis: "Chính hãng", icon: ShieldCheck, path: "/warranty" },
  { title: "Tư vấn chọn máy", emphasis: "Miễn phí", icon: Headset, path: "/contact" },
  { title: "Hỗ trợ", emphasis: "Cài đặt", icon: Wrench, path: "/contact" },
  { title: "Miễn phí", emphasis: "Giao hàng", icon: Truck, path: "/contact" },
];

function shortPrice(price: number) {
  return price >= 1e6
    ? (price / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 3 }) + " triệu"
    : (price / 1000).toLocaleString("vi-VN") + "K";
}

function SideSale({ side, item }: { side: "left" | "right"; item?: CatalogItem }) {
  if (!item?.groupCode) return null;
  const Icon = side === "left" ? Zap : Gift;
  const [amount, unit] = shortPrice(item.finalPrice).split(" ");
  return <Link className={"side-sale " + side + "-sale"} to={groupLink(item.groupCode)}>
    <Icon /><b>{side === "left" ? "PC GAMING" : "GHẾ GAMING"}</b><span>Giá chỉ từ</span>
    <strong>{amount}<small>{unit?.toUpperCase()}</small></strong>
    <CatalogImage item={item} /><em>{side === "left" ? "Xem PC" : "Xem ghế"} <ChevronRight /></em>
  </Link>;
}

export function WinterMarket({ sale, discount, home }: { sale: string; discount?: number; home: CatalogHome }) {
  const [selected, setSelected] = useState("all");
  const byGroup = (code: string) => home.groups
    .filter(({group}) => code === "all" ? group.code !== "laptop" : group.code === code)
    .flatMap(section => section.products)
    .filter(item => item.isAvailable)
    .sort((a, b) => a.finalPrice - b.finalPrice);
  const tabs = campaigns.flatMap(c => {
    const items = byGroup(c.slug);
    return items.length ? [{ ...c, items, offer: c.slug === "laptop" ? "Săn giá tốt" : "Từ " + shortPrice(items[0].finalPrice) }] : [];
  });
  const current = tabs.find(tab => tab.slug === selected) ?? tabs[0];
  if (!current) return null;
  const laptop = current.slug === "laptop";
  const saving = laptop ? discount : Math.max(...current.items.map(item => item.discountPercent));
  const url = laptop ? sale : groupLink(current.slug);
  return <>
    <div className="market-stage">
      <SideSale side="left" item={byGroup("pc")[0]} />
      <section className="winter" aria-label="Ưu đãi nổi bật">
        <Link to={url} className="winter-art" key={current.slug}>
          <img src="/images/market/express.webp" alt="" fetchPriority="high" />
          {current.slug !== "all" && <div className="winter-product">
            {current.items.slice(0, laptop ? 1 : 2).map(item => <CatalogImage key={item.id} item={item} />)}
          </div>}
          <div className="winter-copy">
            <span><Snowflake /> {current.subtitle} <Snowflake /></span>
            <h2>{current.title}</h2>
            <div className="winter-ticket">
              <div><small>{laptop ? "Laptop" : current.slug === "all" ? "Gaming Gear" : "Ưu đãi"}</small>{current.offer}</div>
              {!!saving && <div><small>Giảm đến</small>{formatDiscount(saving)}</div>}
            </div>
            <b>Khám phá ngay <ArrowRight /></b>
          </div>
        </Link>
        <div className="winter-tabs">
          {tabs.map(c => <button key={c.slug} aria-pressed={c.slug === current.slug} onClick={() => setSelected(c.slug)}>
            {c.tab}<span>{c.offer}</span>
          </button>)}
        </div>
      </section>
      <SideSale side="right" item={byGroup("ghe-gaming")[0]} />
    </div>
    <div className="winter-benefits">
      {benefits.map(({title, emphasis, icon: Icon, path},i) => <Link key={emphasis} to={path}>
        <div>{title}<b>{emphasis}</b><small>{i === 3 ? "Đơn laptop từ 10 triệu" : "Xem chi tiết →"}</small></div>
        <span><Icon strokeWidth={1.8} /></span>
      </Link>)}
    </div>
    <nav className="market-categories" aria-label="Sản phẩm theo danh mục">
      {home.groups.map(({group, products}) => products.length > 0 &&
        <Link key={group.code} to={groupLink(group.code)}><CatalogImage item={products[0]} />{group.name}</Link>)}
    </nav>
  </>;
}
