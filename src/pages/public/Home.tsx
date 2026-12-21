import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, BriefcaseBusiness, CreditCard, Gamepad2, GraduationCap, PenTool, RefreshCw, ShieldCheck, Truck } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useShopping } from "./useShopping";
import { Comparison, priceOf, RetailShelf } from "./RetailShelf";
import { ShopBanners } from "@/components/common/ShopBanners";
import { ShopStories } from "@/components/common/StoreSections";
import { AboutShop, Promotions } from "@/components/common/ShopMarketing";
import { bannerApi, type BannerDto } from "@/api/banner.api";
import { brandApi } from "@/api/brand.api";
import { categoryApi } from "@/api/category.api";
import { productApi } from "@/api/product.api";
import type { Brand, Category, Product } from "@/api/types";
import { formatVND } from "@/utils/format";

import { MarketLinks, WinterMarket } from "./market/Market";
import { CatalogShelves } from "./market/Catalog";
import { catalogApi, type CatalogHome } from "@/api/catalog.api";

const uses = [
  { key: "gaming", name: "Gaming", icon: Gamepad2, pattern: /gaming|choi-game/ },
  { key: "air", name: "Văn phòng", icon: BriefcaseBusiness, pattern: /van-phong|notebook|office/ },
  { key: "studio", name: "Đồ họa", icon: PenTool, pattern: /do-hoa|thiet-ke|studio/ },
  { key: "study", name: "Học tập", icon: GraduationCap, pattern: /hoc-tap|sinh-vien|student/ },
];

const services = [
  { icon: BadgeCheck, text: "Hàng chính hãng" },
  { icon: ShieldCheck, text: "Bảo hành 24 tháng" },
  { icon: RefreshCw, text: "Đổi mới 30 ngày" },
  { icon: Truck, text: "Freeship từ 10 triệu" },
  { icon: CreditCard, text: "Trả góp 0%" },
];

function categoryLinks(categories: Category[], catalogUrl: string) {
  const links: Record<string, string> = {};
  for (const { key, pattern } of uses) {
    const category = categories.find(c => c.isActive !== false && pattern.test(c.slug));
    if (category) links[key] = catalogUrl + "category=" + encodeURIComponent(category.slug);
  }
  return links;
}

export default function HomePage() {
  const [params] = useSearchParams();
  const preview = import.meta.env.DEV && params.get("preview") === "images";
  return <Storefront key={preview ? "preview" : "live"} preview={preview} />;
}

