import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { clsx } from "clsx";
import {
  purchaseOrderApi,
  formatDateOnly,
  isOpenPurchaseStatus,
  isPurchaseOverdue,
  parseServerDate,
  purchaseStatusMeta,
  type PurchaseOrderDetailDto,
  type PurchaseOrderItemDto,
} from "@/api/purchasing.api";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { PERMS } from "@/auth/permissions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, Textarea } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/components/ui/Table";
import { getApiErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatVND } from "@/utils/format";
import { getImageUrl, IMAGE_PLACEHOLDER } from "@/utils/image";

// Lưu ý: dùng clsx thay cho cn() ở file này — twMerge coi "text-theme-*" là màu chữ
// nên sẽ xóa cỡ chữ khi gộp với "text-gray-*".

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-theme-xs text-gray-400">{label}</p>
      <div className="mt-0.5 text-theme-sm font-medium text-gray-800 dark:text-white">{children}</div>
    </div>
  );
}

const numInputCls =
  "h-10 w-24 rounded-lg border bg-white px-3 text-right text-theme-sm tabular-nums text-gray-800 focus:outline-none dark:bg-gray-900 dark:text-gray-200";

// ── Nhận hàng ─────────────────────────────────────────────────────────────────
function ReceiveModal({ order, onClose, onDone }: {
  order: PurchaseOrderDetailDto;
  onClose: () => void;
  onDone: (d: PurchaseOrderDetailDto) => void;
}) {
  const toast = useToast();
  const lines = useMemo(() => order.items.filter((i) => i.remainingQuantity > 0), [order.items]);
  const [qty, setQty] = useState<Record<number, string>>(
    () => Object.fromEntries(lines.map((l) => [l.id, String(l.remainingQuantity)])),
  );
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const lineError = (l: PurchaseOrderItemDto): string | undefined => {
    const raw = (qty[l.id] ?? "").trim();
    if (!raw) return "Nhập số lượng (0 nếu chưa nhận).";
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > l.remainingQuantity) return `Từ 0 đến ${l.remainingQuantity}.`;
    return undefined;
  };
  const value = (l: PurchaseOrderItemDto) => {
    const n = Number(qty[l.id]);
    return Number.isInteger(n) && n > 0 ? Math.min(n, l.remainingQuantity) : 0;
  };

  const totalUnits = lines.reduce((s, l) => s + value(l), 0);
  const totalLines = lines.filter((l) => value(l) > 0).length;
  const anyError = lines.some((l) => !!lineError(l));
  const remainingAfter = lines.reduce((s, l) => s + (l.remainingQuantity - value(l)), 0);
  const noteError = note.trim().length > 1000 ? "Ghi chú tối đa 1000 ký tự." : undefined;

  const setAll = (full: boolean) =>
    setQty(Object.fromEntries(lines.map((l) => [l.id, full ? String(l.remainingQuantity) : "0"])));

  const submit = async () => {
    setSubmitted(true);
    setServerError(null);
    if (anyError || noteError) return;
    if (totalUnits === 0) {
      setServerError("Nhập số lượng thực nhận cho ít nhất một dòng.");
      return;
    }
    setSaving(true);
    try {
      const res = await purchaseOrderApi.receive(order.id, {
        items: lines.filter((l) => value(l) > 0).map((l) => ({ itemId: l.id, quantity: value(l) })),
        note: note.trim() || null,
      });
      toast.success("Đã nhận hàng và cộng tồn kho", `${totalUnits} đơn vị · ${order.purchaseNumber}`);
      onDone(res);
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setServerError(msg);
      toast.error("Nhận hàng thất bại", msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={saving ? () => undefined : onClose} size="xl"
      title={`Nhận hàng · ${order.purchaseNumber}`}
      description={`${order.supplierName} · còn ${order.totalQuantity - order.receivedQuantity} đơn vị chưa nhận`}
      footer={
        <>
          <span className="mr-auto text-theme-sm text-gray-500">
            Nhận <strong className="text-gray-900 dark:text-white">{totalUnits}</strong> đơn vị / {totalLines} dòng
            {totalUnits > 0 && (
              <> → phiếu sẽ {remainingAfter === 0 ? <strong className="text-success-600">Đã nhận đủ</strong> : <>còn thiếu <strong>{remainingAfter}</strong></>}</>
            )}
          </span>
          <Button variant="outline" onClick={onClose} disabled={saving}>Hủy</Button>
          <Button onClick={() => void submit()} disabled={saving || totalUnits === 0}>
            {saving ? "Đang nhận..." : "Xác nhận nhận hàng"}
          </Button>
        </>
      }>
      <div className="space-y-4">
        {serverError && (
          <div className="rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-theme-sm text-error-600 whitespace-pre-line dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-400">
            {serverError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-theme-sm text-gray-500">Nhập số lượng thực nhận cho từng dòng. Để 0 với dòng chưa giao.</p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setAll(false)}>Đặt tất cả về 0</Button>
            <Button size="sm" variant="outline" onClick={() => setAll(true)}>Nhận đủ tất cả</Button>
          </div>
        </div>

        <div className="divide-y divide-gray-100 rounded-xl border border-gray-100 dark:divide-gray-800 dark:border-gray-800">
          {lines.map((l) => {
            const err = submitted ? lineError(l) : undefined;
            return (
              <div key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <img src={l.imageUrl ? getImageUrl(l.imageUrl) : IMAGE_PLACEHOLDER}
                  onError={(e) => { (e.target as HTMLImageElement).src = IMAGE_PLACEHOLDER; }}
                  alt="" className="h-10 w-10 shrink-0 rounded-lg bg-gray-100 object-cover dark:bg-gray-800" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-theme-sm font-medium text-gray-800 dark:text-white">{l.productName}</p>
                  <p className="text-theme-xs text-gray-400">
                    Đặt {l.quantity} · đã nhận {l.receivedQuantity} · <span className="font-medium text-warning-600 dark:text-warning-400">còn {l.remainingQuantity}</span>
                  </p>
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-2">
                    <input type="number" inputMode="numeric" min={0} max={l.remainingQuantity} step={1}
                      aria-label={`Số lượng nhận ${l.productName}`}
                      value={qty[l.id] ?? ""}
                      onChange={(e) => setQty((q) => ({ ...q, [l.id]: e.target.value }))}
                      className={clsx(numInputCls, err
                        ? "border-error-400 focus:border-error-500 dark:border-error-500/60"
                        : "border-gray-200 focus:border-brand-400 dark:border-gray-800")} />
                    <span className="w-10 text-left text-theme-xs text-gray-400">/ {l.remainingQuantity}</span>
                  </div>
                  {err && <p className="mt-1 text-theme-xs text-error-500">{err}</p>}
                </div>
              </div>
            );
          })}
        </div>

        <Field label="Ghi chú nhận hàng" error={noteError}
          hint="VD: số phiếu giao hàng của NCC, tình trạng thùng hàng...">
          <Textarea rows={2} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

// ── Hủy / đóng phiếu ──────────────────────────────────────────────────────────
function CancelModal({ order, mode, onClose, onDone }: {
  order: PurchaseOrderDetailDto;
  mode: "cancel" | "close";
  onClose: () => void;
  onDone: (d: PurchaseOrderDetailDto) => void;
}) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const missing = order.totalQuantity - order.receivedQuantity;

  const reasonError = !reason.trim()
    ? "Vui lòng nhập lý do."
    : reason.trim().length > 500 ? "Lý do tối đa 500 ký tự." : undefined;

  const submit = async () => {
    setSubmitted(true);
    setServerError(null);
    if (reasonError) return;
    setSaving(true);
    try {
      const res = await purchaseOrderApi.cancel(order.id, reason.trim());
      toast.success(mode === "cancel" ? "Đã hủy phiếu nhập" : "Đã đóng phiếu nhập", order.purchaseNumber);
      onDone(res);
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setServerError(msg);
      toast.error(mode === "cancel" ? "Hủy phiếu thất bại" : "Đóng phiếu thất bại", msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={saving ? () => undefined : onClose} size="md"
      title={mode === "cancel" ? `Hủy phiếu ${order.purchaseNumber}` : `Đóng phiếu ${order.purchaseNumber} (thiếu hàng)`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Quay lại</Button>
          <Button variant="danger" onClick={() => void submit()} disabled={saving}>
            {saving ? "Đang xử lý..." : mode === "cancel" ? "Hủy phiếu" : "Đóng phiếu"}
          </Button>
        </>
      }>
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-warning-200 bg-warning-50 p-4 dark:border-warning-500/30 dark:bg-warning-500/10">
          <span className="text-xl">⚠️</span>
          <p className="text-theme-sm text-warning-700 dark:text-warning-400">
            {mode === "cancel"
              ? "Phiếu chưa nhận hàng sẽ chuyển sang Đã hủy và không thể nhận hàng hay sửa nữa."
              : `Không chờ phần còn lại nữa: ${missing} đơn vị chưa giao sẽ bị bỏ. Hàng đã nhận và tồn kho giữ nguyên.`}
          </p>
        </div>
        {serverError && (
          <div className="rounded-xl border border-error-200 bg-error-50 px-4 py-3 text-theme-sm text-error-600 whitespace-pre-line dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-400">
            {serverError}
          </div>
        )}
        <Field label="Lý do" required error={submitted ? reasonError : undefined} hint="Lý do được ghi vào ghi chú của phiếu.">
          <Textarea rows={3} value={reason} maxLength={500} autoFocus
            placeholder={mode === "cancel" ? "VD: NCC hết hàng, đổi sang NCC khác..." : "VD: NCC báo ngừng sản xuất mẫu này..."}
            onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function PurchaseOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const orderId = Number(id);
  const navigate = useNavigate();
  const { hasPermission } = useAuth();

  const [order, setOrder] = useState<PurchaseOrderDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [cancelMode, setCancelMode] = useState<"cancel" | "close" | null>(null);

  const load = useCallback(async () => {
    if (!Number.isInteger(orderId) || orderId <= 0) {
      setLoadError("Mã phiếu nhập không hợp lệ.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      setOrder(await purchaseOrderApi.getById(orderId));
    } catch (err) {
      setLoadError(getApiErrorMessage(err, "Không tải được phiếu nhập."));
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => { void load(); }, [load]);

  if (loading && !order) {
    return (
      <div className="space-y-4">
        <div className="h-9 w-72 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-800" />
        <div className="h-44 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800" />
        <div className="h-72 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800" />
      </div>
    );
  }

  if (loadError || !order) {
    return (
      <Card className="mx-auto max-w-lg py-12 text-center">
        <div className="mb-2 text-4xl">⚠️</div>
        <p className="font-medium text-gray-800 dark:text-white">Không mở được phiếu nhập</p>
        <p className="mt-1 text-theme-sm text-gray-500 whitespace-pre-line">{loadError}</p>
        <div className="mt-5 flex justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate("/admin/purchase-orders")}>← Danh sách phiếu nhập</Button>
          <Button size="sm" onClick={() => void load()}>Thử lại</Button>
        </div>
      </Card>
    );
  }

  const meta = purchaseStatusMeta(order.status);
  const open = isOpenPurchaseStatus(order.status);
  const overdue = isPurchaseOverdue(order.status, order.expectedDate);
  const receivedAny = order.receivedQuantity > 0 || order.items.some((i) => i.receivedQuantity > 0);
  const pct = order.totalQuantity > 0 ? Math.min(100, Math.round((order.receivedQuantity / order.totalQuantity) * 100)) : 0;
  const receivedValue = order.items.reduce((s, i) => s + i.receivedQuantity * i.unitCost, 0);

  const canManage = hasPermission(PERMS.PurchasingManage);
  const canReceive = hasPermission(PERMS.PurchasingReceive) && open && order.items.some((i) => i.remainingQuantity > 0);
  const canEdit = canManage && order.status === "Pending" && !receivedAny;
  const canCancel = canManage && order.status === "Pending" && !receivedAny;
  const canClose = canManage && (order.status === "Partial" || (order.status === "Pending" && receivedAny));

  const onUpdated = (d: PurchaseOrderDetailDto) => {
    setOrder(d);
    setReceiveOpen(false);
    setCancelMode(null);
  };

  // Ghi chú của lần nhận có dạng "Nhận hàng PNxxxx — ghi chú" → bỏ phần tiền tố
  const receiptNote = (n?: string | null) => {
    if (!n) return "";
    const prefix = `Nhận hàng ${order.purchaseNumber}`;
    return (n.startsWith(prefix) ? n.slice(prefix.length) : n).replace(/^\s*—\s*/, "").trim();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/admin/purchase-orders" className="text-theme-xs text-gray-500 hover:text-brand-500">← Phiếu nhập hàng</Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-bold text-gray-900 dark:text-white">{order.purchaseNumber}</h1>
            <Badge color={meta.color} size="md">{meta.label}</Badge>
            {overdue && <Badge color="error" variant="solid">Trễ hạn</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <Button size="sm" variant="outline" onClick={() => navigate(`/admin/purchase-orders/${order.id}/edit`)}>
              Sửa
            </Button>
          )}
          {canCancel && (
            <Button size="sm" variant="outline" onClick={() => setCancelMode("cancel")}
              className="text-error-600 ring-error-300 hover:bg-error-50 dark:text-error-400 dark:ring-error-500/40 dark:hover:bg-error-500/10">
              Hủy phiếu
            </Button>
          )}
          {canClose && (
            <Button size="sm" variant="outline" onClick={() => setCancelMode("close")}>
              Đóng phiếu (thiếu hàng)
            </Button>
          )}
          {canReceive && (
            <Button size="sm" onClick={() => setReceiveOpen(true)}>
              Nhận hàng
            </Button>
          )}
        </div>
      </div>

      {/* Thông tin + tiến độ */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Info label="Nhà cung cấp">
              <span>{order.supplierName}</span>
              {(order.supplierPhone || order.supplierEmail) && (
                <div className="mt-0.5 space-y-0.5 text-theme-xs font-normal text-gray-500">
                  {order.supplierPhone && <a href={`tel:${order.supplierPhone}`} className="block hover:text-brand-500">📞 {order.supplierPhone}</a>}
                  {order.supplierEmail && <a href={`mailto:${order.supplierEmail}`} className="block truncate hover:text-brand-500">✉️ {order.supplierEmail}</a>}
                </div>
              )}
            </Info>
            <Info label="Ngày lập">{formatDateTime(parseServerDate(order.orderDate)) || "—"}</Info>
            <Info label="Dự kiến giao">
              {order.expectedDate ? (
                <span className={overdue ? "text-error-600 dark:text-error-400" : undefined}>
                  {formatDateOnly(order.expectedDate)}{overdue && " · Trễ hạn"}
                </span>
              ) : "—"}
            </Info>
            <Info label="Người lập">{order.createdBy || "—"}</Info>
            <Info label="Số dòng">{order.itemCount} sản phẩm · {order.totalQuantity} đơn vị</Info>
            <Info label="Tổng tiền">
              <span className="text-lg font-bold">{formatVND(order.totalAmount)}</span>
            </Info>
          </div>
          {order.notes && (
            <div className="mt-4 rounded-xl bg-gray-50 p-3 dark:bg-white/[0.03]">
              <p className="text-theme-xs font-medium text-gray-400">Ghi chú</p>
              <p className="mt-1 whitespace-pre-line text-theme-sm text-gray-700 dark:text-gray-300">{order.notes}</p>
            </div>
          )}
        </Card>

        <Card>
          <p className="text-theme-xs font-semibold uppercase tracking-wider text-gray-400">Tiến độ nhận hàng</p>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-gray-900 dark:text-white">
              {order.receivedQuantity}<span className="text-base font-medium text-gray-400">/{order.totalQuantity}</span>
            </span>
            <span className="text-theme-sm font-medium text-gray-500">{pct}%</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
            <div className={clsx("h-full rounded-full", pct >= 100 ? "bg-success-500" : pct > 0 ? "bg-blue-light-500" : "bg-gray-300 dark:bg-gray-600")}
              style={{ width: `${pct}%` }} />
          </div>
          <dl className="mt-4 space-y-2 text-theme-sm">
            <div className="flex justify-between"><dt className="text-gray-500">Giá trị đã nhận</dt><dd className="font-medium text-gray-800 dark:text-white">{formatVND(receivedValue)}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-500">Còn chờ giao</dt><dd className="font-medium text-gray-800 dark:text-white">{order.totalQuantity - order.receivedQuantity} đơn vị</dd></div>
            <div className="flex justify-between"><dt className="text-gray-500">Số lần nhận</dt><dd className="font-medium text-gray-800 dark:text-white">{order.receipts.length}</dd></div>
          </dl>
          {canReceive && (
            <Button size="sm" fullWidth className="mt-4" onClick={() => setReceiveOpen(true)}>Nhận hàng</Button>
          )}
        </Card>
      </div>

      {/* Sản phẩm */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.03]">
        <div className="border-b border-gray-100 px-5 py-4 dark:border-gray-800">
          <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">Sản phẩm ({order.items.length})</h2>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Sản phẩm</TableHead>
              <TableHead className="text-right">Đặt</TableHead>
              <TableHead className="text-right">Đã nhận</TableHead>
              <TableHead className="text-right">Còn lại</TableHead>
              <TableHead className="text-right">Đơn giá</TableHead>
              <TableHead className="text-right">Thành tiền</TableHead>
              <TableHead className="text-right">Tồn hiện tại</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.items.map((i) => (
              <TableRow key={i.id}>
                <TableCell>
                  <div className="flex min-w-60 items-center gap-3">
                    <img src={i.imageUrl ? getImageUrl(i.imageUrl) : IMAGE_PLACEHOLDER}
                      onError={(e) => { (e.target as HTMLImageElement).src = IMAGE_PLACEHOLDER; }}
                      alt="" className="h-11 w-11 shrink-0 rounded-lg bg-gray-100 object-cover dark:bg-gray-800" />
                    <div className="min-w-0">
                      <p className="line-clamp-2 font-medium text-gray-800 dark:text-white">{i.productName}</p>
                      <p className="text-theme-xs text-gray-400">#{i.productId}{i.notes ? ` · ${i.notes}` : ""}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums">{i.quantity}</TableCell>
                <TableCell className="text-right tabular-nums">
                  <span className={i.receivedQuantity >= i.quantity ? "font-semibold text-success-600 dark:text-success-500" : undefined}>
                    {i.receivedQuantity}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {i.remainingQuantity > 0
                    ? <span className={open ? "font-semibold text-warning-600 dark:text-warning-400" : "text-gray-400"}>{i.remainingQuantity}</span>
                    : <span className="text-gray-300 dark:text-gray-600">0</span>}
                </TableCell>
                <TableCell className="text-right tabular-nums whitespace-nowrap">{formatVND(i.unitCost)}</TableCell>
                <TableCell className="text-right tabular-nums whitespace-nowrap font-semibold">
                  <span className="text-gray-900 dark:text-white">{formatVND(i.totalCost)}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  <span className={i.currentStock <= 0 ? "font-semibold text-error-600 dark:text-error-400" : undefined}>
                    {i.currentStock}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <tfoot>
            <tr className="border-t border-gray-200 bg-gray-50/60 dark:border-gray-800 dark:bg-white/[0.02]">
              <td className="px-5 py-3 text-theme-sm font-medium text-gray-600 dark:text-gray-300">Tổng cộng</td>
              <td className="px-5 py-3 text-right text-theme-sm font-semibold tabular-nums text-gray-800 dark:text-white">{order.totalQuantity}</td>
              <td className="px-5 py-3 text-right text-theme-sm font-semibold tabular-nums text-gray-800 dark:text-white">{order.receivedQuantity}</td>
              <td className="px-5 py-3 text-right text-theme-sm font-semibold tabular-nums text-gray-800 dark:text-white">{order.totalQuantity - order.receivedQuantity}</td>
              <td />
              <td className="px-5 py-3 text-right text-base font-bold tabular-nums whitespace-nowrap text-gray-900 dark:text-white">{formatVND(order.totalAmount)}</td>
              <td />
            </tr>
          </tfoot>
        </Table>
      </div>

      {/* Lịch sử nhận hàng */}
      <Card>
        <h2 className="mb-4 text-base font-semibold text-gray-800 dark:text-white/90">Lịch sử nhận hàng</h2>
        {order.receipts.length === 0 ? (
          <div className="py-8 text-center">
            <div className="mb-2 text-3xl">🚚</div>
            <p className="text-theme-sm text-gray-500">
              {open ? "Chưa nhận lần nào. Bấm “Nhận hàng” khi hàng về kho." : "Phiếu không có lần nhận hàng nào."}
            </p>
          </div>
        ) : (
          <ol className="relative ml-2 space-y-6 border-l border-gray-200 pl-6 dark:border-gray-800">
            {order.receipts.map((r, idx) => {
              const n = receiptNote(r.note);
              return (
                <li key={`${r.receivedAt}-${idx}`} className="relative">
                  <span className="absolute -left-[33px] top-1 flex h-4 w-4 items-center justify-center rounded-full bg-success-500 ring-4 ring-white dark:ring-gray-900">
                    <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                  </span>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-theme-sm font-semibold text-gray-800 dark:text-white">
                      Nhận {r.totalQuantity} đơn vị
                      {r.receivedBy && <span className="font-normal text-gray-500"> · {r.receivedBy}</span>}
                    </p>
                    <span className="text-theme-xs text-gray-400">{formatDateTime(parseServerDate(r.receivedAt))}</span>
                  </div>
                  {n && <p className="mt-1 text-theme-sm italic text-gray-600 dark:text-gray-400">“{n}”</p>}
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {r.lines.map((ln, j) => (
                      <li key={j} className="rounded-lg bg-gray-100 px-2 py-1 text-theme-xs text-gray-600 dark:bg-white/5 dark:text-gray-300">
                        {ln.productName} <span className="font-semibold text-success-600 dark:text-success-500">+{ln.quantity}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      {receiveOpen && (
        <ReceiveModal order={order} onClose={() => setReceiveOpen(false)} onDone={onUpdated} />
      )}
      {cancelMode && (
        <CancelModal order={order} mode={cancelMode} onClose={() => setCancelMode(null)} onDone={onUpdated} />
      )}
    </div>
  );
}
