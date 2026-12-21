/**
 * RichTextEditor — trình soạn thảo bài viết dựa trên TipTap v3.
 * - Giá trị vào/ra là HTML (server sẽ sanitize lại khi lưu).
 * - Vùng soạn thảo dùng chung class `.post-content` với trang đọc bài → WYSIWYG.
 * - Ảnh: tải lên qua fileApi (hoặc dán / kéo-thả file), hoặc chèn bằng URL.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import type { EditorView } from "@tiptap/pm/view";
import { StarterKit } from "@tiptap/starter-kit";
import { Image as ImageExtension } from "@tiptap/extension-image";
import { Placeholder } from "@tiptap/extension-placeholder";
import { TextAlign } from "@tiptap/extension-text-align";
import {
  Bold, CodeXml, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, LoaderCircle,
  Minus, Pilcrow, Quote, Redo2, RemoveFormatting, Strikethrough, TextAlignCenter, TextAlignEnd,
  TextAlignStart, Underline, Undo2, Unlink, Upload,
} from "lucide-react";
import { fileApi } from "@/api/file.api";
import { countWords, readingMinutesOf } from "@/api/post.api";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/context/ToastContext";
import { getApiErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { getImageUrl } from "@/utils/image";
import "./post-content.css";

const MAX_IMAGE_MB = 10;
const IMAGE_TYPES = /^image\/(jpeg|png|gif|webp|avif|bmp)$/i;

export interface RichTextEditorProps {
  /** HTML hiện tại. */
  value: string;
  /** Trả về HTML ("" khi trống). */
  onChange: (html: string) => void;
  placeholder?: string;
  /** false → chỉ đọc, ẩn thanh công cụ. */
  editable?: boolean;
  /** Chiều cao tối thiểu vùng soạn thảo (px). */
  minHeight?: number;
  /** Thư mục con khi tải ảnh lên (fileApi context). */
  uploadContext?: string;
  className?: string;
}

// ── Link helpers ──────────────────────────────────────────────────────────────
interface NormalizedLink { href: string; external: boolean }

/** Chuẩn hoá URL người dùng nhập; null nếu không hợp lệ (javascript:, data:…). */
function normalizeLink(raw: string): NormalizedLink | null {
  const v = raw.trim();
  if (!v) return null;
  if (/^(mailto|tel):/i.test(v)) return { href: v, external: false };
  if (v.startsWith("#") || (v.startsWith("/") && !v.startsWith("//"))) return { href: v, external: false };
  const withProto = v.startsWith("//") ? `https:${v}` : /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  if (!/^https?:\/\//i.test(withProto)) return null;
  try {
    const url = new URL(withProto);
    if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
    return { href: withProto, external: url.host !== window.location.host };
  } catch {
    return null;
  }
}

function validateImageFile(file: File): string | null {
  if (!IMAGE_TYPES.test(file.type)) return `"${file.name}" không phải ảnh JPG, PNG, WEBP, GIF hoặc AVIF.`;
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) return `"${file.name}" lớn hơn ${MAX_IMAGE_MB} MB.`;
  return null;
}

const altFromFileName = (name: string) =>
  name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();

// ── Toolbar button ────────────────────────────────────────────────────────────
function ToolButton({
  label, shortcut, active, disabled, onClick, children,
}: {
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const title = shortcut ? `${label} (${shortcut})` : label;
  return (
    <button
      type="button"
      title={title}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // Giữ selection trong editor khi bấm nút
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-md px-1.5 text-gray-600 transition-colors",
        "hover:bg-gray-100 hover:text-gray-900 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent",
        "dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-white",
        active && "bg-brand-50 text-brand-600 hover:bg-brand-100 hover:text-brand-700 dark:bg-brand-500/15 dark:text-brand-300 dark:hover:bg-brand-500/25",
      )}
    >
      {children}
    </button>
  );
}

const Divider = () => <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-gray-200 dark:bg-gray-700" />;

