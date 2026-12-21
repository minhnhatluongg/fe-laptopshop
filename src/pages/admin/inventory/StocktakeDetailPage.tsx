import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  warehouseApi,
  utcDate,
  stocktakeStatusMeta,
  type StocktakeDetail,
  type StocktakeItem,
} from "@/api/warehouse.api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/components/ui/ConfirmModal";
import { PERMS } from "@/auth/permissions";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Field, Textarea } from "@/components/ui/Input";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/components/ui/Table";
import { getApiErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatVND } from "@/utils/format";
import { getImageUrl, IMAGE_PLACEHOLDER } from "@/utils/image";
import { cn } from "@/utils/cn";

// ── Helpers ───────────────────────────────────────────────────────────────────
const MAX_COUNT = 100_000;
const fmtDT = (iso?: string | null) => formatDateTime(utcDate(iso)) || "—";
const fmtNum = (n: number | null | undefined) => (n ?? 0).toLocaleString("vi-VN");
const signed = (n: number) => (n > 0 ? `+${fmtNum(n)}` : n < 0 ? `−${fmtNum(Math.abs(n))}` : "0");
const signedVND = (n: number) => (n > 0 ? `+${formatVND(n)}` : n < 0 ? `−${formatVND(Math.abs(n))}` : formatVND(0));
const diffCls = (n: number | null | undefined) =>
  n == null ? "text-gray-300 dark:text-gray-600"
    : n > 0 ? "text-success-600 dark:text-success-500"
    : n < 0 ? "text-error-500"
    : "text-gray-400";

type Draft = { counted: string; note: string };
type RowFilter = "all" | "uncounted" | "diff";
type DialogKind = "approve" | "reject" | "cancel";

/** "" → null (chưa đếm); số nguyên 0..100000 → hợp lệ. */
function parseCount(s: string): { valid: boolean; value: number | null } {
  const t = s.trim();
  if (t === "") return { valid: true, value: null };
  const n = Number(t);
  if (!Number.isInteger(n) || n < 0 || n > MAX_COUNT) return { valid: false, value: null };
  return { valid: true, value: n };
}

interface Row {
  item: StocktakeItem;
  countedStr: string;
  note: string;
  valid: boolean;
  counted: number | null;
  diff: number | null;
  dirty: boolean;
}

function StatusBadge({ status }: { status: string }) {
  const m = stocktakeStatusMeta(status);
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-theme-xs font-medium", m.cls)}>
      {m.label}
    </span>
  );
}

function InfoItem({ label, name, at }: { label: string; name?: string | null; at?: string | null }) {
  return (
    <div>
      <p className="text-theme-xs text-gray-400">{label}</p>
      {at ? (
        <>
          <p className="text-theme-sm font-medium text-gray-800 dark:text-white">{name || "—"}</p>
          <p className="text-theme-xs text-gray-500">{fmtDT(at)}</p>
        </>
      ) : (
        <p className="text-theme-sm text-gray-300 dark:text-gray-600">—</p>
      )}
    </div>
  );
}

function Stat({ label, children, sub }: { label: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-white/[0.03]">
      <p className="text-theme-xs text-gray-500 dark:text-gray-400">{label}</p>
      <div className="mt-1 text-lg font-bold text-gray-900 dark:text-white">{children}</div>
      {sub && <div className="mt-1 text-theme-xs text-gray-400">{sub}</div>}
    </div>
  );
}

