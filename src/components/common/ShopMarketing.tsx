import { ArrowRight, Feather, Gift } from "lucide-react";
import { Link } from "react-router-dom";
import { ShopLogo } from "./ShopLogo";

type PromotionsProps = {
  lightUrl: string;
  lightPrice?: string;
  giftUrl?: string;
  preview: boolean;
};

export function Promotions({ lightUrl, lightPrice, giftUrl, preview }: PromotionsProps) {
  return (
    <aside className="shop-promotions" aria-label="Khuyến mãi và quà tặng">
      <Link to={lightUrl} className="shop-promo retail-light">
        <img src="/images/retail/light.webp" alt="" />
        <span><Feather size={15} /> Mỏng nhẹ</span>
        <strong>{preview ? "MacBook Air M4" : "Laptop văn phòng"}</strong>
        <span>{lightPrice ? "Từ " + lightPrice : "Xem bộ sưu tập"} <ArrowRight size={16} /></span>
      </Link>
      <Link to={giftUrl ?? "/contact"} className="shop-promo retail-gift">
        <img src="/images/retail/gift.webp" alt="" />
        <span><Gift size={16} /> {giftUrl ? "Quà tặng" : "Tư vấn"}</span>
        <strong>{preview ? "Bộ đôi gaming" : giftUrl ? "Quà kèm laptop" : "Chọn phụ kiện"}</strong>
        <span>{giftUrl ? "Xem ưu đãi" : "Liên hệ ngay"} <ArrowRight size={16} /></span>
      </Link>
    </aside>
  );
}

export function AboutShop() {
  return (
    <section id="about" className="shop-about relative isolate overflow-hidden rounded-2xl bg-[#080f24] text-white">
      <img src="/images/marketing/aisle.webp" alt="Không gian trưng bày trong showroom 3D LaptopShop" loading="lazy" className="absolute right-0 top-0 -z-10" />
      <div className="px-[6%] pb-7 sm:w-[54%] sm:py-[5%]">
        <p className="flex items-center gap-2 font-outfit text-lg font-bold">
          <ShopLogo inverse />
        </p>
        <h2 className="mt-4 font-be-vietnam text-[clamp(1.45rem,3vw,3rem)] font-extrabold leading-tight">
          Chọn máy <span className="text-[var(--shop-yellow)]">hợp bạn</span>
        </h2>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-200 lg:text-base">
          Bạn dùng máy để học, làm việc hay chơi game? LaptopShop giúp bạn chọn cấu hình vừa nhu cầu, vừa ngân sách.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-5">
          <Link to="/about" className="shop-action">Về LaptopShop <ArrowRight size={17} /></Link>
          <a href="/showroom/index.html" className="text-sm font-semibold text-yellow-300 hover:underline">Tham quan showroom 3D ↗</a>
          <Link to="/contact" className="text-sm font-semibold hover:underline">Nhận tư vấn</Link>
        </div>
      </div>
    </section>
  );
}
