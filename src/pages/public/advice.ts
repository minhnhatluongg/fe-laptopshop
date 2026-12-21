import { formatVND } from "../../utils/format.ts";

export const uses = {
  dev: "Lập trình",
  photo: "Chỉnh ảnh",
  video: "Dựng video",
  office: "Văn phòng",
  gaming: "Chơi game",
  study: "Học tập",
};
export type Use = keyof typeof uses;
export type Scenario = Use | "web";

export type Machine = {
  id: number;
  name: string;
  price: number;
  cpu?: string | null;
  ram?: string | null;
  gpu?: string | null;
  ssd?: string | null;
  screen?: string | null;
  weight?: string | null;
};

export const fieldNames = {
  ram: "RAM", ssd: "Lưu trữ", cpu: "Bộ xử lý", screen: "Màn hình", gpu: "Đồ họa", weight: "Khối lượng",
};
export type Field = keyof typeof fieldNames;

export const priorities: Record<Scenario, Field[]> = {
  dev: ["ram", "cpu", "ssd"],
  web: ["ram", "ssd", "cpu"],
  photo: ["screen", "ram", "ssd"],
  video: ["gpu", "ram", "ssd"],
  gaming: ["gpu", "screen", "ram"],
  office: ["ram", "ssd", "screen"],
  study: ["weight", "ram", "ssd"],
};

// Only parse explicit units. An unknown spec is never treated as zero.
export function capacity(text?: string | null) {
  const match = text?.replace(",", ".").match(/(?:(\d+)\s*[x×]\s*)?(\d+(?:\.\d+)?)\s*(TB|GB)\b(?:\s*[x×]\s*(\d+)\b)?/i);
  if (!match) return;
  const [, before, amount, unit, after] = match;
  return Number(amount) * Number(before || after || 1) * (unit.toUpperCase() === "TB" ? 1024 : 1) || undefined;
}

function facts(machine: Machine) {
  const weight = machine.weight?.replace(",", ".").match(/(\d+(?:\.\d+)?)\s*(kg|g)\b/i);
  const screen = machine.screen || "";
  const coverage = screen.match(/(\d{1,3}(?:\.\d+)?)\s*%\s*sRGB/i)?.[1]
    ?? screen.match(/sRGB\s*:?\s*(\d{1,3}(?:\.\d+)?)\s*%/i)?.[1];
  return {
    ...machine,
    memory: capacity(machine.ram),
    disk: capacity(machine.ssd),
    grams: weight ? Number(weight[1]) * (weight[2].toLowerCase() === "kg" ? 1000 : 1) : undefined,
    cores: Number(machine.cpu?.match(/(\d+)\s*[- ]?(?:cores?\b|nhân)/i)?.[1]) || undefined,
    srgb: coverage ? Math.min(100, Number(coverage)) : undefined,
    refresh: Number(screen.match(/(\d{2,3})\s*Hz\b/i)?.[1]) || undefined,
    discrete: /\b(?:RTX|GTX)\s*\d{3,4}|\bRX\s*\d{4}|\bArc\s+[AB]\d{3}/i.test(machine.gpu || ""),
  };
}

type Facts = ReturnType<typeof facts>;
const same = (values: (string | number | undefined)[]) => values.every(value => value === values[0]);
const validPrice = (m: Machine) => Number.isFinite(m.price) && m.price > 0;
const policies: Record<Scenario, string> = {
  dev: "Chạy nhiều dịch vụ cùng lúc cần RAM. Số nhân giúp đánh giá khả năng chạy song song, còn ổ đĩa chứa mã nguồn, Docker image và máy ảo.",
  web: "Với web thông thường, ưu tiên giá thấp trong nhóm có từ 16 GB RAM và 512 GB lưu trữ. Hãy kiểm tra thêm hệ điều hành mà dự án yêu cầu.",
  photo: "Với ảnh đăng web, ưu tiên RAM từ 16 GB và độ phủ sRGB. Nếu chưa so được màu, cân nhắc chi phí với các máy có từ 512 GB lưu trữ.",
  video: "Ưu tiên máy ghi rõ card đồ họa rời, sau đó xét RAM và chỗ lưu tệp. Hiệu quả còn tùy phần mềm, định dạng video và bộ nhớ đồ họa.",
  office: "Với tài liệu, trình duyệt và họp trực tuyến, ưu tiên giá thấp trong nhóm có từ 8 GB RAM và 256 GB lưu trữ.",
  study: "Với ghi chép và học trực tuyến, ưu tiên từ 8 GB RAM và 256 GB lưu trữ. Nếu có đủ số liệu, chọn máy nhẹ hơn để mang đi học.",
  gaming: "Ưu tiên card đồ họa rời được ghi rõ, rồi xét RAM và tần số quét. Cần kiểm tra thêm công suất card và tốc độ khung hình của game bạn chơi.",
};