// ── Link modal ────────────────────────────────────────────────────────────────
function LinkModal({
  open, initialUrl, needsText, onClose, onApply, onRemove,
}: {
  open: boolean;
  initialUrl: string;
  /** Không có vùng chọn → cần nhập chữ hiển thị. */
  needsText: boolean;
  onClose: () => void;
  onApply: (link: NormalizedLink, text: string) => void;
  onRemove: () => void;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);

  const parsed = normalizeLink(url);
  const error = touched && url.trim() && !parsed ? "Đường dẫn không hợp lệ. Dùng http(s)://, /đường-dẫn-nội-bộ, mailto: hoặc tel:." : null;
  const canApply = !!parsed && (!needsText || text.trim().length > 0);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (parsed && canApply) onApply(parsed, text.trim());
  };

  return (
    <Modal open={open} onClose={onClose} title={initialUrl ? "Sửa liên kết" : "Chèn liên kết"} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Đường dẫn" required error={error}
          hint={parsed ? (parsed.external ? "Liên kết ngoài: sẽ mở trong tab mới." : "Liên kết nội bộ: mở ngay trong trang.") : "VD: https://example.com hoặc /products?category=laptop-gaming"}>
          <Input autoFocus value={url} placeholder="https://"
            onChange={(e) => setUrl(e.target.value)} onBlur={() => setTouched(true)} />
        </Field>
        {needsText && (
          <Field label="Chữ hiển thị" required>
            <Input value={text} placeholder="VD: Xem chi tiết sản phẩm" onChange={(e) => setText(e.target.value)} />
          </Field>
        )}
        <div className="flex items-center justify-between gap-2 pt-1">
          {initialUrl ? (
            <Button type="button" variant="ghost" size="sm" className="text-error-600 dark:text-error-400"
              startIcon={<Unlink size={15} />} onClick={onRemove}>
              Gỡ liên kết
            </Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>Hủy</Button>
            <Button type="submit" size="sm" disabled={!canApply}>Áp dụng</Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

// ── Image modal ───────────────────────────────────────────────────────────────
function ImageModal({
  open, uploadContext, onClose, onInsert,
}: {
  open: boolean;
  uploadContext: string;
  onClose: () => void;
  onInsert: (src: string, alt: string) => void;
}) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<"upload" | "url">("upload");
  const [src, setSrc] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [alt, setAlt] = useState("");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [previewOk, setPreviewOk] = useState(true);

  const pickFile = async (file: File) => {
    const invalid = validateImageFile(file);
    if (invalid) { toast.error("Không thể tải ảnh", invalid); return; }
    setUploading(true);
    setProgress(0);
    try {
      const res = await fileApi.upload(file, setProgress, uploadContext);
      // URL tuyệt đối: ảnh trong bài được hiển thị ở domain của web, không phải domain API.
      setSrc(getImageUrl(res.fileUrl));
      setPreviewOk(true);
      if (!alt) setAlt(altFromFileName(file.name));
    } catch (err) {
      toast.error("Tải ảnh thất bại", getApiErrorMessage(err));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const urlValid = /^https?:\/\/\S+$/i.test(urlInput.trim());
  const finalSrc = tab === "upload" ? src : urlValid ? urlInput.trim() : "";

  return (
    <Modal open={open} onClose={onClose} title="Chèn ảnh" description="Tải ảnh từ máy hoặc dán đường dẫn ảnh http(s)." size="md">
      <div className="space-y-4">
        <div className="inline-flex rounded-lg bg-gray-100 p-1 dark:bg-gray-800">
          {([["upload", "Tải ảnh lên"], ["url", "Dùng đường dẫn"]] as const).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setTab(k)}
              className={cn(
                "rounded-md px-3 py-1.5 text-theme-sm font-medium transition",
                tab === k ? "bg-white text-gray-900 shadow-theme-xs dark:bg-gray-900 dark:text-white" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200",
              )}>
              {label}
            </button>
          ))}
        </div>

        {tab === "upload" ? (
          <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 px-4 py-8 text-center text-gray-500 transition hover:border-brand-300 hover:text-brand-600 disabled:cursor-wait dark:border-gray-700 dark:bg-gray-800/50 dark:text-gray-400">
            {uploading ? (
              <>
                <LoaderCircle size={26} className="animate-spin text-brand-500" />
                <span className="text-theme-sm font-medium">Đang tải lên… {progress}%</span>
                <span className="h-1.5 w-48 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                  <span className="block h-full rounded-full bg-brand-500 transition-all" style={{ width: `${progress}%` }} />
                </span>
              </>
            ) : (
              <>
                <Upload size={26} />
                <span className="text-theme-sm font-medium">{src ? "Chọn ảnh khác" : "Chọn ảnh từ máy"}</span>
                <span className="text-theme-xs">JPG, PNG, WEBP, GIF · tối đa {MAX_IMAGE_MB} MB</span>
              </>
            )}
          </button>
        ) : (
          <Field label="Đường dẫn ảnh" error={urlInput.trim() && !urlValid ? "Đường dẫn phải bắt đầu bằng http:// hoặc https://" : undefined}>
            <Input value={urlInput} placeholder="https://…/anh.jpg"
              onChange={(e) => { setUrlInput(e.target.value); setPreviewOk(true); }} />
          </Field>
        )}

        {finalSrc && (
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50">
            {previewOk ? (
              <img src={finalSrc} alt={alt || "Xem trước"} className="mx-auto max-h-60 w-auto object-contain"
                onError={() => setPreviewOk(false)} />
            ) : (
              <p className="px-4 py-6 text-center text-theme-sm text-error-500">Không tải được ảnh từ đường dẫn này.</p>
            )}
          </div>
        )}

        <Field label="Mô tả ảnh (alt)" hint="Giúp SEO và người dùng trình đọc màn hình.">
          <Input value={alt} placeholder="VD: Laptop gaming đặt trên bàn làm việc" onChange={(e) => setAlt(e.target.value)} />
        </Field>

        <div className="flex justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>Hủy</Button>
          <Button type="button" size="sm" startIcon={<ImagePlus size={15} />}
            disabled={!finalSrc || !previewOk || uploading}
            onClick={() => onInsert(finalSrc, alt.trim())}>
            Chèn ảnh
          </Button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void pickFile(f); }} />
      </div>
    </Modal>
  );
}

