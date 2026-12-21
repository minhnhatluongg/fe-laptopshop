import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { Product } from "@/api/types";
import { guestCart } from "@/utils/guestCart";
import { cartApi } from "@/api/cart.api";
import { emitCartUpdated, flyToCart } from "@/utils/cartEvents";
import { useToast } from "@/context/ToastContext";
import { commerceError } from "./useCheckout";
import { useAuth } from "@/context/AuthContext";

export function useShopping(preview: boolean, itemUrl: (p: Product) => string) {
  const toast = useToast();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [selected, setSelected] = useState<Product[]>([]);

  // Direct links for the local showroom demo only. Never resolve sample IDs against the API.
  const [params] = useSearchParams();
  const compareSlugs = preview ? params.get("compare") : null;
  useEffect(() => {
    if (!import.meta.env.DEV || !compareSlugs) return;
    let active = true;
    void import("./homePreview").then(({ products }) => {
      const picks = [...new Set(compareSlugs.split(","))].slice(0, 3)
        .map(slug => products.find(p => p.slug === slug)).filter((p): p is Product => !!p);
      if (active && picks.length >= 2) setSelected(picks);
    });
    return () => { active = false; };
  }, [compareSlugs]);

  async function handleAddToCart(product: Product, button: HTMLElement) {
    if (preview || product.id <= 0) return;
    if (product.hasVariants && product.defaultVariantId == null) {
      navigate(itemUrl(product));
      return;
    }
    try {
      if (isAuthenticated) {
        await cartApi.addItem(product.id, 1, product.defaultVariantId);
        emitCartUpdated(1);
      } else {
        guestCart.add(product.id, 1, product.defaultVariantId);
      }
      flyToCart(button);
      toast.success("Đã thêm vào giỏ hàng!", product.name);
    } catch (e) {
      toast.error("Thêm thất bại", commerceError(e).message);
    }
  }

  function compare(product: Product) {
    if (selected.some(p => p.id === product.id)) setSelected(selected.filter(p => p.id !== product.id));
    else if (selected.length < 3) setSelected([...selected, product]);
    else toast.info("Đã chọn 3 laptop", "Bỏ chọn một máy để so sánh máy khác.");
  }
  const controls = { selected, compare, itemUrl, onAdd: preview ? undefined : handleAddToCart };
  return { controls, clear: () => setSelected([]) };
}
