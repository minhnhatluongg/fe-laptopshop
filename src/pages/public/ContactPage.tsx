import { useEffect, useId, useState, type FormEvent } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import {
  ArrowRight, ArrowUpRight, Box, ChevronDown, Clock3, Copy, Headphones,
  Mail, MapPin, Navigation, PackageCheck, Phone, Send, ShieldCheck,
} from "lucide-react";
import { showroomApi, SHOWROOM_STATUSES, type ShowroomDto } from "@/api/showroom.api";
import { Field, Input, Select, Textarea } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import "./contact.css";

const phone = "0798175906";
const email = "cusocisme@gmail.com";

function ContactChannels() {
  return (
    <section className="contact-panel contact-channels">
      <h2>Liên hệ trực tiếp</h2>
      <a href={`tel:${phone}`}>
        <span className="contact-symbol"><Phone size={22} /></span>
        <span><small>Hotline tư vấn</small><strong>0798 175 906</strong></span>
        <ArrowUpRight size={19} />
      </a>
      <a href={`mailto:${email}`}>
        <span className="contact-symbol"><Mail size={22} /></span>
        <span><small>Email hỗ trợ</small><strong>{email}</strong></span>
        <ArrowUpRight size={19} />
      </a>
      <div>
        <span className="contact-symbol"><Clock3 size={22} /></span>
        <span><small>Giờ làm việc</small><strong>08:00 – 22:00 hằng ngày</strong></span>
      </div>
    </section>
  );
}

