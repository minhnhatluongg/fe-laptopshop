import { ArrowUp, ArrowUpRight, Box, Headphones, Mail, Phone } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { ShopLogo } from "@/components/common/ShopLogo";

import { groupLink, useGearGroups } from "@/pages/public/market/Catalog";

const SHOP_LINKS = [
  { to: "/products", label: "Tất cả sản phẩm" },
  { to: "/products?category=laptop-gaming", label: "Laptop Gaming" },
  { to: "/products?category=laptop-van-phong", label: "Laptop Văn phòng" },
  { to: "/products?category=macbook", label: "MacBook" },
  { to: "/sale", label: "Khuyến mãi" },
];

const SUPPORT_LINKS = [
  { to: "/about", label: "Về LaptopShop" },
  { to: "/account/orders", label: "Đơn hàng của tôi" },
  { to: "/warranty", label: "Tra cứu bảo hành" },
  { to: "/contact", label: "Liên hệ" },
];

export function PublicFooter() {
  const groups = useGearGroups();
  const { search } = useLocation();
  const preview = import.meta.env.DEV && new URLSearchParams(search).get("preview") === "images";
  const links = preview ? SHOP_LINKS.map(({ to, label }) => {
    const query = new URLSearchParams(to.split("?")[1]);
    if (to === "/sale") query.set("sort", "discount");
    if (query.get("category") === "macbook") {
      query.delete("category");
      query.set("brand", "apple");
    }
    query.set("preview", "images");
    return { label, to: "/products?" + query.toString() };
  }) : SHOP_LINKS;
  const year = new Date().getFullYear();
  return (
    <footer className="studio-footer">
      <div className="retail-wrap">
        <div className="support-strip">
          <div>
            <Headphones size={28} />
            <h2>Cần tư vấn chọn máy?</h2>
          </div>
          <a href="tel:0798175906"><Phone size={17} />0798 175 906</a>
          <Link to="/contact">Gặp tư vấn viên <ArrowUpRight size={17} /></Link>
        </div>
        <div className="footer-links">
          <div>
            <Link to="/" aria-label="LaptopShop"><ShopLogo inverse /></Link>
            <p>Hà Nội, Việt Nam<br />8:00 – 22:00 mỗi ngày</p>
            <a href="mailto:minhnhatluongwork@gmail.com"><Mail size={16} />minhnhatluongwork@gmail.com</a>
            <a className="updates-link" href="mailto:minhnhatluongwork@gmail.com?subject=Đăng%20ký%20nhận%20ưu%20đãi%20LaptopShop">Đăng ký ưu đãi qua email <ArrowUpRight size={15} /></a>
          </div>
          <FooterColumn title="Mua sắm" links={[...links, ...groups.map(s => ({ label: s.name, to: groupLink(s.code) }))]} />
          <FooterColumn title="Hỗ trợ" links={[...SUPPORT_LINKS, { to: "/blog", label: "Góc công nghệ" }]} />
          <a href="/showroom/index.html" className="footer-tour">
            <img src="/images/marketing/aisle.webp" alt="" loading="lazy" />
            <span><Box size={19} />Showroom 3D <ArrowUpRight size={19} /></span>
          </a>
        </div>
        <div className="footer-base">
          <span>© {year} LaptopShop</span>
          <div><b>VISA</b><b>Mastercard</b><b>JCB</b></div>
          <button onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })}>
            Đầu trang <ArrowUp size={16} />
          </button>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, links }: { title: string; links: typeof SHOP_LINKS }) {
  return (
    <div>
      <h3>{title}</h3>
      {links.map(link => <Link key={link.label} to={link.to}>{link.label}</Link>)}
    </div>
  );
}
