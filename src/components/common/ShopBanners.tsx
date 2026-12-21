import { ArrowRight, Zap } from "lucide-react";
import { Link } from "react-router-dom";
import { HeroCarousel } from "@/components/ui/Carousel";
import type { BannerDto } from "@/api/banner.api";
import { formatDiscount } from "@/utils/format";

const campaigns = [
  {
    id: "gaming", label: "Laptop gaming", title: "Bứt tốc từng trận",
    detail: "Màn hình tần số quét cao, đồ họa RTX sắc nét.",
    href: "/products?category=laptop-gaming", color: "#050a14", accent: "#70ceff",
  },
  {
    id: "air", label: "Laptop văn phòng", title: "Nhẹ bước đi xa",
    detail: "Thiết kế gọn nhẹ, pin lâu cho ngày dài di chuyển.",
    href: "/products?category=laptop-van-phong", color: "#031e22", accent: "#a0e6ff",
  },
  {
    id: "studio", label: "Laptop đồ họa", title: "Trọn từng sắc độ",
    detail: "Màn hình chuẩn màu cho thiết kế và dựng phim.",
    href: "/products?search=OLED", color: "#190211", accent: "#ff9fb4",
  },
  {
    id: "study", label: "Laptop học tập", title: "Khơi nguồn tò mò",
    detail: "Máy nhẹ, pin lâu cho buổi học trên giảng đường.",
    href: "/about#study", color: "#091c36", accent: "#ffbe74",
  },
  {
    id: "intro", label: "Về LaptopShop", title: "Chọn máy hợp bạn",
    detail: "Một ngày học, làm việc và giải trí.",
    href: "/about", color: "#07142e", accent: "#ffdc3e",
  },
];

type ShopBannersProps = {
  preview: boolean;
  banners: BannerDto[];
  discount?: number;
  price?: string;
  categories: Record<string, string>;
};

export function ShopBanners({ preview, banners, discount, price, categories }: ShopBannersProps) {
  const campaign = {
    id: "retail-launch",
    content: (
      <div className="retail-launch">
        <img src="/images/retail/launch.webp" alt="" fetchPriority="high" />
        <div>
          <p><Zap fill="currentColor" size={16} /> {discount ? "Đại tiệc công nghệ" : "Bộ sưu tập LaptopShop"}</p>
          <h2>Sắm laptop<br /><em>{discount ? "Giảm đến " + formatDiscount(discount) : "Chọn đúng gu"}</em></h2>
          <span>{price ? <>Giá chỉ từ <b>{price}</b></> : "Học tập, làm việc và gaming"}</span>
          {discount
            ? <a href="#deals" className="shop-action">Săn deal ngay <ArrowRight size={18} /></a>
            : <Link to={preview ? "/products?preview=images" : "/products"} className="shop-action">Xem laptop <ArrowRight size={18} /></Link>}
        </div>
      </div>
    ),
  };
  const slides = campaigns.map(({ id, label, title, detail, href, color, accent }, i) => {
    const destination = categories[id] ?? href;
    return {
      id: `campaign-${id}`,
      content: (
        <div className="relative h-full text-white" style={{ backgroundColor: color }}>
          <img src={`/images/popout/${id === "air" ? "office" : id}.webp`} alt="" fetchPriority="low" loading={i === 0 ? "eager" : "lazy"}
            className="popout-hero-art" />
          <div className="absolute inset-x-[6%] bottom-14 sm:inset-y-0 sm:right-[55%] sm:flex sm:flex-col sm:items-start sm:justify-center sm:pb-6">
            <p className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-[.2em] lg:text-sm" style={{ color: accent }}>
              <span className="h-0.5 w-7 bg-current" />{label}
            </p>
            <h2 className="mt-2 font-be-vietnam text-[clamp(1.6rem,4.4cqw,3.75rem)] sm:text-[clamp(1.375rem,4.35cqw,3.75rem)] font-extrabold leading-tight tracking-tight lg:mt-3">{title}</h2>
            <p className="mt-2 text-[clamp(12px,1.55cqw,16px)] leading-relaxed text-white/85">{detail}</p>
            <Link to={destination}
              className="shop-action mt-4 xl:mt-6">
              Khám phá ngay <ArrowRight size={17} aria-hidden />
            </Link>
          </div>
        </div>
      ),
    };
  });
  return <HeroCarousel banners={[campaign, ...banners, ...slides]} autoPlayMs={14000} />;
}