// ── Toolbar ───────────────────────────────────────────────────────────────────
function Toolbar({ editor, onLink, onImage }: { editor: Editor; onLink: () => void; onImage: () => void }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      paragraph: e.isActive("paragraph") && !e.isActive("bulletList") && !e.isActive("orderedList") && !e.isActive("blockquote"),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      codeBlock: e.isActive("codeBlock"),
      link: e.isActive("link"),
      center: e.isActive({ textAlign: "center" }),
      right: e.isActive({ textAlign: "right" }),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();
  const inCode = s.codeBlock;

  return (
    <div role="toolbar" aria-label="Định dạng nội dung"
      className="sticky top-16 z-20 flex flex-wrap items-center gap-0.5 rounded-t-2xl border-b border-gray-200 bg-white/95 px-2 py-1.5 backdrop-blur dark:border-gray-800 dark:bg-gray-900/95">
      <ToolButton label="Hoàn tác" shortcut="Ctrl+Z" disabled={!s.canUndo} onClick={() => chain().undo().run()}><Undo2 size={16} /></ToolButton>
      <ToolButton label="Làm lại" shortcut="Ctrl+Y" disabled={!s.canRedo} onClick={() => chain().redo().run()}><Redo2 size={16} /></ToolButton>
      <Divider />
      <ToolButton label="Đoạn văn" active={s.paragraph} onClick={() => chain().setParagraph().run()}><Pilcrow size={16} /></ToolButton>
      <ToolButton label="Tiêu đề 2" active={s.h2} onClick={() => chain().toggleHeading({ level: 2 }).run()}><Heading2 size={17} /></ToolButton>
      <ToolButton label="Tiêu đề 3" active={s.h3} onClick={() => chain().toggleHeading({ level: 3 }).run()}><Heading3 size={17} /></ToolButton>
      <Divider />
      <ToolButton label="In đậm" shortcut="Ctrl+B" active={s.bold} disabled={inCode} onClick={() => chain().toggleBold().run()}><Bold size={16} /></ToolButton>
      <ToolButton label="In nghiêng" shortcut="Ctrl+I" active={s.italic} disabled={inCode} onClick={() => chain().toggleItalic().run()}><Italic size={16} /></ToolButton>
      <ToolButton label="Gạch chân" shortcut="Ctrl+U" active={s.underline} disabled={inCode} onClick={() => chain().toggleUnderline().run()}><Underline size={16} /></ToolButton>
      <ToolButton label="Gạch ngang" shortcut="Ctrl+Shift+S" active={s.strike} disabled={inCode} onClick={() => chain().toggleStrike().run()}><Strikethrough size={16} /></ToolButton>
      <Divider />
      <ToolButton label="Danh sách chấm" active={s.bullet} onClick={() => chain().toggleBulletList().run()}><List size={16} /></ToolButton>
      <ToolButton label="Danh sách số" active={s.ordered} onClick={() => chain().toggleOrderedList().run()}><ListOrdered size={16} /></ToolButton>
      <ToolButton label="Trích dẫn" active={s.quote} onClick={() => chain().toggleBlockquote().run()}><Quote size={16} /></ToolButton>
      <ToolButton label="Khối mã" active={s.codeBlock} onClick={() => chain().toggleCodeBlock().run()}><CodeXml size={16} /></ToolButton>
      <ToolButton label="Đường kẻ ngang" onClick={() => chain().setHorizontalRule().run()}><Minus size={16} /></ToolButton>
      <Divider />
      <ToolButton label={s.link ? "Sửa liên kết" : "Chèn liên kết"} shortcut="Ctrl+K" active={s.link} disabled={inCode} onClick={onLink}><Link2 size={16} /></ToolButton>
      <ToolButton label="Chèn ảnh" onClick={onImage}><ImagePlus size={16} /></ToolButton>
      <Divider />
      <ToolButton label="Căn trái" active={!s.center && !s.right} onClick={() => chain().unsetTextAlign().run()}><TextAlignStart size={16} /></ToolButton>
      <ToolButton label="Căn giữa" active={s.center} onClick={() => chain().setTextAlign("center").run()}><TextAlignCenter size={16} /></ToolButton>
      <ToolButton label="Căn phải" active={s.right} onClick={() => chain().setTextAlign("right").run()}><TextAlignEnd size={16} /></ToolButton>
      <Divider />
      <ToolButton label="Xóa định dạng" onClick={() => chain().unsetAllMarks().clearNodes().unsetTextAlign().run()}><RemoveFormatting size={16} /></ToolButton>
    </div>
  );
}

