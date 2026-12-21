import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { productDetailApi } from "@/api";
import { cartApi } from "@/api/cart.api";
import { giftApi, type ProductGiftItemDto } from "@/api/gift.api";
import { commerceError } from "./useCheckout";
import { emitCartUpdated, flyToCart } from "@/utils/cartEvents";
import { guestCart } from "@/utils/guestCart";
import type {
  CurrentUserContext,
  ProductComment,
  ProductDetail,
  ProductReview,
} from "@/api/types";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/components/ui/ConfirmModal";
import { Badge } from "@/components/ui/Badge";
import { formatVND, formatDateTime, formatDiscount } from "@/utils/format";
import { getImageUrl, IMAGE_PLACEHOLDER } from "@/utils/image";
import { cn } from "@/utils/cn";

/* -------------------------------------------------------------------------- */
/*  Trang chi tiết sản phẩm                                                  */
/*                                                                            */
/*  - Lấy chi tiết + thông số + review + comment.                            */
/*  - Comment: bất kỳ user đã login. Hiển thị nhãn "Đã mua hàng" nếu user    */
/*    đã từng mua CHÍNH sản phẩm này (User A mua SP A → SP A "đã mua";       */
/*    User A mua SP B → SP A vẫn "chưa mua"). Nếu chưa login → "Chưa đăng    */
/*    nhập".                                                                  */
/*  - Review: chỉ user đã mua mới được tạo (backend enforce).                */
/*  - Mỗi comment/review hiển thị danh hiệu (LoyaltyTierName) từ UserLoyalty.*/
/* -------------------------------------------------------------------------- */

const ADMIN_ROLES = ["Admin", "Manager"];