function Storefront({ preview }: { preview: boolean }) {
  const [demo, setDemo] = useState<typeof import("./homePreview")>();
  const [home, setHome] = useState<CatalogHome | null>();
  const [apiError, setApiError] = useState(false);
  const [banners, setBanners] = useState<BannerDto[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [newProducts, setNewProducts] = useState<Product[]>([]);
  const [dealProducts, setDealProducts] = useState<Product[]>([]);
  const [gaming, setGaming] = useState<Product[]>([]);
  const [office, setOffice] = useState<Product[]>([]);

  useEffect(() => {
    let mounted = true;
    catalogApi.home().then(data => {
      if (mounted) setHome(data);
    }).catch(() => { if (mounted) setHome(null); });

    const load = async () => {
      if (import.meta.env.DEV && preview) {
        const data = await import("./homePreview");
        if (!mounted) return;
        setBrands(data.brands);
        setCategories(data.catalogCategories);
        setNewProducts(data.products);
        setDealProducts(data.products);
        setGaming(data.catalog("laptop-gaming", "", "", "", 1, 10).items);
        setOffice(data.catalog("laptop-van-phong", "", "", "", 1, 10).items);
        setDemo(data);
        setLoading(false);
        return;
      }

      const [top, makers, cats, fresh, discounts] = await Promise.all([
        bannerApi.getActive("HOMEPAGE_TOP").catch(() => []),
        brandApi.getActive().catch(() => []),
        categoryApi.getAll({ pageSize: 50 }).catch(() => null),
        productApi.getAll({ pageSize: 12, sortBy: "createdAt", sortOrder: "desc", isActive: true }).catch(() => null),
        productApi.getAll({ pageSize: 12, minDiscount: 1, sortBy: "discount", sortOrder: "desc", isActive: true }).catch(() => null),
      ]);
      if (!mounted) return;
      setApiError(!fresh && !discounts);
      setBanners(top ?? []);
      setBrands(makers ?? []);
      setCategories(cats?.items ?? []);
      setNewProducts(fresh?.items ?? []);
      setDealProducts(discounts?.items ?? []);
      setLoading(false);
      await Promise.all(uses.slice(0, 2).map(async ({ key, pattern }) => {
        const category = cats?.items?.find(c => c.isActive !== false && pattern.test(c.slug));
        if (!category) return;
        const result = await productApi.getAll({ pageSize: 8, categoryId: category.id, isActive: true }).catch(() => null);
        if (mounted && result?.items) (key === "gaming" ? setGaming : setOffice)(result.items);
      }));
    };
    void load();
    return () => { mounted = false; };
  }, [preview]);

  useEffect(() => {
    if (!loading && window.location.hash === "#brands") document.getElementById("brands")?.scrollIntoView();
  }, [loading]);

  const catalog = preview ? "/products?preview=images&" : "/products?";
  const links = categoryLinks(categories, catalog);
  const all = [...new Map([...newProducts, ...dealProducts, ...gaming, ...office].map(p => [p.id, p])).values()];
  const deals = all.filter(p => (p.discount ?? 0) > 0 && p.inStock !== 0)
    .sort((a, b) => (b.discount ?? 0) - (a.discount ?? 0));
  const offer = deals[0];
  const discount = offer?.discountPercent ?? offer?.discount ?? undefined;
  const hasGearProducts = home?.groups.some(section => section.group.code !== "laptop" && section.products.some(item => item.isAvailable));
  const gift = all.find(p => p.hasGifts && p.inStock !== 0);
  const light = demo ? office.find(p => p.brandSlug === "apple") : office.filter(p => p.inStock !== 0).sort((a, b) => priceOf(a) - priceOf(b))[0];
  const feature = gaming.find(p => p.inStock !== 0);
  const itemUrl = (p: Product) => preview ? "/?preview=images&item=" + p.slug : "/products/" + p.slug;
  const offersUrl = preview ? catalog + "sort=discount" : "/sale";

  const { controls, clear } = useShopping(preview, itemUrl);
  return (
    <div className="shop-home retail-home">
      <h1 className="sr-only">LaptopShop · Laptop, PC và thiết bị gaming</h1>
      <MarketLinks catalog={catalog} sale={offersUrl} />
      <div className="retail-wrap retail-content">
        {demo && <demo.Offers />}
        {home && hasGearProducts && <WinterMarket home={home} sale={offersUrl} discount={discount} />}
        {((home !== undefined && !hasGearProducts) || banners.length > 0) && <div className="shop-showcase">
          <ShopBanners preview={preview} banners={banners} discount={discount}
            price={deals.length ? formatVND(Math.min(...deals.map(priceOf))) : undefined} categories={links} />
          <Promotions preview={preview} giftUrl={demo?.bonusUrl ?? (gift && itemUrl(gift))}
            lightUrl={light ? itemUrl(light) : links.air ?? catalog + "sort=price-asc"}
            lightPrice={light ? formatVND(priceOf(light)) : undefined} />
        </div>}
        {home !== undefined && !hasGearProducts && <div className="retail-services no-scrollbar">
          {services.map(({ icon: Icon, text }) => <span key={text}><Icon />{text}</span>)}
        </div>}
        {loading ? <div className="retail-skeleton" role="status" aria-label="Đang tải laptop" /> :
          !all.length && <div className="retail-error" role="status">
            {apiError ? "Không tải được sản phẩm từ máy chủ." : "Danh sách máy tạm thời chưa có."} <button onClick={() => window.location.reload()}>Tải lại</button>
          </div>}
        {!!deals.length && <RetailShelf sale products={deals} href={offersUrl} {...controls} />}
        {home && <CatalogShelves home={home} />}
        {brands.length > 0 && <nav id="brands" className="retail-brands no-scrollbar" aria-label="Mua theo thương hiệu">
          {brands.filter(b => b.slug).map(b => <Link to={catalog + "brand=" + encodeURIComponent(b.slug!)} key={b.id}>
            {/^(acer|apple|dell|msi|hp|asus|lenovo)$/.test(b.slug!) ?
              <img src={"/images/retail/" + b.slug + ".svg"} loading="lazy" alt={b.name} /> : b.name}
          </Link>)}
        </nav>}
        {!!all.length && <RetailShelf products={all} href={catalog + "sort=newest"} {...controls} />}
        {feature && <section className="retail-feature" id="gaming">
          <img src="/images/retail/feature.webp" alt="" loading="lazy" />
          <div>
            <p><Gamepad2 /> Tiêu điểm gaming</p>
            <h2>{feature.name}</h2>
            <span>{[feature.cpu, feature.gpu, feature.ram && "RAM " + feature.ram, feature.storage].filter(Boolean).join(" · ")}</span>
            <strong>{formatVND(priceOf(feature))}</strong>
            <Link to={itemUrl(feature)} className="shop-action">Khám phá máy <ArrowRight size={18} /></Link>
          </div>
        </section>}
        <ShopStories />
        <AboutShop />
        {!!controls.selected.length && <Comparison {...controls} clear={clear} />}
      </div>
    </div>
  );
}