function ContactForm() {
  const [form, setForm] = useState({ name: "", phone: "", email: "", topic: "Tư vấn chọn máy", message: "" });
  const [feedback, setFeedback] = useState("");
  const body = [
    form.message.trim(), "", "Họ và tên: " + form.name.trim(), "Điện thoại: " + form.phone.trim(),
    ...(form.email.trim() ? ["Email: " + form.email.trim()] : []),
  ].join("\r\n");

  function change(field: keyof typeof form, value: string) {
    setForm(previous => ({ ...previous, [field]: value }));
    setFeedback("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subject = encodeURIComponent("[LaptopShop] " + form.topic);
    window.location.href = `mailto:${email}?subject=${subject}&body=${encodeURIComponent(body)}`;
    setFeedback("Bấm Gửi trong ứng dụng email để hoàn tất. Nếu ứng dụng không mở, hãy sao chép nội dung và gửi đến " + email + ".");
  }

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(form.topic + "\r\n\r\n" + body);
      setFeedback("Đã sao chép nội dung. Bạn có thể dán vào email gửi đến " + email + ".");
    } catch {
      setFeedback("Trình duyệt chưa cho phép sao chép. Bạn có thể chọn nội dung và sao chép thủ công.");
    }
  }

  return (
    <section className="contact-panel contact-compose" id="soan-thu">
      <h2>Soạn tin nhắn</h2>
      <p>Điền thông tin để soạn email cho đội ngũ hỗ trợ.</p>
      <form onSubmit={handleSubmit}>
        <div className="contact-fields">
          <Field label="Họ và tên" required>
            <Input required autoComplete="name" name="name" maxLength={80} pattern=".*\S.*" title="Vui lòng nhập họ tên"
              placeholder="Nguyễn Văn A" value={form.name} onChange={e => change("name", e.target.value)} />
          </Field>
          <Field label="Số điện thoại" required>
            <Input required autoComplete="tel" name="phone" type="tel" maxLength={20} pattern="[+]?[0-9](?:[ .\-]?[0-9]){8,14}"
              title="Nhập số điện thoại từ 9 đến 15 chữ số" placeholder="0901 234 567"
              value={form.phone} onChange={e => change("phone", e.target.value)} />
          </Field>
          <Field label="Email">
            <Input autoComplete="email" name="email" type="email" maxLength={150} placeholder="ban@example.com"
              value={form.email} onChange={e => change("email", e.target.value)} />
          </Field>
          <Field label="Chủ đề">
            <Select name="topic" value={form.topic} onChange={e => change("topic", e.target.value)}>
              {["Tư vấn chọn máy", "Đơn hàng và giao nhận", "Bảo hành và đổi trả", "Hỗ trợ kỹ thuật", "Vấn đề khác"].map(topic =>
                <option key={topic}>{topic}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Nội dung" required>
          <Textarea name="message" required rows={4} maxLength={800} value={form.message}
            onChange={e => {
              e.target.setCustomValidity(e.target.value.trim() ? "" : "Vui lòng nhập nội dung cần hỗ trợ.");
              change("message", e.target.value);
            }}
            placeholder="Bạn cần tư vấn hoặc hỗ trợ điều gì?" />
        </Field>
        <div className="contact-actions">
          <Button type="submit" startIcon={<Send size={17} />}>Mở ứng dụng email</Button>
          <button type="button" onClick={copyMessage} disabled={!form.message.trim()}>
            <Copy size={16} /> Sao chép nội dung
          </button>
        </div>
        <p role="status">{feedback}</p>
      </form>
    </section>
  );
}

function ShowroomMap({ showroom }: { showroom: ShowroomDto }) {
  const address = encodeURIComponent(showroom.address);
  const src = showroom.mapEmbedUrl || `https://maps.google.com/maps?q=${address}&output=embed&hl=vi`;
  return (
    <div className="contact-map">
      <iframe src={src} loading="lazy" allowFullScreen referrerPolicy="no-referrer" title={"Bản đồ " + showroom.name} />
      <div>
        {showroom.phone && <a href={`tel:${showroom.phone}`}><Phone size={16} />{showroom.phone}</a>}
        <a href={`https://www.google.com/maps/dir/?api=1&destination=${address}`} target="_blank" rel="noopener noreferrer">
          <Navigation size={16} /> Chỉ đường
        </a>
      </div>
    </div>
  );
}

function Showrooms() {
  const [showrooms, setShowrooms] = useState<ShowroomDto[]>();
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    showroomApi.getActive().then(list => {
      if (active) setShowrooms(list.slice().sort((a, b) => a.displayOrder - b.displayOrder));
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [retry]);

  if (error) return (
    <p className="contact-notice" role="alert">Chưa tải được danh sách showroom.
      <button type="button" onClick={() => { setError(false); setRetry(n => n + 1); }}>Thử lại</button>
    </p>
  );
  if (!showrooms) return <p className="contact-notice" role="status">Đang tải địa chỉ showroom…</p>;
  if (!showrooms.length) return null;
  return (
    <section className="contact-panel contact-stores">
      <h2>Hệ thống showroom</h2>
      <div className="contact-locations">
        <div>
          {showrooms.map((store, i) => {
            const status = SHOWROOM_STATUSES.find(s => s.value === store.status);
            return <button key={store.id} type="button" aria-pressed={selected === i} onClick={() => setSelected(i)}>
              <strong><MapPin size={18} /> {store.name}</strong>
              <span>{store.address}</span>
              {store.openingHours && <span>{store.openingHours}</span>}
              {status && <small className={status.color}>{status.label}</small>}
            </button>;
          })}
        </div>
        <ShowroomMap showroom={showrooms[selected]} />
      </div>
    </section>
  );
}

const FAQS = [
  {
    q: "Tôi có thể đặt hàng online và nhận tại showroom không?",
    a: "Có. Chọn hình thức nhận tại cửa hàng khi thanh toán, đơn sẽ được giữ 48 giờ sau khi xác nhận.",
  },
  {
    q: "Chính sách bảo hành của LaptopShop như thế nào?",
    a: "Tất cả sản phẩm được bảo hành chính hãng tối thiểu 24 tháng. Một số dòng Apple, Dell hỗ trợ bảo hành tại nhà.",
  },
  {
    q: "Tôi có thể đổi trả sản phẩm trong bao lâu?",
    a: "LaptopShop hỗ trợ đổi trả trong 30 ngày kể từ ngày mua nếu sản phẩm có lỗi nhà sản xuất. Sản phẩm phải còn nguyên vẹn.",
  },
  {
    q: "Có hỗ trợ trả góp 0% không?",
    a: "Có, hỗ trợ trả góp 0% lãi qua 15+ ngân hàng (Visa, Mastercard) và Home Credit, FE Credit.",
  },
];

function FAQ({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <div className="contact-question">
    <h3>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {q}<ChevronDown size={19} />
      </button>
    </h3>
    <p id={id} hidden={!open}>{a}</p>
  </div>;
}

export default function ContactPage() {
  return (
    <div className="contact-page">
      <Helmet><title>Liên hệ và hỗ trợ | LaptopShop</title></Helmet>
      <header className="contact-hero">
        <div className="contact-intro">
          <p className="contact-kicker"><Headphones size={18} /> Hỗ trợ khách hàng</p>
          <h1>Liên hệ <span>LaptopShop</span></h1>
          <p>Chúng tôi sẵn sàng tư vấn chọn máy, kiểm tra đơn hàng và hỗ trợ bạn trong suốt quá trình sử dụng.</p>
          <div>
            <a href={`tel:${phone}`}><Phone size={18} /> Gọi 0798 175 906</a>
            <a href="#soan-thu"><Mail size={18} /> Soạn tin nhắn</a>
          </div>
        </div>
        <div className="contact-art" aria-hidden="true">
          <img src="/images/marketing/contact-support.webp" alt="" width="920" height="613" fetchPriority="high" />
        </div>
      </header>

      <div className="contact-grid">
        <ContactChannels />
        <ContactForm />
        <a className="contact-tour" href="/showroom/index.html">
          <img src="/images/marketing/aisle.webp" alt="" loading="lazy" />
          <span><Box size={20} /> Tham quan showroom 3D</span>
          <ArrowUpRight size={21} />
        </a>
      </div>

      <Showrooms />

      <section className="contact-panel contact-faq">
        <div>
          <h2>Câu hỏi thường gặp</h2>
          <Link to="/account/orders"><PackageCheck size={18} /> Tra cứu đơn hàng <ArrowRight size={16} /></Link>
          <Link to="/warranty"><ShieldCheck size={18} /> Tra cứu bảo hành <ArrowRight size={16} /></Link>
        </div>
        <div>{FAQS.map(item => <FAQ key={item.q} {...item} />)}</div>
      </section>
    </div>
  );
}