export default function ProductDetailPage() {
  const navigate = useNavigate();
  const { slug } = useParams<{ slug: string }>();
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  // Param có thể là slug ("apple-macbook-pro-...") hoặc id ("1") — hỗ trợ cả hai.
  const isNumericId = !!slug && /^\d+$/.test(slug);
  const numericId = isNumericId ? Number(slug) : null;

  const [productId, setProductId] = useState<number | null>(numericId);
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [context, setContext] = useState<CurrentUserContext | null>(null);
  const [comments, setComments] = useState<ProductComment[]>([]);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [activeImage, setActiveImage] = useState<string>("");
  const [loading, setLoading] = useState(true);

  // Form states
  const [commentText, setCommentText] = useState("");
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewText, setReviewText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // ----- Reload toàn bộ dữ liệu chi tiết qua slug HOẶC id -----
  const reloadAll = useCallback(async () => {
    if (!slug) return;
    const [detail, ctx, cmts, rvs] = isNumericId
      ? await Promise.all([
          productDetailApi.getDetail(Number(slug)),
          productDetailApi.getContext(Number(slug)),
          productDetailApi.getComments(Number(slug)),
          productDetailApi.getReviews(Number(slug)),
        ])
      : await Promise.all([
          productDetailApi.getDetailBySlug(slug),
          productDetailApi.getContextBySlug(slug),
          productDetailApi.getCommentsBySlug(slug),
          productDetailApi.getReviewsBySlug(slug),
        ]);
    setProduct(detail);
    setProductId(detail.id); // luôn lấy id thật từ response để POST comment/review
    setContext(ctx);
    setComments(cmts);
    setReviews(rvs);
    const main = detail.images?.find((i) => i.isMain) ?? detail.images?.[0];
    setVariantId(detail.defaultVariantId ?? null);
    setQty(1);
    setActiveImage(detail.imageUrl || main?.imageUrl || detail.mainImageUrl || "");
  }, [slug, isNumericId]);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    reloadAll()
      .catch((e: unknown) => {
        const msg = e instanceof Error ? e.message : "Lỗi tải dữ liệu";
        toast.error("Không tải được trang chi tiết", msg);
      })
      .finally(() => setLoading(false));
  }, [slug, reloadAll]); // eslint-disable-line react-hooks/exhaustive-deps

  const finalPrice = useMemo(() => {
    if (!product) return 0;
    if (product.finalPrice != null) return product.finalPrice;
    return product.discount
      ? Math.round(product.price * (1 - product.discount / 100))
      : product.price;
  }, [product]);

  const canDelete = (ownerId: number | null | undefined) =>
    !!user && (user.id === ownerId || ADMIN_ROLES.includes(user.role));

  // ----- Variants -----
  const [variantId, setVariantId] = useState<number | null>(null);
  const [gifts, setGifts] = useState<ProductGiftItemDto[]>([]);
  useEffect(() => {
    if (!productId) return;
    giftApi.getByProduct(productId).then(setGifts).catch(() => setGifts([]));
  }, [productId]);

  const variants = product?.variants ?? [];
  const selectedVariant = variants.find(v => v.id === variantId);
  const needsVariant = product?.hasVariants && !selectedVariant;
  const effectivePrice = selectedVariant?.finalPrice ?? null;
  const effectiveCompare = selectedVariant?.listPrice;
  const available = selectedVariant?.isAvailable ?? product?.isAvailable ?? !!product?.inStock;
  const stock = selectedVariant && variants.length > 1 ? null : product?.inStock;

  // ----- Cart -----
  const [qty, setQty] = useState(1);
  const [addingToCart, setAddingToCart] = useState(false);
  const addBtnRef = useRef<HTMLButtonElement>(null);

  const handleAddToCart = async (buyNow = false) => {
    if (!productId || needsVariant || !available || addingToCart) return;
    setAddingToCart(true);
    try {
      if (isAuthenticated) {
        await cartApi.addItem(productId, qty, variantId);
        emitCartUpdated(qty);
      } else {
        // GUEST — lưu local, không gọi API
        guestCart.add(productId, qty, variantId);
        toast.info(
          "🎁 Đăng ký để nhận ưu đãi",
          "Thành viên được tặng coupon và tích điểm khi mua hàng.",
        );
      }
      flyToCart(addBtnRef.current);
      toast.success("Đã thêm vào giỏ hàng!", product?.name);
      if (buyNow) navigate("/cart");
    } catch (e) {
      toast.error("Thêm vào giỏ thất bại", commerceError(e).message);
    } finally {
      setAddingToCart(false);
    }
  };

  // ----- Actions -----
  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !commentText.trim()) return;
    setSubmitting(true);
    try {
      await productDetailApi.createComment({
        productId,
        content: commentText.trim(),
      });
      setCommentText("");
      const fresh = await productDetailApi.getComments(productId);
      setComments(fresh);
      toast.success("Đã đăng bình luận");
    } catch (e: unknown) {
      toast.error("Không gửi được bình luận", e instanceof Error ? e.message : "");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !reviewRating) {
      toast.warning("Vui lòng chọn số sao");
      return;
    }
    setSubmitting(true);
    try {
      await productDetailApi.createReview({
        productId,
        rating: reviewRating,
        comment: reviewText.trim() || null,
      });
      setReviewRating(0);
      setReviewText("");
      const [detail, rvs] = await Promise.all([
        productDetailApi.getDetail(productId),
        productDetailApi.getReviews(productId),
      ]);
      setProduct(detail);
      setReviews(rvs);
      toast.success("Cảm ơn bạn đã đánh giá!");
    } catch (e: unknown) {
      toast.error("Không gửi được đánh giá", e instanceof Error ? e.message : "");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteComment = async (id: number) => {
    if (!productId) return;
    if (!await confirm({ title: "Xóa bình luận này?", message: "Bình luận sẽ bị xoá vĩnh viễn.", variant: "danger", confirmLabel: "Xoá", cancelLabel: "Huỷ" })) return;
    try {
      await productDetailApi.deleteComment(id);
      setComments(await productDetailApi.getComments(productId));
    } catch (e: unknown) {
      toast.error("Xóa thất bại", e instanceof Error ? e.message : "");
    }
  };

  const handleDeleteReview = async (id: number) => {
    if (!productId) return;
    if (!await confirm({ title: "Xóa đánh giá này?", message: "Đánh giá sẽ bị xoá vĩnh viễn.", variant: "danger", confirmLabel: "Xoá", cancelLabel: "Huỷ" })) return;
    try {
      await productDetailApi.deleteReview(id);
      const [detail, rvs] = await Promise.all([
        productDetailApi.getDetail(productId),
        productDetailApi.getReviews(productId),
      ]);
      setProduct(detail);
      setReviews(rvs);
    } catch (e: unknown) {
      toast.error("Xóa thất bại", e instanceof Error ? e.message : "");
    }
  };

  /* -------------------- RENDER -------------------- */

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-brand-500" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-screen-md px-4 py-12 text-center text-gray-500">
        Không tìm thấy sản phẩm.
      </div>
    );
  }

  const gear = product.groupCode && product.groupCode !== "laptop";
  const discount = gear ? product.discountPercent : product.discount;
  const specRows: Array<[string, string]> = gear && product.specs?.length
    ? product.specs.map(spec => [spec.name, spec.display])
    : product.specification
    ? ([
        ["CPU", product.specification.cpu],
        ["RAM", product.specification.ram],
        ["Ổ cứng", product.specification.storage],
        ["GPU", product.specification.gpu],
        ["Màn hình", product.specification.screen],
        ["Hệ điều hành", product.specification.os],
        ["Cổng kết nối", product.specification.ports],
        ["Trọng lượng", product.specification.weight],
        ["Pin", product.specification.battery],
      ].filter(([, v]) => !!v) as Array<[string, string]>)
    : [];

  return (
    <div className="mx-auto max-w-screen-xl px-4 py-8 md:px-8">
      {/* ─── Card sản phẩm ────────────────────────────────────────── */}
      <Link className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-brand-600 dark:text-brand-400" to={gear ? "/gear/" + product.groupCode : "/products"}>← {gear ? product.categoryName : "Tất cả sản phẩm"}</Link>
      <div className="grid gap-7 rounded-3xl border border-gray-200 bg-white p-4 shadow-theme-sm sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] dark:border-gray-800 dark:bg-gray-900">
        {/* Gallery */}
        <div className="lg:sticky lg:top-24 lg:self-start">
          <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-white p-3 ring-1 ring-slate-200">
            <img
              src={activeImage ? getImageUrl(activeImage) : IMAGE_PLACEHOLDER}
              alt={product.name}
              className="h-full w-full object-contain"
              onError={(e) => {
                (e.target as HTMLImageElement).src = IMAGE_PLACEHOLDER;
              }}
            />
          </div>
          {product.images?.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {product.images.map((img) => (
                <button
                  key={img.id}
                  onClick={() => img.imageUrl && setActiveImage(img.imageUrl)}
                  className={cn(
                    "h-16 w-16 overflow-hidden rounded-lg border-2 transition",
                    activeImage === img.imageUrl
                      ? "border-brand-500"
                      : "border-transparent hover:border-gray-300",
                  )}
                >
                  <img
                    src={getImageUrl(img.imageUrl)}
                    alt={img.altText ?? ""}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info */}
        <div>
          <div className="text-theme-sm text-gray-500 dark:text-gray-400">
            {[product.brandName, product.categoryName].filter(Boolean).join(" • ")}
          </div>
          <h1 className="mt-2 font-be-vietnam text-2xl font-extrabold text-gray-900 xl:text-3xl dark:text-white">
            {product.name}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <StarRow value={Math.round(product.averageRating)} />
            <span className="font-medium text-gray-900 dark:text-white">
              {product.averageRating.toFixed(1)}
            </span>
            <span className="text-theme-sm text-gray-500">
              ({product.totalReviews} đánh giá • {product.totalComments} bình luận)
            </span>
          </div>

          <div className="mt-5 flex flex-wrap items-baseline gap-3 rounded-2xl bg-brand-50 px-4 py-3 dark:bg-brand-500/10">
            <span className="text-3xl font-bold text-error-500">
              {formatVND(effectivePrice ?? finalPrice)}
            </span>
            {effectivePrice != null ? (
              effectiveCompare != null && effectiveCompare > effectivePrice ? (
                <>
                  <span className="text-lg text-gray-400 line-through">{formatVND(effectiveCompare)}</span>
                  {!!selectedVariant?.discountPercent && <Badge color="error" variant="light">-{selectedVariant.discountPercent}%</Badge>}
                </>
              ) : null
            ) : discount ? (
              <>
                <span className="text-lg text-gray-400 line-through">{formatVND(gear ? product.listPrice : product.price)}</span>
                <Badge color="error" variant="light">-{formatDiscount(discount)}</Badge>
              </>
            ) : null}
          </div>

          <div className="mt-3 flex items-center gap-3">
            {available ? (
              <Badge color="success" variant="light">Còn hàng{stock != null && " (" + stock + ")"}</Badge>
            ) : (
              <Badge color="error" variant="light">Hết hàng</Badge>
            )}
          </div>

          {/* ─── Variant selector ────────────────────────────── */}
          {(variants.length > 1 || needsVariant) && (
            <div className="mt-5">
              <p className="text-sm font-medium">Chọn phiên bản</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {variants.map(v => (
                  <button key={v.id} type="button" disabled={!v.isAvailable} aria-pressed={variantId === v.id}
                    className="rounded-lg border px-3 py-2 text-sm aria-pressed:border-brand-500 aria-pressed:text-brand-600 disabled:opacity-50"
                    onClick={() => {
                      setVariantId(v.id);
                      setQty(1);
                      setActiveImage(v.imageUrl || product.imageUrl || product.images?.find(i => i.isMain)?.imageUrl || product.images?.[0]?.imageUrl || "");
                    }}>
                    {v.options?.map(o => o.attributeName + " " + o.value).join(" · ") || v.name || v.sku}
                    {!v.isAvailable && " (Hết hàng)"}
                  </button>
                ))}
              </div>
              {needsVariant && <p className="mt-2 text-sm text-error-500">Vui lòng chọn phiên bản trước khi thêm vào giỏ.</p>}
            </div>
          )}

          {available && !needsVariant && (
            <div className="mt-5 space-y-3">
              {/* Quantity stepper */}
              <div className="flex items-center gap-3">
                <span className="text-theme-sm font-medium text-gray-700 dark:text-gray-300">Số lượng:</span>
                <div className="flex items-center rounded-xl border border-gray-200 dark:border-gray-700">
                  <button type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="flex h-10 w-10 items-center justify-center text-gray-500 hover:bg-gray-50 dark:hover:bg-white/5 rounded-l-xl text-lg">−</button>
                  <span className="w-10 text-center text-theme-sm font-semibold text-gray-800 dark:text-white">{qty}</span>
                  <button type="button"
                    onClick={() => setQty((q) => Math.min(stock ?? 99, q + 1))}
                    className="flex h-10 w-10 items-center justify-center text-gray-500 hover:bg-gray-50 dark:hover:bg-white/5 rounded-r-xl text-lg">+</button>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-col gap-3 sm:flex-row">
                <button ref={addBtnRef} type="button"
                  onClick={() => void handleAddToCart()}
                  disabled={addingToCart}
                  className="btn-press flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-brand-500 text-base font-semibold text-brand-600 transition-all hover:bg-brand-50 active:bg-brand-100 disabled:opacity-60 dark:border-brand-400 dark:text-brand-400 dark:hover:bg-brand-500/10 dark:active:bg-brand-500/20 select-none">
                  {addingToCart ? (
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-300 border-t-brand-500" />
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
                      <path d="M1 1h4l2.68 13.39A2 2 0 0 0 9.62 16h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
                    </svg>
                  )}
                  Thêm vào giỏ
                </button>
                <button type="button" disabled={addingToCart}
                  className="btn-press flex h-12 flex-1 items-center justify-center rounded-xl bg-brand-500 text-base font-semibold text-white shadow-sm transition-all hover:bg-brand-600 hover:shadow-brand-500/30 hover:shadow-md active:bg-brand-700 active:shadow-none select-none"
                  onClick={() => void handleAddToCart(true)}>
                  Mua ngay
                </button>
              </div>
            </div>
          )}

          {product.description && (
            <p className="mt-4 whitespace-pre-line text-theme-sm text-gray-600 dark:text-gray-300">
              {product.description}
            </p>
          )}

          {/* Context viewer */}
          <ContextBanner ctx={context} />
        </div>
      </div>

      {/* ─── 🎁 Quà tặng kèm ─────────────────────────────────────── */}
      {gifts.length > 0 && (
        <Section title={`🎁 Quà tặng kèm (${gifts.length})`}>
          <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {gifts.map((g) => (
              <li key={g.id}
                className="flex gap-3 rounded-xl border border-purple-200 bg-purple-50/40 p-3 dark:border-purple-500/30 dark:bg-purple-500/5">
                {/* Image — fallback to Gift icon if no image */}
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-white dark:bg-gray-800 flex items-center justify-center">
                  {g.giftImageUrl ? (
                    <img
                      src={getImageUrl(g.giftImageUrl)}
                      onError={(e) => {
                        const img = e.target as HTMLImageElement;
                        img.style.display = "none";
                        const parent = img.parentElement;
                        if (parent) parent.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#a855f7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>';
                      }}
                      alt={g.giftName}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 12 20 22 4 22 4 12"/>
                      <rect x="2" y="7" width="20" height="5"/>
                      <line x1="12" y1="22" x2="12" y2="7"/>
                      <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/>
                      <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>
                    </svg>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="line-clamp-2 text-theme-sm font-semibold text-gray-900 dark:text-white">
                    {g.giftName || "Quà tặng"}
                  </p>
                  <p className="mt-1 text-theme-xs text-gray-500">
                    SL: <strong>{g.quantity}</strong>
                    {g.note ? <> · {g.note}</> : null}
                    {g.stock > 0 && (
                      <span className="ml-1 text-gray-400">· Kho: {g.stock}</span>
                    )}
                  </p>
                  <div className="mt-1.5">
                    {g.giftPrice === 0 ? (
                      <Badge color="error" variant="solid">MIỄN PHÍ</Badge>
                    ) : (
                      <span className="text-theme-sm font-bold text-purple-600 dark:text-purple-400">
                        +{formatVND(g.giftPrice)}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-theme-xs text-gray-500">
            🎁 Quà tặng sẽ được tự động thêm vào đơn hàng khi bạn mua sản phẩm này.
          </p>
        </Section>
      )}

      {/* ─── Thông số kỹ thuật ─────────────────────────────────────── */}
      <Section title="Thông số kỹ thuật">
        {specRows.length === 0 ? (
          <p className="text-theme-sm text-gray-500">Chưa có thông số.</p>
        ) : (
          <table className="w-full text-theme-sm">
            <tbody>
              {specRows.map(([k, v]) => (
                <tr key={k} className="border-b border-gray-100 dark:border-gray-800">
                  <td className="w-48 py-2.5 font-medium text-gray-500">{k}</td>
                  <td className="py-2.5 text-gray-900 dark:text-white">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      {/* ─── Đánh giá ──────────────────────────────────────────────── */}
      <Section title={`Đánh giá (${product.totalReviews})`}>
        {context?.canReview ? (
          <form
            onSubmit={handleSubmitReview}
            className="mb-6 rounded-xl bg-gray-50 p-4 dark:bg-gray-800/40"
          >
            <div className="mb-2 text-theme-sm font-medium">Đánh giá của bạn:</div>
            <StarInput value={reviewRating} onChange={setReviewRating} />
            <textarea
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Chia sẻ trải nghiệm của bạn về sản phẩm..."
              className="mt-3 min-h-[80px] w-full rounded-lg border border-gray-200 px-3 py-2 text-theme-sm focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900"
            />
            <div className="mt-3 text-right">
              <button
                type="submit"
                disabled={submitting || !reviewRating}
                className="rounded-lg bg-brand-500 px-5 py-2 text-theme-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
              >
                Gửi đánh giá
              </button>
            </div>
          </form>
        ) : !context?.isAuthenticated ? (
          <InfoBanner>Vui lòng đăng nhập để đánh giá sản phẩm.</InfoBanner>
        ) : (
          <InfoBanner tone="warning">
            Bạn cần MUA và NHẬN sản phẩm này trước khi đánh giá.
          </InfoBanner>
        )}

        {reviews.length === 0 ? (
          <EmptyHint>Chưa có đánh giá nào.</EmptyHint>
        ) : (
          <ul>
            {reviews.map((r) => (
              <li
                key={r.id}
                className="flex gap-3 border-b border-gray-100 py-4 last:border-b-0 dark:border-gray-800"
              >
                <Avatar url={r.userAvatarUrl} name={r.userFullName} />
                <div className="flex-1">
                  <HeaderLine
                    name={r.userFullName}
                    time={r.createdAt}
                    badges={
                      <>
                        {r.loyaltyTierName && (
                          <Badge color="warning" variant="light">
                            ★ {r.loyaltyTierName}
                          </Badge>
                        )}
                        {r.isVerifiedPurchase && (
                          <Badge color="info" variant="light">
                            ✓ Mua hàng đã xác minh
                          </Badge>
                        )}
                      </>
                    }
                  />
                  <div className="mt-1">
                    <StarRow value={r.rating ?? 0} />
                  </div>
                  {r.comment && (
                    <p className="mt-1.5 text-theme-sm text-gray-700 dark:text-gray-200">
                      {r.comment}
                    </p>
                  )}
                  {canDelete(r.userId) && (
                    <button
                      onClick={() => void handleDeleteReview(r.id)}
                      className="mt-1 text-theme-xs text-error-500 hover:underline"
                    >
                      Xóa
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* ─── Bình luận ─────────────────────────────────────────────── */}
      <Section title={`Bình luận (${product.totalComments})`}>
        {context?.canComment ? (
          <form
            onSubmit={handleSubmitComment}
            className="mb-6 rounded-xl bg-gray-50 p-4 dark:bg-gray-800/40"
          >
            <textarea
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Viết bình luận của bạn..."
              required
              className="min-h-[70px] w-full rounded-lg border border-gray-200 px-3 py-2 text-theme-sm focus:border-brand-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900"
            />
            <div className="mt-3 text-right">
              <button
                type="submit"
                disabled={submitting || !commentText.trim()}
                className="rounded-lg bg-brand-500 px-5 py-2 text-theme-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
              >
                Gửi bình luận
              </button>
            </div>
          </form>
        ) : (
          <InfoBanner>Vui lòng đăng nhập để bình luận.</InfoBanner>
        )}

        {comments.length === 0 ? (
          <EmptyHint>Chưa có bình luận nào.</EmptyHint>
        ) : (
          <ul>
            {comments.map((c) => (
              <li
                key={c.id}
                className="flex gap-3 border-b border-gray-100 py-4 last:border-b-0 dark:border-gray-800"
              >
                <Avatar url={c.userAvatarUrl} name={c.userFullName} />
                <div className="flex-1">
                  <HeaderLine
                    name={c.userFullName}
                    time={c.createdAt}
                    badges={
                      <>
                        {c.loyaltyTierName && (
                          <Badge color="warning" variant="light">
                            ★ {c.loyaltyTierName}
                          </Badge>
                        )}
                        {c.hasPurchasedThisProduct ? (
                          <Badge color="success" variant="light">
                            ✓ Đã mua hàng
                          </Badge>
                        ) : (
                          <Badge color="light" variant="light">
                            Chưa mua
                          </Badge>
                        )}
                      </>
                    }
                  />
                  <p className="mt-1 text-theme-sm text-gray-700 dark:text-gray-200">
                    {c.content}
                  </p>
                  {canDelete(c.userId) && (
                    <button
                      onClick={() => void handleDeleteComment(c.id)}
                      className="mt-1 text-theme-xs text-error-500 hover:underline"
                    >
                      Xóa
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

/* ============================ Sub-components ============================ */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-6 rounded-2xl bg-white p-6 shadow-sm dark:bg-gray-900">
      <h2 className="mb-4 border-b border-gray-100 pb-3 text-lg font-semibold text-gray-900 dark:border-gray-800 dark:text-white">
        {title}
      </h2>
      {children}
    </div>
  );
}

function StarRow({ value }: { value: number }) {
  return (
    <span className="text-warning-500">
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={i <= value ? "" : "text-gray-300 dark:text-gray-600"}>
          ★
        </span>
      ))}
    </span>
  );
}

function StarInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="inline-flex gap-1 text-2xl">
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          onClick={() => onChange(i)}
          className={cn(
            "transition",
            i <= value ? "text-warning-500" : "text-gray-300 hover:text-warning-300",
          )}
        >
          ★
        </button>
      ))}
    </div>
  );
}

function Avatar({ url, name }: { url?: string | null; name?: string | null }) {
  if (url) {
    return (
      <img
        src={getImageUrl(url)}
        alt=""
        className="h-10 w-10 shrink-0 rounded-full object-cover"
      />
    );
  }
  const initial = (name ?? "?").trim().charAt(0).toUpperCase();
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-500 text-sm font-semibold text-white">
      {initial}
    </div>
  );
}

function HeaderLine({
  name,
  time,
  badges,
}: {
  name?: string | null;
  time?: string | null;
  badges: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-theme-sm font-semibold text-gray-900 dark:text-white">
        {name ?? "Người dùng"}
      </span>
      {badges}
      {time && <span className="text-theme-xs text-gray-400">{formatDateTime(time)}</span>}
    </div>
  );
}

function ContextBanner({ ctx }: { ctx: CurrentUserContext | null }) {
  if (!ctx) return null;
  if (!ctx.isAuthenticated) {
    return (
      <div className="mt-4 inline-flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-1.5 text-theme-xs text-gray-600 dark:bg-gray-800 dark:text-gray-300">
        <span>Bạn đang xem với tư cách</span>
        <Badge color="light" variant="light">Khách (chưa đăng nhập)</Badge>
      </div>
    );
  }
  return (
    <div className="mt-4 inline-flex flex-wrap items-center gap-2 rounded-lg bg-gray-100 px-3 py-1.5 text-theme-xs text-gray-600 dark:bg-gray-800 dark:text-gray-300">
      <span>Xin chào, <strong>{ctx.fullName}</strong></span>
      {ctx.loyaltyTierName && (
        <Badge color="warning" variant="light">★ {ctx.loyaltyTierName}</Badge>
      )}
      {ctx.hasPurchasedThisProduct ? (
        <Badge color="success" variant="light">✓ Bạn đã mua sản phẩm này</Badge>
      ) : (
        <Badge color="light" variant="light">Bạn chưa mua sản phẩm này</Badge>
      )}
    </div>
  );
}

function InfoBanner({
  children,
  tone = "info",
}: {
  children: React.ReactNode;
  tone?: "info" | "warning";
}) {
  return (
    <div
      className={cn(
        "mb-5 rounded-lg px-4 py-3 text-theme-sm",
        tone === "warning"
          ? "bg-warning-50 text-warning-700 dark:bg-warning-500/10 dark:text-warning-400"
          : "bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400",
      )}
    >
      {children}
    </div>
  );
}

function EmptyHint({ children }: { children: React.ReactNode }) {
  return (
    <p className="py-6 text-center text-theme-sm text-gray-500">{children}</p>
  );
}