function StatusBar({ editor, uploading }: { editor: Editor; uploading: number }) {
  const { words, chars } = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const text = e.getText({ blockSeparator: " " });
      return { words: countWords(text), chars: text.replace(/\s+/g, " ").trim().length };
    },
  });
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-gray-100 px-4 py-2 text-theme-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
      <span className="flex items-center gap-3">
        <span><b className="font-semibold text-gray-700 dark:text-gray-200">{words.toLocaleString("vi-VN")}</b> từ</span>
        <span><b className="font-semibold text-gray-700 dark:text-gray-200">{chars.toLocaleString("vi-VN")}</b> ký tự</span>
        <span>~{readingMinutesOf(words)} phút đọc</span>
        {uploading > 0 && (
          <span className="inline-flex items-center gap-1 text-brand-600 dark:text-brand-400">
            <LoaderCircle size={13} className="animate-spin" /> Đang tải {uploading} ảnh…
          </span>
        )}
      </span>
      <span className="hidden sm:inline">Ctrl+K chèn liên kết · Dán hoặc kéo-thả ảnh để tải lên</span>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export function RichTextEditor({
  value,
  onChange,
  placeholder = "Bắt đầu viết nội dung bài viết…",
  editable = true,
  minHeight = 360,
  uploadContext = "posts",
  className,
}: RichTextEditorProps) {
  const toast = useToast();
  const [initialContent] = useState(value);
  const lastHtml = useRef(value);
  const onChangeRef = useRef(onChange);
  const [uploading, setUploading] = useState(0);
  const [linkState, setLinkState] = useState<{ url: string; needsText: boolean } | null>(null);
  const [imageOpen, setImageOpen] = useState(false);
  const editorRef = useRef<Editor | null>(null);

  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  const openLink = useCallback(() => {
    const ed = editorRef.current;
    if (!ed || !ed.isEditable) return;
    const href = (ed.getAttributes("link").href as string | undefined) ?? "";
    setLinkState({ url: href, needsText: !href && ed.state.selection.empty });
  }, []);

  /** Tải ảnh (dán / kéo-thả) rồi chèn tại vị trí `pos` (hoặc con trỏ). */
  const uploadAndInsert = useCallback(async (files: File[], pos?: number) => {
    for (const file of files) {
      const invalid = validateImageFile(file);
      if (invalid) { toast.error("Không thể tải ảnh", invalid); continue; }
      setUploading((n) => n + 1);
      try {
        const res = await fileApi.upload(file, undefined, uploadContext);
        const ed = editorRef.current;
        if (!ed || ed.isDestroyed) return;
        const node = { type: "image", attrs: { src: getImageUrl(res.fileUrl), alt: altFromFileName(file.name) } };
        if (pos != null) ed.chain().focus().insertContentAt(Math.min(pos, ed.state.doc.content.size), node).run();
        else ed.chain().focus().insertContent(node).run();
      } catch (err) {
        toast.error("Tải ảnh thất bại", getApiErrorMessage(err));
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }, [toast, uploadContext]);

  const uploadRef = useRef(uploadAndInsert);
  const openLinkRef = useRef(openLink);
  useEffect(() => { uploadRef.current = uploadAndInsert; }, [uploadAndInsert]);
  useEffect(() => { openLinkRef.current = openLink; }, [openLink]);

  const extensions = useMemo(() => [
    StarterKit.configure({
      heading: { levels: [2, 3, 4] },
      link: {
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        defaultProtocol: "https",
        // target/rel đặt theo từng liên kết (chỉ liên kết ngoài mới mở tab mới)
        HTMLAttributes: { target: null, rel: null, class: null },
      },
    }),
    ImageExtension.configure({ inline: false, allowBase64: false }),
    Placeholder.configure({ placeholder }),
    TextAlign.configure({ types: ["heading", "paragraph"], alignments: ["left", "center", "right"] }),
  ], [placeholder]);

  const editorProps = useMemo(() => ({
    attributes: {
      class: "post-content",
      "aria-label": "Nội dung bài viết",
      "aria-multiline": "true",
      role: "textbox",
    },
    handlePaste: (_view: unknown, event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
      if (!files.length) return false;
      event.preventDefault();
      void uploadRef.current(files);
      return true;
    },
    handleDrop: (view: EditorView, event: DragEvent, _slice: unknown, moved: boolean) => {
      if (moved) return false;
      const files = Array.from(event.dataTransfer?.files ?? []).filter((f) => f.type.startsWith("image/"));
      if (!files.length) return false;
      event.preventDefault();
      const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
      void uploadRef.current(files, pos);
      return true;
    },
    handleKeyDown: (_view: unknown, event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openLinkRef.current();
        return true;
      }
      return false;
    },
  }), []);

  const editor = useEditor({
    extensions,
    content: initialContent || "",
    editable,
    editorProps,
    onUpdate: ({ editor: e }) => {
      const html = e.isEmpty ? "" : e.getHTML();
      lastHtml.current = html;
      onChangeRef.current(html);
    },
  });

  useEffect(() => { editorRef.current = editor; }, [editor]);

  // Đồng bộ khi giá trị bên ngoài đổi (VD: tải bài viết xong) — không phát lại onChange.
  useEffect(() => {
    if (!editor || editor.isDestroyed || value === lastHtml.current) return;
    lastHtml.current = value;
    editor.commands.setContent(value || "", { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    if (editor && !editor.isDestroyed && editor.isEditable !== editable) editor.setEditable(editable);
  }, [editor, editable]);

  const applyLink = (link: NormalizedLink, text: string) => {
    const attrs = {
      href: link.href,
      target: link.external ? "_blank" : null,
      rel: link.external ? "noopener noreferrer" : null,
    };
    const ch = editor.chain().focus();
    if (text) {
      // Thêm khoảng trắng không gắn link để gõ tiếp không bị "dính" vào liên kết
      ch.insertContent([{ type: "text", text, marks: [{ type: "link", attrs }] }, { type: "text", text: " " }]).run();
    } else {
      ch.extendMarkRange("link").setLink(attrs).run();
    }
    setLinkState(null);
  };

  const removeLink = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    setLinkState(null);
  };

  const insertImage = (src: string, alt: string) => {
    editor.chain().focus().setImage({ src, alt: alt || undefined }).run();
    setImageOpen(false);
  };

  return (
    <div
      className={cn(
        "post-editor rounded-2xl border border-gray-200 bg-white transition-colors focus-within:border-brand-300 dark:border-gray-800 dark:bg-gray-900 dark:focus-within:border-brand-500/40",
        !editable && "bg-gray-50/60 dark:bg-white/[0.02]",
        className,
      )}
      style={{ ["--rte-min-height" as string]: `${minHeight}px` }}
    >
      {editable && <Toolbar editor={editor} onLink={openLink} onImage={() => setImageOpen(true)} />}
      <EditorContent editor={editor} />
      <StatusBar editor={editor} uploading={uploading} />

      {linkState && (
        <LinkModal
          open
          initialUrl={linkState.url}
          needsText={linkState.needsText}
          onClose={() => { setLinkState(null); editor.commands.focus(); }}
          onApply={applyLink}
          onRemove={removeLink}
        />
      )}
      {imageOpen && (
        <ImageModal open uploadContext={uploadContext} onClose={() => setImageOpen(false)} onInsert={insertImage} />
      )}
    </div>
  );
}

export default RichTextEditor;
