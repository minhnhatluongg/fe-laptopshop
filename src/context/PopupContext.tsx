import {
  createContext, useContext, useId, useLayoutEffect, useMemo, useRef, useState,
  type ReactNode,
} from "react";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/Button";

const variants = {
  success: { Icon: CircleCheck, color: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400" },
  error: { Icon: CircleAlert, color: "bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-400" },
  warning: { Icon: TriangleAlert, color: "bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-400" },
  info: { Icon: Info, color: "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400" },
};

type Kind = keyof typeof variants;
interface Options {
  label?: string;
  onDismiss?: () => void;
  secondary?: { label: string; action: () => void };
}
type PopupApi = Record<Kind, (title: string, message?: string, options?: Options) => void>;
interface Notice {
  id: number;
  kind: Kind;
  title: string;
  message?: string;
  options?: Options;
}

const PopupContext = createContext<PopupApi | null>(null);

export function usePopup() {
  const api = useContext(PopupContext);
  if (!api) throw new Error("usePopup must be used inside PopupProvider");
  return api;
}

function readableMessage(message?: string) {
  if (message === "Network Error" || message === "Failed to fetch")
    return "Không thể kết nối. Bạn kiểm tra mạng rồi thử lại nhé.";
  if (/^timeout of \d+ms exceeded$/i.test(message ?? ""))
    return "Máy chủ phản hồi quá lâu. Vui lòng thử lại sau.";
  if (/^Request failed( with status code \d+)?$/i.test(message ?? ""))
    return "Không thể hoàn tất yêu cầu. Vui lòng thử lại sau.";
  return message;
}

export function PopupProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<Notice[]>([]);
  const nextId = useRef(0);
  // Keep the API stable for screens that depend on it in data-fetching effects.
  const api = useMemo<PopupApi>(() => {
    const show = (kind: Kind): PopupApi[Kind] => (title, message, options) => {
      const item = { id: nextId.current++, kind, title, message: readableMessage(message), options };
      setQueue(items => items.some(n =>
        n.kind === kind && n.title === title && n.message === item.message
      ) ? items : [...items, item]);
    };
    return { success: show("success"), error: show("error"), warning: show("warning"), info: show("info") };
  }, []);

  const current = queue[0];
  return (
    <PopupContext.Provider value={api}>
      {children}
      {current && (
        <NotificationDialog
          key={current.id}
          notice={current}
          onClose={() => setQueue(items => items.filter(n => n.id !== current.id))}
        />
      )}
    </PopupContext.Provider>
  );
}

function NotificationDialog({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const id = useId();
  const { kind, title, message, options } = notice;
  const { Icon, color } = variants[kind];
  const urgent = kind === "error" || kind === "warning";

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    primary.current?.focus({ preventScroll: true });
    return () => element.close();
  }, []);

  function dismiss(action = options?.onDismiss) {
    dialog.current?.close();
    onClose();
    action?.();
  }

  return (
    <dialog
      ref={dialog}
      role={urgent ? "alertdialog" : "dialog"}
      aria-modal="true"
      aria-labelledby={id}
      aria-describedby={message ? id + "-detail" : undefined}
      className="notification-dialog m-auto max-h-[90dvh] w-[min(26rem,calc(100%-2rem))] max-w-none overflow-y-auto rounded-3xl border border-gray-100 bg-white p-0 text-center shadow-2xl backdrop:bg-gray-950/50 backdrop:backdrop-blur-[4px] dark:border-gray-700 dark:bg-gray-900"
      onKeyDown={event => { if (event.key === "Escape") event.stopPropagation(); }}
      onCancel={event => { event.preventDefault(); dismiss(); }}
      onClick={event => { if (event.target === event.currentTarget) dismiss(); }}
    >
      <div className="relative px-5 pt-8 pb-6 sm:px-8 sm:pb-8">
        <button type="button" aria-label="Đóng" onClick={() => dismiss()}
          className="absolute top-2 right-2 grid size-11 place-items-center rounded-full text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800">
          <X aria-hidden size={19} />
        </button>
        <div className={`mx-auto grid size-16 place-items-center rounded-full ${color}`}>
          <Icon aria-hidden size={34} strokeWidth={2.1} />
        </div>
        <h2 id={id} className="mt-5 text-[22px] leading-tight font-bold tracking-tight text-gray-900 [overflow-wrap:anywhere] dark:text-white">{title}</h2>
        {message && (
          <p id={id + "-detail"} className="mt-2.5 text-[15px] leading-6 whitespace-pre-line text-gray-600 [overflow-wrap:anywhere] dark:text-gray-300">{message}</p>
        )}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
          {options?.secondary && (
            <Button type="button" variant="outline" className="rounded-xl sm:flex-1"
              onClick={() => dismiss(options.secondary?.action)}>{options.secondary.label}</Button>
          )}
          <Button ref={primary} type="button" onClick={() => dismiss()}
            className="rounded-xl font-semibold sm:flex-1 focus-visible:ring-4 focus-visible:ring-brand-500/25 focus-visible:outline-none">
            {options?.label ?? "Đã hiểu"}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
