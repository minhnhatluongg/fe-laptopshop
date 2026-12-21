import { useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import "./about.css";

const chapters = [
  {
    id: "intro", name: "LaptopShop", label: "Về LaptopShop",
    image: "/images/popout/intro.webp", alt: "Núi và thác nước tràn qua bàn phím laptop",
    title: "Bạn mở máy", highlight: "để làm gì?",
    text: "Đó là câu hỏi đầu tiên LaptopShop muốn hỏi bạn. Kể chúng tôi nghe về một ngày của bạn, rồi cùng chọn chiếc máy phù hợp.",
    action: "Khám phá câu chuyện", to: "#study",
  },
  {
    id: "study", name: "Học tập", label: "08:00  /  Thư viện",
    image: "/images/popout/study.webp", alt: "Tên lửa phóng khỏi màn hình laptop bên chồng sách",
    title: "Từ giảng đường", highlight: "đến thư viện.",
    text: "Khi bạn mang máy đi học mỗi ngày, trọng lượng cả máy lẫn sạc đều đáng cân nhắc. Chúng tôi giúp bạn so sánh thời lượng pin, bàn phím và độ sáng màn hình.",
    action: "Xem laptop mỏng nhẹ", to: "/products?category=laptop-van-phong",
  },
  {
    id: "create", name: "Sáng tạo", label: "16:30  /  Xưởng thiết kế",
    image: "/images/popout/studio.webp", alt: "Chim ruồi pha lê bay ra từ màn hình laptop đồ họa",
    title: "Từ nét vẽ", highlight: "đến khối hình.",
    text: "Chỉnh màu ảnh và dựng hình 3D cần những cấu hình khác nhau. Hãy cho chúng tôi biết phần mềm bạn dùng để cùng cân đối màn hình, RAM và card đồ họa.",
    action: "Xem laptop OLED", to: "/products?search=OLED",
  },
  {
    id: "play", name: "Gaming", label: "21:00  /  Góc chơi game",
    image: "/images/popout/gaming.webp", alt: "Sư tử đa sắc bật khỏi màn hình laptop gaming",
    title: "Vào game,", highlight: "đúng nhịp.",
    text: "Bạn thường chơi tựa game nào? Từ tốc độ khung hình mong muốn đến tiếng quạt khi chơi lâu, chúng tôi giúp bạn chọn máy theo trải nghiệm bạn cần.",
    action: "Xem laptop gaming", to: "/products?category=laptop-gaming",
  },
  {
    id: "consult", name: "Tư vấn", label: "Tại LaptopShop",
    image: "/images/marketing/about.webp", alt: "Góc trưng bày máy trong showroom 3D LaptopShop",
    title: "Cùng chọn", highlight: "máy của bạn.",
    text: "Chia sẻ ngân sách và những việc bạn làm mỗi ngày. Đội ngũ LaptopShop sẽ cùng bạn so sánh các lựa chọn và giải đáp thắc mắc về bảo hành.",
    action: "Liên hệ tư vấn", to: "/contact",
  },
];

export default function AboutPage() {
  const root = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);

  useLayoutEffect(() => {
    const story = root.current!;
    const layers = Array.from(story.querySelectorAll<HTMLElement>(".story-layer"));
    const panels = Array.from(story.querySelectorAll<HTMLElement>(".story-panel"));
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce), (max-height: 620px)");
    const copies = Array.from(story.querySelectorAll<HTMLElement>(".story-copy"));
    let frame = 0;
    let selected = -1;

    // Use actual panel centres so large text and short screens keep the correct image.
    function paint() {
      frame = 0;
      if (reduce.matches) return;
      const height = story.querySelector<HTMLElement>(".story-stage")!.offsetHeight;
      const positions = panels.map(panel => {
        const rect = panel.getBoundingClientRect();
        return (rect.top + rect.height / 2 - 65 - height / 2) / height;
      });
      const nearest = positions.reduce((best, value, i) =>
        Math.abs(value) < Math.abs(positions[best]) ? i : best, 0);
      if (selected !== nearest) {
        selected = nearest;
        setCurrent(nearest);
      }
      positions.forEach((distance, i) => {
        const layer = layers[i];
        // Feather the boundary between photos instead of superimposing two subjects.
        const progress = i === 0 ? 1 : Math.min(1, Math.max(0, (0.8 - distance) / 0.6));
        layer.style.visibility = progress === 0 || (i < layers.length - 1 && positions[i + 1] < 0.19) ? "hidden" : "visible";
        layer.style.setProperty("--edge", `${progress * 120 - 10}%`);
        layer.style.setProperty("--drift", `${Math.max(-1, Math.min(1, distance)) * 6}%`);
        const copy = copies[i];
        copy.style.setProperty("--shift", `${-Math.max(-1, Math.min(1, distance)) * height * .25}px`);
        copy.style.setProperty("--reveal", String(Math.max(0, Math.min(1, (0.64 - Math.abs(distance)) * 3))));
      });
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(story);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reduce.addEventListener("change", schedule);
    const anchor = window.location.hash.slice(1);
    panels.find(panel => panel.id === anchor)?.scrollIntoView({ behavior: "instant" });
    paint();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reduce.removeEventListener("change", schedule);
    };
  }, []);

  function go(id: string) {
    document.getElementById(id)?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  return (
    <div ref={root} className="shop-story">
      <Helmet><title>Về LaptopShop | Chọn laptop theo cách bạn dùng</title></Helmet>
      <div className="story-stage">
        <div className="story-photos" aria-hidden="true">
          {chapters.map(({ id, image }, i) => (
            <div key={id} className={`story-layer scene-${id}`}>
              <img src={image} fetchPriority={i === 0 ? "high" : "low"} alt="" />
            </div>
          ))}
        </div>
      </div>
      <div className="story-controls">
        <nav className="story-nav" aria-label="Các phần giới thiệu">
          <div className="story-index">
            {chapters.map(({ id, name }, i) => (
              <button type="button" onClick={() => go(id)} key={id} aria-label={name}
                aria-current={i === current ? "step" : undefined}>
                <span>0{i + 1}</span><b>{name}</b>
              </button>
            ))}
          </div>
          <button type="button" className="story-next" aria-label={current === chapters.length - 1 ? "Về đầu trang" : "Phần tiếp theo"}
            onClick={() => go(chapters[(current + 1) % chapters.length].id)}>
            {current === chapters.length - 1 ? <ArrowUp /> : <ArrowDown />}
          </button>
        </nav>
      </div>
      <div className="story-panels">
        {chapters.map((chapter, i) => {
          const Title = i === 0 ? "h1" : "h2";
          return (
            <section className="story-panel" id={chapter.id} key={chapter.id} aria-labelledby={`title-${chapter.id}`}>
              <img className="story-static" src={chapter.image} alt={chapter.alt} />
              <div className="story-copy">
                <p className="story-label">{chapter.label}</p>
                <Title id={`title-${chapter.id}`}>{chapter.title}<br /><em>{chapter.highlight}</em></Title>
                <p className="story-description">{chapter.text}</p>
                {i === 0 ? (
                  <button type="button" className="shop-action" onClick={() => go("study")}>{chapter.action} <ArrowDown size={18} /></button>
                ) : (
                  <Link className="shop-action" to={chapter.to}>{chapter.action} <ArrowRight size={18} /></Link>
                )}
                {i === 0 && <a className="story-all" href="/showroom/index.html">Showroom 3D ↗</a>}
                {i === chapters.length - 1 && <Link className="story-all" to="/products">Tất cả sản phẩm</Link>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
