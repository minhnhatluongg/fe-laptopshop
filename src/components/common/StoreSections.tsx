import { ArrowUpRight, ShoppingBag } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type SectionTitleProps = {
  label: string;
  title: ReactNode;
  image?: string;
  children?: ReactNode;
};

export function SectionTitle({ label, title, image, children }: SectionTitleProps) {
  return (
    <header className={`store-title ${image ? "store-title--photo" : ""}`}>
      {image && <img src={`/images/${image}.webp`} alt="" />}
      <div>
        <p className="store-kicker">{label}</p>
        <h1>{title}</h1>
        {children}
      </div>
    </header>
  );
}

export function ShopStories() {
  return (
    <section className="shop-stories" aria-label="Một ngày cùng LaptopShop">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="shop-heading text-xl font-extrabold text-gray-900 dark:text-white md:text-2xl">Một ngày cùng LaptopShop</h2>
        <Link to="/about" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-600 dark:text-brand-400">
          Khám phá câu chuyện <ArrowUpRight size={18} />
        </Link>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {[
          ["study", "study", "08:00", "Học tập"],
          ["create", "studio", "16:30", "Sáng tạo"],
          ["play", "gaming", "21:00", "Gaming"],
        ].map(([id, file, time, title]) => (
          <Link key={id} to={`/about#${id}`} className="shop-story-link">
            <img src={`/images/popout/${file}.webp`} alt="" loading="lazy" />
            <span><small>{time}</small>{title}</span>
            <ArrowUpRight aria-hidden />
          </Link>
        ))}
      </div>
    </section>
  );
}

export function EmptyBag() {
  return (
    <div className="mx-auto max-w-screen-xl px-4 py-8 md:px-8">
      <section className="empty-bag">
        <img src="/images/popout/office.webp" alt="" />
        <div>
          <ShoppingBag size={36} className="text-yellow-300" />
          <h1 className="mt-6 text-3xl font-extrabold sm:text-4xl">Giỏ hàng trống</h1>
          <p className="mb-6 mt-3 text-slate-200">Tìm chiếc laptop phù hợp với bạn.</p>
          <Link className="shop-action" to="/products">Khám phá sản phẩm <ArrowUpRight size={18} /></Link>
        </div>
      </section>
    </div>
  );
}
