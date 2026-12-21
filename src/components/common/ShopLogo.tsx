export function ShopLogo({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className="shop-logo" role="img" aria-label="LaptopShop">
      {!inverse && <img className="dark:hidden" src="/images/logo/laptopshop.svg" width="223" height="48" alt="" />}
      <img className={inverse ? "block" : "hidden dark:block"} src="/images/logo/laptopshop-dark.svg" width="223" height="48" alt="" />
    </span>
  );
}