export type Advice = {
  pick?: Machine;
  title: string;
  reason: string;
  caution: string;
  priceNote: string;
  deciding?: Field;
};

function priceDifference(pick: Machine, items: Machine[]) {
  if (!items.every(validPrice)) return "Cần xác nhận đủ giá bán để so chi phí.";
  const other = items.filter(m => m.id !== pick.id).sort((a, b) => a.price - b.price)[0];
  const gap = pick.price - other.price;
  if (!gap) return "Cùng giá với " + other.name + ".";
  return (gap > 0 ? "Trả thêm " : "Tiết kiệm ") + formatVND(Math.abs(gap)) + " so với " + other.name + ".";
}

export function advise(machines: Machine[], use: Scenario): Advice {
  const items = machines.map(facts);
  const storageText = (m: Facts) => m.ssd?.replace(/(\d)(GB|TB)\b/gi, "$1 $2").trim();
  const group = items.length === 2 ? "Cả hai máy" : "Cả ba máy";
  const unknown = (reason: string, title = "Cần thêm thông tin") => ({
    title, reason, caution: policies[use], priceNote: "",
  });
  if (items.length < 2) return unknown("Chọn ít nhất hai máy để so sánh.");
  const minimum = use === "study" || use === "office" ? 8 : 16;
  const baseDisk = minimum === 8 ? 256 : 512;
  const creative = use === "video" || use === "gaming";
  let pool = items;
  let deciding: Field | undefined;
  let reason = "";
  let sharedSpecs = false;
  let caution = "";

  // Narrow the choices one criterion at a time. Skip incomparable measurements.
  function prefer(field: Field, value: (m: Facts) => number | undefined, why: (m: Facts) => string) {
    const values = pool.map(value);
    if (values.some(v => v === undefined) || same(values)) return;
    const best = Math.max(...values as number[]);
    pool = pool.filter(m => value(m) === best);
    deciding = field;
    reason = why(pool[0]);
  }

  if (creative) {
    const confirmed = items.filter(m => m.discrete);
    if (!confirmed.length) return unknown("Chưa đủ thông tin về đồ họa để chọn máy. Hãy kiểm tra tên GPU, bộ nhớ và công suất của từng máy.");
    pool = confirmed;
    if (pool.length !== items.length) {
      deciding = "gpu";
      reason = "Cấu hình có " + pool[0].gpu + (use === "video"
        ? ", đáng cân nhắc khi dùng hiệu ứng có hỗ trợ tăng tốc bằng GPU."
        : ", đáng cân nhắc nếu bạn chơi game 3D.");
      caution = "Cần xác nhận GPU của các máy còn lại trước khi so hiệu năng.";
    }
  }
  if (pool.some(m => !m.memory)) return unknown("Cần biết dung lượng RAM của từng máy để đánh giá khả năng chạy nhiều ứng dụng.");
  if (pool.every(m => m.memory! < minimum)) return unknown("Các máy đang xét đều dưới " + minimum + " GB RAM. Hãy kiểm tra khả năng nâng cấp trước khi chọn.", "Nên cân nhắc thêm máy khác");

  if (use === "dev" || creative) {
    prefer("ram", m => m.memory, m => "Với " + m.memory + " GB RAM, máy có nhiều bộ nhớ hơn cho " +
      (use === "dev" ? "IDE, cơ sở dữ liệu và các dịch vụ chạy song song." : use === "video" ? "dự án nhiều lớp và hiệu ứng." : "game và ứng dụng chạy nền."));
    if (use === "dev") {
      prefer("cpu", m => m.cores, m => "CPU có " + m.cores + " nhân, nhiều hơn trong nhóm cùng mức RAM. Đây là lợi thế tiềm năng khi biên dịch song song.");
      caution = "Tốc độ biên dịch còn phụ thuộc vào CPU và khả năng tản nhiệt của từng máy.";
    }
    if (use === "gaming") {
      prefer("screen", m => m.refresh, m => "Màn hình " + m.refresh + " Hz có thể hiển thị chuyển động mượt hơn nếu game đạt đủ khung hình.");
      caution ||= "Chưa có kết quả đo FPS cho từng game nên chưa thể khẳng định máy nào chạy nhanh hơn.";
    } else {
      const otherDisk = pool.length === 2 ? [...pool].sort((a, b) => (a.disk ?? 0) - (b.disk ?? 0))[0] : undefined;
      prefer("ssd", m => m.disk, m => "Bạn có " + storageText(m) + (otherDisk ? " thay vì " + storageText(otherDisk) : "") +
        (use === "dev" ? " để lưu mã nguồn, Docker image và máy ảo." : " để lưu video gốc và tệp dựng tạm."));
      if (use === "video" && pool[0].memory! < 32) caution += (caution ? " " : "") + "Nếu dựng 4K bằng Premiere trên Windows, nên cân nhắc 32 GB RAM trở lên.";
    }
    if (use === "dev" && pool.length > 1 && pool.some(m => !m.disk)) {
      return unknown("Dung lượng lưu trữ chưa đầy đủ. Cần thêm thông tin về ổ đĩa để so sánh khi chạy nhiều dự án.");
    }
  } else {
    if (pool.some(m => !m.disk)) return unknown("Chưa đủ thông tin về ổ đĩa để kiểm tra dung lượng lưu tệp.");
    pool = pool.filter(m => m.memory! >= minimum && m.disk! >= baseDisk);
    if (!pool.length) return unknown("Chưa có máy nào đáp ứng cả hai tiêu chí dung lượng bên dưới.", "Nên cân nhắc thêm máy khác");
    if (use === "study") {
      prefer("weight", m => m.grams && -m.grams, m => "Máy nặng " + m.weight + ", nhẹ nhất trong nhóm đáp ứng tiêu chí bộ nhớ và lưu trữ.");
      if (pool.some(m => !m.grams)) caution = "Chưa đủ dữ liệu để so trọng lượng. Nếu mang máy đi học mỗi ngày, hãy kiểm tra thêm cân nặng và pin.";
    }
    if (use === "photo") {
      prefer("screen", m => m.srgb, m => "Màn hình có độ phủ " + m.srgb + "% sRGB, rộng hơn trong nhóm đáp ứng nhu cầu chỉnh ảnh web.");
      caution = items.some(m => m.srgb === undefined)
        ? "Chưa đủ dữ liệu về độ phủ sRGB và sai lệch màu để chọn màn hình chuẩn màu hơn."
        : "Độ phủ màu không cho biết độ chính xác màu. Nếu làm ảnh in, hãy kiểm tra thêm sai lệch màu và hiệu chuẩn màn hình.";
    }
  }
  if (pool.length > 1) {
    if (!pool.every(validPrice)) return unknown("Chưa đủ dữ liệu về giá để phân biệt các máy theo tiêu chí này.");
    const low = Math.min(...pool.map(m => m.price));
    const finalists = pool;
    const cheapest = pool.filter(m => m.price === low);
    if (cheapest.length !== 1) return unknown("Có nhiều máy cùng mức giá và cùng đáp ứng các tiêu chí ưu tiên. Bạn có thể chọn theo bàn phím, kích thước và cảm giác sử dụng.", "Chưa có máy nào nhỉnh hơn");
    pool = cheapest;
    const tie = finalists.filter(m => m.id !== pool[0].id).sort((a, b) => a.price - b.price)[0];
    const sameHardware = use === "dev" && pool[0].disk && pool[0].disk === tie.disk;
    if (sameHardware || (creative && pool[0].gpu === tie.gpu)) {
      sharedSpecs = true;
      const shared = sameHardware ? storageText(pool[0]) : pool[0].gpu;
      reason = "Cùng có " + pool[0].memory + " GB RAM và " + shared + " như " + tie.name +
        ", nhưng máy này rẻ hơn " + formatVND(tie.price - low) + ".";
    } else {
      reason = "";
      deciding = undefined;
    }
  }

  const pick = pool[0];
  if (!reason) {
    const setup = [pick.memory + " GB RAM", storageText(pick)].filter(Boolean).join(" và ");
    const task = { dev: "lập trình", web: "làm web", photo: "chỉnh ảnh đăng web", video: "dựng video", office: "họp và làm tài liệu", gaming: "chơi game", study: "học trực tuyến" };
    const lowest = items.every(validPrice) && items.every(m => m.price >= pick.price);
    reason = "Với " + setup + ", đây là lựa chọn " + (lowest ? "tiết kiệm" : "đáng cân nhắc") + " để " + task[use] + ".";
    if (lowest && items.every(m => m.memory! >= minimum && (m.disk || 0) >= baseDisk) && (use === "web" || use === "photo")) {
      reason = group + " đều đạt mức RAM và lưu trữ gợi ý. " + (use === "web"
        ? "Nếu chủ yếu viết web, bạn có thể chọn máy rẻ hơn và dành phần chênh cho màn hình ngoài."
        : "Để chỉnh ảnh đăng web với chi phí thấp, bạn có thể chọn bản " + storageText(pick) + ".");
    }
  }
  if (use === "dev" && same(items.map(m => m.memory)) && deciding === "ssd" && !sharedSpecs) {
    reason = group + " đều có " + pick.memory + " GB RAM. " + reason;
  }
  const priceNote = sharedSpecs && items.length === 2 ? "" : priceDifference(pick, items);
  return { pick, title: pick.name, reason, caution, priceNote, deciding };
}

export { policies };
