import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronRight, Laptop, RotateCw, X, Zap } from "lucide-react";
import type { CatalogItem } from "@/api/catalog.api";
import { formatVND } from "@/utils/format";
import { getImageUrl } from "@/utils/image";
import "./dealWheel.css";

function pickDeals(items: CatalogItem[]) {
  const pool = [...items];
  const deals: CatalogItem[] = [];
  while (pool.length && deals.length < 8) {
    const index = Math.floor(Math.random() * pool.length);
    deals.push(pool.splice(index, 1)[0]);
  }
  return deals;
}

// Each sector is centred on its label, starting directly under the pointer.
function WheelFace({ deals }: { deals: CatalogItem[] }) {
  const step = 360 / deals.length;
  const half = Math.PI / deals.length;
  const x = 143 * Math.sin(half);
  const y = -143 * Math.cos(half);
  return (
    <svg viewBox="-160 -160 320 320" aria-hidden="true">
      <circle r="159" fill="#ffdc7e" />
      <circle r="155" fill="#9c2811" />
      {Array.from({ length: 32 }, (_, i) => (
        <circle key={i} transform={`rotate(${i * 11.25})`} cy="-150" r="3.1" fill="#fff2a4" />
      ))}
      {deals.map((deal, i) => (
        <g key={deal.id} transform={`rotate(${i * step})`}>
          <path d={`M0 0 L${-x} ${y} A143 143 0 0 1 ${x} ${y} Z`}
            fill={i % 2 ? "#ffedbc" : "#ca1028"} stroke="#ffc86a" strokeWidth="1.5" />
          <g fill={i % 2 ? "#911524" : "#fff8dc"} textAnchor="middle">
            <text y="-107" fontSize="12" fontWeight="600">{deal.name.split(" ")[0].slice(0, 10)}</text>
            <text y="-84" fontSize="19" fontWeight="800">-{deal.discountPercent}%</text>
          </g>
        </g>
      ))}
    </svg>
  );
}

export function DealWheel({ products }: { products: CatalogItem[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const disc = useRef<HTMLDivElement>(null);
  const [deals, setDeals] = useState<CatalogItem[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<CatalogItem>();
  const eligible = products.filter(p => p.isAvailable && p.finalPrice < p.listPrice && p.discountPercent > 0);

  function open() {
    if (eligible.length < 2) return;
    setDeals(pickDeals(eligible));
    setWinner(undefined);
    dialog.current?.showModal();
  }

  async function spin() {
    const wheel = disc.current;
    if (!wheel || spinning) return;
    setSpinning(true);
    setWinner(undefined);
    const index = Math.floor(Math.random() * deals.length);
    const start = Number(wheel.dataset.angle || 0);
    const end = (360 - index * 360 / deals.length) % 360;
    const rotate = (angle: number) => "rotate(" + angle + "deg)";
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animation = wheel.animate(
      [{ transform: rotate(start) }, { transform: rotate(1800 + end) }],
      { duration: reduced ? 0 : 3100, easing: "cubic-bezier(.15,.65,.15,1)" },
    );
    try {
      await animation.finished;
      wheel.style.transform = rotate(end);
      wheel.dataset.angle = String(end);
      setWinner(deals[index]);
    } catch {
      // Closing the dialog cancels an unfinished spin.
    } finally {
      setSpinning(false);
    }
  }

  return (
    <>
      <button className="deal-wheel-trigger" type="button" onClick={open}
        disabled={eligible.length < 2} aria-haspopup="dialog">
        <span className="deal-wheel-mini" aria-hidden="true"><Zap size={12} fill="currentColor" /></span>
        Vòng quay săn deal <ChevronRight size={17} />
      </button>
      <dialog ref={dialog} className="deal-wheel" aria-labelledby="wheel-title"
        onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}
        onClose={() => {
          disc.current?.getAnimations().forEach(animation => animation.cancel());
          setDeals([]);
        }}>
        <div className="deal-wheel-body">
          <button type="button" aria-label="Đóng vòng quay" className="deal-wheel-close" onClick={() => dialog.current?.close()}><X size={20} /></button>
          <h2 id="wheel-title">Vòng quay săn deal</h2>
          <p>Quay để chọn một laptop đang giảm giá trên trang này.</p>
          <div className="deal-wheel-stage">
            {deals.length > 0 && <div ref={disc}><WheelFace deals={deals} /></div>}
            <span><Zap size={27} fill="currentColor" /></span>
          </div>
          <div role="status">
            {winner && <Link className="deal-wheel-result" to={"/products/" + winner.slug}>
              <span className="deal-wheel-photo">
                <Laptop size={30} />
                {(winner.imageUrl || winner.mainImageUrl) && (
                  <img src={getImageUrl(winner.imageUrl || winner.mainImageUrl)} alt=""
                    onLoad={e => { e.currentTarget.style.opacity = "1"; }} />
                )}
              </span>
              <span>{winner.name}<strong>{formatVND(winner.finalPrice)} · -{winner.discountPercent}%</strong></span>
              <ArrowRight size={20} />
            </Link>}
          </div>
          <button type="button" className="deal-wheel-spin" disabled={spinning || !deals.length} onClick={spin}>
            <RotateCw size={18} /> {spinning ? "Đang quay…" : winner ? "Quay tiếp" : "Quay ngay"}
          </button>
        </div>
      </dialog>
    </>
  );
}