// ── Dialog: duyệt / trả lại / hủy ─────────────────────────────────────────────
function ReviewDialog({ kind, detail, onClose, onDone }: {
  kind: DialogKind;
  detail: StocktakeDetail;
  onClose: () => void;
  onDone: (d: StocktakeDetail) => void;
}) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cfg = {
    approve: {
      title: "Duyệt & cân bằng kho",
      confirm: "Duyệt & cân bằng kho",
      noteLabel: "Ghi chú duyệt",
      placeholder: "Tùy chọn",
      minLen: 0,
      variant: "primary" as const,
      success: "Đã duyệt và cân bằng tồn kho",
    },
    reject: {
      title: "Trả lại để kiểm lại",
      confirm: "Trả lại phiếu",
      noteLabel: "Lý do trả lại",
      placeholder: "VD: Dòng Laptop X lệch nhiều, đếm lại kệ A-03",
      minLen: 3,
      variant: "primary" as const,
      success: "Đã trả lại phiếu để kiểm đếm lại",
    },
    cancel: {
      title: "Hủy phiếu kiểm kho",
      confirm: "Hủy phiếu",
      noteLabel: "Lý do hủy",
      placeholder: "Tùy chọn",
      minLen: 0,
      variant: "danger" as const,
      success: "Đã hủy phiếu kiểm kho",
    },
  }[kind];

  const lines = detail.items.filter((i) => i.countedQuantity != null && i.countedQuantity !== i.systemQuantity);
  const movedDuringCount = detail.items.filter((i) => i.currentStock !== i.systemQuantity).length;
  const noteOk = note.trim().length >= cfg.minLen;

  const submit = async () => {
    if (!noteOk || busy) return;
    setBusy(true);
    setError(null);
    const body = { note: note.trim() || null };
    try {
      const d = kind === "approve"
        ? await warehouseApi.approveStocktake(detail.id, body)
        : kind === "reject"
          ? await warehouseApi.rejectStocktake(detail.id, body)
          : await warehouseApi.cancelStocktake(detail.id, body);
      toast.success(cfg.success, d.code);
      onDone(d);
    } catch (err) {
      // 403 khi người đã đếm/gửi tự duyệt: server trả thông báo tiếng Việt
      const msg = getApiErrorMessage(err);
      setError(msg);
      toast.error(`${cfg.title} thất bại`, msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={cfg.title} description={`${detail.code} · ${detail.title}`} size={kind === "approve" ? "lg" : "md"}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>Đóng</Button>
          <Button variant={cfg.variant} size="sm" onClick={submit} disabled={!noteOk || busy}>
            {busy ? "Đang xử lý..." : cfg.confirm}
          </Button>
        </>
      }>
      <div className="space-y-4">
        {kind === "approve" && (
          <>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-gray-50 p-3 dark:bg-white/[0.03]">
                <p className="text-theme-xs text-gray-500">Dòng chênh lệch</p>
                <p className="text-lg font-bold text-gray-900 dark:text-white">{fmtNum(detail.discrepancyCount)}</p>
              </div>
              <div className="rounded-xl bg-gray-50 p-3 dark:bg-white/[0.03]">
                <p className="text-theme-xs text-gray-500">Tổng đơn vị</p>
                <p className={cn("text-lg font-bold", diffCls(detail.discrepancyUnits))}>{signed(detail.discrepancyUnits)}</p>
              </div>
              <div className="rounded-xl bg-gray-50 p-3 dark:bg-white/[0.03]">
                <p className="text-theme-xs text-gray-500">Giá trị</p>
                <p className={cn("text-lg font-bold", diffCls(detail.discrepancyValue))}>{signedVND(detail.discrepancyValue)}</p>
              </div>
            </div>

            {lines.length > 0 ? (
              <div className="max-h-56 overflow-y-auto rounded-xl border border-gray-100 custom-scrollbar dark:border-gray-800">
                <table className="w-full text-theme-xs">
                  <thead className="sticky top-0 bg-gray-50 text-gray-500 dark:bg-gray-900">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Sản phẩm</th>
                      <th className="px-3 py-2 text-right font-medium">Hệ thống</th>
                      <th className="px-3 py-2 text-right font-medium">Đếm được</th>
                      <th className="px-3 py-2 text-right font-medium">Lệch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {lines.map((i) => {
                      const d = (i.countedQuantity ?? 0) - i.systemQuantity;
                      return (
                        <tr key={i.id}>
                          <td className="px-3 py-2 text-gray-700 dark:text-gray-300">{i.productName}</td>
                          <td className="px-3 py-2 text-right">{fmtNum(i.systemQuantity)}</td>
                          <td className="px-3 py-2 text-right">{fmtNum(i.countedQuantity)}</td>
                          <td className={cn("px-3 py-2 text-right font-semibold", diffCls(d))}>{signed(d)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-xl bg-success-50 p-3 text-theme-sm text-success-700 dark:bg-success-500/10 dark:text-success-400">
                Số đếm khớp hoàn toàn với hệ thống — duyệt phiếu sẽ không thay đổi tồn kho.
              </p>
            )}

            <ul className="list-disc space-y-1 pl-5 text-theme-xs text-gray-500">
              <li>Chênh lệch (đếm − hệ thống) được cộng/trừ vào <b>tồn hiện tại</b>, nên các đơn bán/nhập phát sinh trong lúc kiểm vẫn được giữ nguyên.</li>
              {movedDuringCount > 0 && (
                <li className="text-warning-600 dark:text-warning-400">
                  {fmtNum(movedDuringCount)} sản phẩm có tồn thay đổi trong lúc kiểm.
                </li>
              )}
              <li>Người đã kiểm đếm hoặc gửi phiếu không được tự duyệt phiếu của mình.</li>
            </ul>
          </>
        )}

        {kind === "reject" && (
          <p className="text-theme-sm text-gray-500">
            Phiếu sẽ quay về trạng thái <b>Đang kiểm</b> để người kiểm đếm sửa số và gửi duyệt lại. Lý do trả lại sẽ hiển thị nổi bật trên phiếu.
          </p>
        )}

        {kind === "cancel" && (
          <p className="text-theme-sm text-gray-500">
            Phiếu bị hủy sẽ không cân bằng tồn kho và không thể mở lại. Các sản phẩm trong phiếu sẽ được giải phóng để đưa vào phiếu kiểm khác.
          </p>
        )}

        <Field label={cfg.noteLabel} required={cfg.minLen > 0}
          error={cfg.minLen > 0 && note.length > 0 && !noteOk ? `Ghi rõ lý do (ít nhất ${cfg.minLen} ký tự).` : undefined}>
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={cfg.placeholder} autoFocus={kind === "reject"} />
        </Field>

        {error && (
          <div className="rounded-xl border border-error-200 bg-error-50 p-3 text-theme-sm text-error-600 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-400">
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function StocktakeDetailPage() {
  const { id: idParam } = useParams<{ id: string }>();
  const id = Number(idParam);
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const { hasPermission } = useAuth();
  const canStocktake = hasPermission(PERMS.InventoryStocktake);
  const canAdjust = hasPermission(PERMS.InventoryAdjust);

  const [detail, setDetail] = useState<StocktakeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [filter, setFilter] = useState<RowFilter>("all");
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<DialogKind | null>(null);

  const load = useCallback(async () => {
    if (!Number.isInteger(id) || id <= 0) {
      setLoadError("Mã phiếu kiểm kho không hợp lệ.");
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setDetail(await warehouseApi.getStocktake(id));
      setLoadError(null);
    } catch (err) {
      setLoadError(getApiErrorMessage(err, "Không tải được phiếu kiểm kho."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { setDrafts({}); void load(); }, [load]);

  const status = detail?.status;
  const editable = status === "Counting" && canStocktake;
  const showCurrentStock = status === "Counting" || status === "Submitted";
  const showAdjusted = status === "Approved";

  // ----- Dòng hiệu lực (server + chỉnh sửa tại chỗ) -----
  const rows: Row[] = useMemo(() => (detail?.items ?? []).map((item) => {
    const d = drafts[item.id];
    const baseCounted = item.countedQuantity == null ? "" : String(item.countedQuantity);
    const baseNote = item.note ?? "";
    const countedStr = d?.counted ?? baseCounted;
    const note = d?.note ?? baseNote;
    const parsed = parseCount(countedStr);
    const counted = parsed.valid ? parsed.value : null;
    const dirty = !!d && (
      !parsed.valid
      || parsed.value !== (item.countedQuantity ?? null)
      || note.trim() !== baseNote.trim()
    );
    return {
      item, countedStr, note, valid: parsed.valid, counted,
      diff: counted == null ? null : counted - item.systemQuantity,
      dirty,
    };
  }), [detail, drafts]);

  const dirtyRows = rows.filter((r) => r.dirty);
  const invalidCount = rows.filter((r) => !r.valid).length;
  const dirtyCount = dirtyRows.length;

  const stats = useMemo(() => {
    let counted = 0, lines = 0, units = 0, value = 0, moved = 0;
    for (const r of rows) {
      if (r.counted != null) counted++;
      if (r.diff != null && r.diff !== 0) {
        lines++;
        units += r.diff;
        value += r.diff * r.item.unitCost;
      }
      if (r.item.currentStock !== r.item.systemQuantity) moved++;
    }
    return { total: rows.length, counted, uncounted: rows.length - counted, lines, units, value, moved };
  }, [rows]);

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "uncounted" && r.counted != null) return false;
      if (filter === "diff" && !(r.diff != null && r.diff !== 0)) return false;
      if (!q) return true;
      return r.item.productName.toLowerCase().includes(q)
        || (r.item.location ?? "").toLowerCase().includes(q)
        || String(r.item.productId) === q;
    });
  }, [rows, filter, search]);

  // ----- Cảnh báo rời trang khi còn thay đổi chưa lưu -----
  useEffect(() => {
    if (dirtyCount === 0) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirtyCount]);

  const setDraft = (item: StocktakeItem, patch: Partial<Draft>) => {
    setDrafts((prev) => {
      const cur = prev[item.id] ?? {
        counted: item.countedQuantity == null ? "" : String(item.countedQuantity),
        note: item.note ?? "",
      };
      return { ...prev, [item.id]: { ...cur, ...patch } };
    });
  };

  const focusRow = (idx: number) => {
    const el = document.querySelector<HTMLInputElement>(`input[data-count-idx="${idx}"]`);
    if (el) { el.focus(); el.select(); }
  };

  // ----- Lưu số đếm (chỉ các dòng thay đổi) -----
  const saveCounts = async (): Promise<boolean> => {
    if (!detail) return false;
    if (invalidCount > 0) {
      toast.error("Số đếm không hợp lệ", `Có ${invalidCount} dòng sai. Số đếm phải là số nguyên từ 0 đến ${fmtNum(MAX_COUNT)}.`);
      return false;
    }
    const sent = dirtyRows;
    if (sent.length === 0) return true;
    setSaving(true);
    try {
      const updated = await warehouseApi.saveCounts(detail.id, {
        items: sent.map((r) => ({ itemId: r.item.id, countedQuantity: r.counted, note: r.note.trim() || null })),
      });
      setDetail(updated);
      // Bỏ bản nháp đã gửi (giữ lại nếu người dùng gõ tiếp trong lúc lưu)
      setDrafts((prev) => {
        const next = { ...prev };
        for (const r of sent) {
          const cur = next[r.item.id];
          if (cur && cur.counted === r.countedStr && cur.note === r.note) delete next[r.item.id];
        }
        return next;
      });
      toast.success("Đã lưu số đếm", `${fmtNum(sent.length)} dòng`);
      return true;
    } catch (err) {
      toast.error("Lưu số đếm thất bại", getApiErrorMessage(err));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const fillSystemQuantities = async () => {
    const targets = rows.filter((r) => r.countedStr.trim() === "");
    if (targets.length === 0) {
      toast.info("Không còn dòng nào chưa đếm");
      return;
    }
    const ok = await confirm({
      title: `Điền số hệ thống cho ${fmtNum(targets.length)} dòng?`,
      message: "Chỉ dùng khi đã kiểm tra thực tế khớp với hệ thống. Thay đổi chỉ được lưu khi bấm “Lưu số đếm”.",
      confirmLabel: "Điền số",
      variant: "warning",
    });
    if (!ok) return;
    setDrafts((prev) => {
      const next = { ...prev };
      for (const r of targets) next[r.item.id] = { counted: String(r.item.systemQuantity), note: r.note };
      return next;
    });
  };

  const discardDrafts = async () => {
    const ok = await confirm({
      title: "Hoàn tác thay đổi?",
      message: `Bỏ ${fmtNum(dirtyCount)} thay đổi chưa lưu và trở về số đã lưu.`,
      confirmLabel: "Hoàn tác",
      variant: "warning",
    });
    if (ok) setDrafts({});
  };

  const handleSubmit = async () => {
    if (!detail) return;
    if (invalidCount > 0) {
      toast.error("Số đếm không hợp lệ", `Có ${invalidCount} dòng sai, vui lòng sửa trước khi gửi duyệt.`);
      return;
    }
    if (stats.uncounted > 0) {
      toast.warning("Chưa đếm xong", `Còn ${fmtNum(stats.uncounted)} sản phẩm chưa nhập số đếm.`);
      setFilter("uncounted");
      return;
    }
    const ok = await confirm({
      title: "Gửi duyệt phiếu kiểm kho?",
      message: `${fmtNum(stats.lines)} dòng chênh lệch (${signed(stats.units)} đơn vị, ${signedVND(stats.value)}). `
        + "Sau khi gửi, số đếm bị khóa cho đến khi được duyệt hoặc trả lại."
        + (dirtyCount > 0 ? ` ${fmtNum(dirtyCount)} thay đổi chưa lưu sẽ được lưu trước.` : ""),
      confirmLabel: "Gửi duyệt",
      variant: "info",
    });
    if (!ok) return;
    setSubmitting(true);
    try {
      if (dirtyCount > 0 && !(await saveCounts())) return;
      const updated = await warehouseApi.submitStocktake(detail.id);
      setDetail(updated);
      setDrafts({});
      toast.success("Đã gửi duyệt", updated.code);
    } catch (err) {
      toast.error("Gửi duyệt thất bại", getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const goBack = async () => {
    if (dirtyCount > 0) {
      const ok = await confirm({
        title: "Rời trang khi chưa lưu?",
        message: `Bạn có ${fmtNum(dirtyCount)} thay đổi số đếm chưa lưu. Rời trang sẽ mất các thay đổi này.`,
        confirmLabel: "Rời trang",
        variant: "warning",
      });
      if (!ok) return;
    }
    navigate("/admin/stocktakes");
  };

  // ----- Render -----
  if (loading && !detail) {
    return (
      <div className="space-y-4">
        <div className="h-36 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />)}
        </div>
        <div className="h-96 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800" />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white px-6 py-16 text-center dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="mb-2 text-4xl">📋</div>
        <p className="text-theme-sm text-gray-500">{loadError ?? "Không tìm thấy phiếu kiểm kho."}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Link to="/admin/stocktakes" className="inline-flex h-9 items-center rounded-lg px-3 text-theme-sm text-brand-600 hover:underline">
            ← Danh sách phiếu
          </Link>
          {Number.isInteger(id) && id > 0 && <Button size="sm" variant="outline" onClick={() => void load()}>Thử lại</Button>}
        </div>
      </div>
    );
  }

  const canCancel = (canStocktake || canAdjust) && (status === "Counting" || status === "Submitted");
  const canReview = canAdjust && status === "Submitted";
  const pct = stats.total > 0 ? Math.round((stats.counted / stats.total) * 100) : 0;
  const busy = saving || submitting;

  const reviewerLabel = status === "Approved" ? "Người duyệt"
    : status === "Cancelled" ? "Người hủy"
    : status === "Counting" ? "Trả lại bởi"
    : "Trả lại lần trước bởi";

  return (
    <div className="space-y-5 pb-20">
      {/* Breadcrumb */}
      <button type="button" onClick={() => void goBack()}
        className="text-theme-sm text-gray-500 hover:text-brand-600 dark:hover:text-brand-400">
        ← Danh sách phiếu kiểm kho
      </button>

      {/* Header */}
      <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-theme-sm font-semibold text-brand-600 dark:text-brand-400">{detail.code}</span>
              <StatusBadge status={detail.status} />
            </div>
            <h1 className="mt-1 text-title-sm font-bold text-gray-900 dark:text-white">{detail.title}</h1>
            {detail.scope && <p className="mt-1 text-theme-sm text-gray-500">Phạm vi: {detail.scope}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canCancel && (
              <Button variant="ghost" size="sm" className="text-error-500 hover:bg-error-50 dark:text-error-400 dark:hover:bg-error-500/10"
                disabled={busy} onClick={() => setDialog("cancel")}>
                Hủy phiếu
              </Button>
            )}
            {editable && (
              <>
                <Button variant="outline" size="sm" disabled={busy || dirtyCount === 0} onClick={() => void saveCounts()}>
                  {saving && !submitting ? "Đang lưu..." : "Lưu số đếm"}
                </Button>
                <Button size="sm" disabled={busy} onClick={() => void handleSubmit()}>
                  {submitting ? "Đang gửi..." : "Gửi duyệt"}
                </Button>
              </>
            )}
            {canReview && (
              <>
                <Button variant="outline" size="sm" onClick={() => setDialog("reject")}>Trả lại kiểm lại</Button>
                <Button size="sm" onClick={() => setDialog("approve")}>Duyệt &amp; cân bằng kho</Button>
              </>
            )}
          </div>
        </div>

        {status === "Counting" && detail.reviewNote && (
          <div className="mt-4 flex gap-3 rounded-xl border border-warning-300 bg-warning-50 p-4 dark:border-warning-500/40 dark:bg-warning-500/10">
            <span className="text-xl leading-none">↩️</span>
            <div>
              <p className="font-semibold text-warning-800 dark:text-warning-300">Phiếu bị trả lại: {detail.reviewNote}</p>
              {detail.reviewedAt && (
                <p className="mt-0.5 text-theme-xs text-warning-700 dark:text-warning-400">
                  {detail.reviewedByName || "—"} · {fmtDT(detail.reviewedAt)}
                </p>
              )}
            </div>
          </div>
        )}
        {status !== "Counting" && detail.reviewNote && (
          <div className="mt-4 rounded-xl bg-gray-50 p-3 dark:bg-white/[0.03]">
            <p className="text-theme-xs font-medium text-gray-400">
              {status === "Approved" ? "Ghi chú duyệt" : status === "Cancelled" ? "Lý do hủy" : "Lý do trả lại lần trước"}
            </p>
            <p className="mt-0.5 text-theme-sm text-gray-700 dark:text-gray-300">{detail.reviewNote}</p>
          </div>
        )}

        <div className="mt-5 grid gap-4 border-t border-gray-100 pt-4 dark:border-gray-800 sm:grid-cols-3">
          <InfoItem label="Người tạo" name={detail.createdByName} at={detail.createdAt} />
          <InfoItem label="Người gửi duyệt" name={detail.submittedByName} at={detail.submittedAt} />
          <InfoItem label={reviewerLabel} name={detail.reviewedByName} at={detail.reviewedAt} />
        </div>

        {detail.notes && (
          <div className="mt-4 rounded-xl bg-gray-50 p-3 dark:bg-white/[0.03]">
            <p className="text-theme-xs font-medium text-gray-400">Ghi chú</p>
            <p className="mt-0.5 whitespace-pre-line text-theme-sm text-gray-700 dark:text-gray-300">{detail.notes}</p>
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Tiến độ đếm" sub={
          <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
            <div className={cn("h-full rounded-full", pct >= 100 ? "bg-success-500" : "bg-brand-500")} style={{ width: `${pct}%` }} />
          </div>
        }>
          {fmtNum(stats.counted)}/{fmtNum(stats.total)} <span className="text-theme-sm font-medium text-gray-400">({pct}%)</span>
        </Stat>
        <Stat label="Dòng chênh lệch" sub={dirtyCount > 0 ? "Gồm thay đổi chưa lưu" : undefined}>{fmtNum(stats.lines)}</Stat>
        <Stat label="Chênh lệch đơn vị"><span className={diffCls(stats.units)}>{signed(stats.units)}</span></Stat>
        <Stat label="Chênh lệch giá trị" sub="Theo giá vốn bình quân">
          <span className={diffCls(stats.value)}>{signedVND(stats.value)}</span>
        </Stat>
      </div>

      {showCurrentStock && stats.moved > 0 && (
        <div className="rounded-xl border border-blue-light-200 bg-blue-light-50 p-3 text-theme-sm text-blue-light-700 dark:border-blue-light-500/30 dark:bg-blue-light-500/10 dark:text-blue-light-300">
          {fmtNum(stats.moved)} sản phẩm có tồn kho thay đổi trong lúc kiểm (do bán/nhập phát sinh) — xem cột “Tồn hiện tại”.
          Khi duyệt, hệ thống áp phần chênh lệch (đếm − hệ thống) lên tồn hiện tại nên không làm mất các giao dịch đó.
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-xl border border-gray-200 bg-white p-1 dark:border-gray-800 dark:bg-white/[0.03]">
          {([
            { v: "all", l: `Tất cả (${fmtNum(stats.total)})` },
            { v: "uncounted", l: `Chưa đếm (${fmtNum(stats.uncounted)})` },
            { v: "diff", l: `Chênh lệch (${fmtNum(stats.lines)})` },
          ] as const).map((o) => (
            <button key={o.v} type="button" onClick={() => setFilter(o.v)}
              className={cn(
                "whitespace-nowrap rounded-lg px-3 py-1.5 text-theme-xs font-medium transition-colors",
                filter === o.v ? "bg-brand-500 text-white" : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-white/5",
              )}>
              {o.l}
            </button>
          ))}
        </div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm sản phẩm, vị trí..."
          className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-theme-sm text-gray-700 focus:border-brand-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 sm:w-64" />
        {editable && stats.uncounted > 0 && (
          <Button variant="outline" size="sm" className="ml-auto" onClick={() => void fillSystemQuantities()}>
            Điền số hệ thống cho dòng chưa đếm
          </Button>
        )}
      </div>

      {/* Items */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        {visibleRows.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mb-2 text-3xl">🔍</div>
            <p className="text-theme-sm text-gray-500">
              {filter === "uncounted" && !search ? "Đã đếm hết tất cả sản phẩm."
                : filter === "diff" && !search ? "Không có dòng nào chênh lệch."
                : "Không có sản phẩm nào khớp bộ lọc."}
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="px-3">Sản phẩm</TableHead>
                <TableHead className="px-3">Vị trí</TableHead>
                <TableHead className="px-3 text-right">Hệ thống</TableHead>
                {showCurrentStock && (
                  <TableHead className="px-3 text-right" title="Chỉ hiển thị khi tồn đã thay đổi trong lúc kiểm">Tồn hiện tại</TableHead>
                )}
                <TableHead className="px-3 text-right">Số đếm</TableHead>
                <TableHead className="px-3 text-right">Chênh lệch</TableHead>
                {showAdjusted && <TableHead className="px-3 text-right">Đã điều chỉnh</TableHead>}
                <TableHead className="px-3">Ghi chú</TableHead>
                <TableHead className="px-3">Người đếm</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleRows.map((r, idx) => {
                const it = r.item;
                const moved = it.currentStock !== it.systemQuantity;
                return (
                  <TableRow key={it.id} className={cn(
                    "hover:bg-gray-50/50 dark:hover:bg-white/[0.02]",
                    r.dirty && "bg-warning-50/50 dark:bg-warning-500/5",
                  )}>
                    <TableCell className="px-3 py-2.5">
                      <div className="flex min-w-[220px] items-center gap-3">
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-800">
                          <img src={it.imageUrl ? getImageUrl(it.imageUrl) : IMAGE_PLACEHOLDER}
                            onError={(e) => { (e.target as HTMLImageElement).src = IMAGE_PLACEHOLDER; }}
                            alt="" loading="lazy" className="h-full w-full object-cover" />
                        </div>
                        <div className="min-w-0">
                          <Link to={`/admin/products/${it.productId}`} target="_blank" rel="noreferrer"
                            className="line-clamp-2 font-medium text-gray-800 hover:text-brand-600 dark:text-white dark:hover:text-brand-400">
                            {it.productName}
                          </Link>
                          <p className="text-theme-xs text-gray-400">#{it.productId}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 whitespace-nowrap text-theme-xs">
                      {it.location
                        ? <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-gray-600 dark:bg-white/5 dark:text-gray-300">{it.location}</span>
                        : <span className="text-gray-300 dark:text-gray-600">—</span>}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-right font-semibold text-gray-800 dark:text-white">{fmtNum(it.systemQuantity)}</TableCell>
                    {showCurrentStock && (
                      <TableCell className="px-3 py-2.5 text-right">
                        {moved ? (
                          <span className="cursor-help font-medium text-warning-600 dark:text-warning-400"
                            title={`Tồn đã thay đổi trong lúc kiểm (${signed(it.currentStock - it.systemQuantity)} do bán/nhập phát sinh)`}>
                            {fmtNum(it.currentStock)} ⓘ
                          </span>
                        ) : null}
                      </TableCell>
                    )}
                    <TableCell className="px-3 py-2.5 text-right">
                      {editable ? (
                        <input
                          type="number" inputMode="numeric" min={0} max={MAX_COUNT} step={1}
                          data-count-idx={idx}
                          value={r.countedStr}
                          onChange={(e) => setDraft(it, { counted: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") { e.preventDefault(); focusRow(idx + 1); }
                          }}
                          onWheel={(e) => (e.target as HTMLInputElement).blur()}
                          placeholder="—"
                          aria-label={`Số đếm ${it.productName}`}
                          className={cn(
                            "h-9 w-24 rounded-lg border bg-white px-2 text-right text-theme-sm font-semibold text-gray-800 focus:outline-none dark:bg-gray-900 dark:text-white",
                            !r.valid ? "border-error-400 focus:border-error-500"
                              : r.dirty ? "border-warning-400 focus:border-warning-500"
                              : "border-gray-200 focus:border-brand-400 dark:border-gray-700",
                          )}
                        />
                      ) : (
                        <span className={cn("font-semibold", r.counted == null ? "text-gray-300 dark:text-gray-600" : "text-gray-800 dark:text-white")}>
                          {r.counted == null ? "—" : fmtNum(r.counted)}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className={cn("px-3 py-2.5 text-right font-bold", diffCls(r.diff))}>
                      {r.diff == null ? "—" : r.diff === 0 ? <span className="text-theme-xs font-medium">Khớp</span> : signed(r.diff)}
                    </TableCell>
                    {showAdjusted && (
                      <TableCell className={cn("px-3 py-2.5 text-right font-semibold", diffCls(it.adjustedQuantity ?? null))}>
                        {it.adjustedQuantity == null ? "—" : it.adjustedQuantity === 0 ? <span className="text-theme-xs font-normal">0</span> : signed(it.adjustedQuantity)}
                      </TableCell>
                    )}
                    <TableCell className="px-3 py-2.5">
                      {editable ? (
                        <input value={r.note} maxLength={500}
                          onChange={(e) => setDraft(it, { note: e.target.value })}
                          placeholder="Ghi chú..."
                          aria-label={`Ghi chú ${it.productName}`}
                          className="h-9 w-full min-w-[10rem] rounded-lg border border-gray-200 bg-white px-2 text-theme-xs text-gray-700 focus:border-brand-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200" />
                      ) : (
                        <p className="max-w-xs text-theme-xs text-gray-600 dark:text-gray-400">{r.note || "—"}</p>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 whitespace-nowrap text-theme-xs">
                      {it.countedAt ? (
                        <>
                          <p className="text-gray-700 dark:text-gray-300">{it.countedByName || "—"}</p>
                          <p className="text-gray-400">{fmtDT(it.countedAt)}</p>
                        </>
                      ) : <span className="text-gray-300 dark:text-gray-600">—</span>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {editable && (
        <p className="text-theme-xs text-gray-400">Mẹo: nhấn Enter trong ô số đếm để chuyển xuống dòng kế tiếp.</p>
      )}

      {/* Thanh lưu khi có thay đổi */}
      {editable && dirtyCount > 0 && (
        <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning-300 bg-white/95 px-5 py-3 shadow-theme-lg backdrop-blur dark:border-warning-500/40 dark:bg-gray-900/95">
          <span className="flex items-center gap-2 text-theme-sm text-gray-700 dark:text-gray-200">
            <span className="h-2 w-2 animate-pulse rounded-full bg-warning-500" />
            <b>{fmtNum(dirtyCount)}</b> thay đổi chưa lưu
            {invalidCount > 0 && <span className="text-error-500">· {fmtNum(invalidCount)} dòng không hợp lệ</span>}
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => void discardDrafts()}>Hoàn tác</Button>
            <Button size="sm" disabled={busy || invalidCount > 0} onClick={() => void saveCounts()}>
              {saving ? "Đang lưu..." : "Lưu số đếm"}
            </Button>
          </div>
        </div>
      )}

      {dialog && (
        <ReviewDialog kind={dialog} detail={detail} onClose={() => setDialog(null)}
          onDone={(d) => { setDetail(d); setDrafts({}); setDialog(null); }} />
      )}
    </div>
  );
}
