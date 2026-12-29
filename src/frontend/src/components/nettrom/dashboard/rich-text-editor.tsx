"use client";

import { useEffect } from "react";
import { Extension, Mark, mergeAttributes } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Eraser,
  Italic,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    customUnderline: {
      toggleUnderline: () => ReturnType;
    };
    customTextStyle: {
      setFontSize: (fontSize: string) => ReturnType;
      unsetFontSize: () => ReturnType;
      setTextColor: (color: string) => ReturnType;
      unsetTextColor: () => ReturnType;
    };
    customTextAlign: {
      setTextAlign: (alignment: "left" | "center" | "right" | "justify") => ReturnType;
      unsetTextAlign: () => ReturnType;
    };
  }
}

const CustomUnderline = Mark.create({
  name: "customUnderline",
  parseHTML() {
    return [{ tag: "u" }, { style: "text-decoration=underline" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["u", mergeAttributes(HTMLAttributes), 0];
  },
  addCommands() {
    return {
      toggleUnderline:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name),
    };
  },
  addKeyboardShortcuts() {
    return {
      "Mod-u": () => this.editor.commands.toggleUnderline(),
      "Mod-U": () => this.editor.commands.toggleUnderline(),
    };
  },
});

const CustomTextStyle = Mark.create({
  name: "customTextStyle",
  addAttributes() {
    return {
      fontSize: {
        default: null,
        parseHTML: (element) => element.style.fontSize || null,
        renderHTML: (attributes) =>
          attributes.fontSize ? { style: `font-size: ${attributes.fontSize}` } : {},
      },
      color: {
        default: null,
        parseHTML: (element) => element.style.color || null,
        renderHTML: (attributes) =>
          attributes.color ? { style: `color: ${attributes.color}` } : {},
      },
    };
  },
  parseHTML() {
    return [
      {
        tag: "span",
        getAttrs: (element) => {
          if (typeof element === "string") return false;
          const hasStyle = Boolean(element.style.fontSize || element.style.color);
          return hasStyle ? {} : false;
        },
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    const parts: string[] = [];
    if (HTMLAttributes.style) {
      parts.push(String(HTMLAttributes.style));
    }
    return ["span", mergeAttributes(HTMLAttributes), 0];
  },
  addCommands() {
    return {
      setFontSize:
        (fontSize: string) =>
        ({ chain }) =>
          chain().setMark(this.name, { fontSize }).run(),
      unsetFontSize:
        () =>
        ({ chain }) =>
          chain().setMark(this.name, { fontSize: null }).run(),
      setTextColor:
        (color: string) =>
        ({ chain }) =>
          chain().setMark(this.name, { color }).run(),
      unsetTextColor:
        () =>
        ({ chain }) =>
          chain().setMark(this.name, { color: null }).run(),
    };
  },
});

const CustomTextAlign = Extension.create({
  name: "customTextAlign",
  addGlobalAttributes() {
    return [
      {
        types: ["heading", "paragraph"],
        attributes: {
          textAlign: {
            default: "left",
            parseHTML: (element) => element.style.textAlign || "left",
            renderHTML: (attributes) => {
              if (!attributes.textAlign || attributes.textAlign === "left") return {};
              return { style: `text-align: ${attributes.textAlign}` };
            },
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setTextAlign:
        (alignment) =>
        ({ commands }) =>
          ["heading", "paragraph"].every((type) =>
            commands.updateAttributes(type, { textAlign: alignment }),
          ),
      unsetTextAlign:
        () =>
        ({ commands }) =>
          ["heading", "paragraph"].every((type) =>
            commands.resetAttributes(type, "textAlign"),
          ),
    };
  },
});

const FONT_SIZE_OPTIONS = [
  { label: "14px (Nhỏ)", value: "14px" },
  { label: "16px (Thường)", value: "16px" },
  { label: "18px (Đọc chuẩn)", value: "18px" },
  { label: "20px (Hơi lớn)", value: "20px" },
  { label: "24px (Lớn)", value: "24px" },
  { label: "28px (Rất lớn)", value: "28px" },
  { label: "32px (Tiêu đề lớn)", value: "32px" },
];

const TEXT_COLOR_OPTIONS = [
  { label: "Mặc định", value: "" },
  { label: "Vàng cam", value: "#f59e0b" },
  { label: "Xanh dương", value: "#38bdf8" },
  { label: "Xanh ngọc", value: "#34d399" },
  { label: "Đỏ hồng", value: "#fb7185" },
  { label: "Xám nhạt", value: "#a3a3a3" },
];

export function stripHtmlToPlainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h1|h2|h3|li|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .trim();
}

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

export function RichTextEditor({
  value,
  onChange,
  disabled = false,
  placeholder = "Nhập hoặc dán nội dung chương truyện chữ tại đây...",
}: RichTextEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      CustomUnderline,
      CustomTextStyle,
      CustomTextAlign,
    ],
    content: value,
    editable: !disabled,
    immediatelyRender: false,
    onUpdate: ({ editor: current }) => {
      onChange(current.getHTML());
    },
    editorProps: {
      attributes: {
        class:
          "min-h-[300px] max-h-[480px] overflow-y-auto px-4 py-3 text-[16px] leading-[1.85] text-neutral-100 focus:outline-none [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mb-2.5 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-semibold [&_p]:mb-2.5 [&_ul]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mb-2.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-web-title [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-neutral-300 [&_hr]:my-4 [&_hr]:border-neutral-700",
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [editor, disabled]);

  useEffect(() => {
    if (!editor) return;
    if (value !== editor.getHTML()) {
      editor.commands.setContent(value || "", false);
    }
  }, [editor, value]);

  const plainText = stripHtmlToPlainText(value);
  const wordCount = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;
  const charCount = plainText.length;

  const activeFontSize =
    (editor?.getAttributes("customTextStyle")?.fontSize as string | undefined) || "18px";
  const activeColor =
    (editor?.getAttributes("customTextStyle")?.color as string | undefined) || "";
  const activeBlock = editor?.isActive("heading", { level: 1 })
    ? "h1"
    : editor?.isActive("heading", { level: 2 })
      ? "h2"
      : editor?.isActive("heading", { level: 3 })
        ? "h3"
        : "p";

  const toolBtnClass = (active: boolean) =>
    `inline-flex h-8 w-8 items-center justify-center rounded-md border text-xs transition ${
      active
        ? "border-web-title bg-web-title/20 text-web-title"
        : "border-transparent text-neutral-300 hover:border-neutral-700 hover:bg-neutral-800 hover:text-white"
    } disabled:cursor-not-allowed disabled:opacity-40`;

  return (
    <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950/80">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-neutral-800 bg-neutral-900/90 px-2.5 py-2">
        {/* Heading / Paragraph selector */}
        <select
          aria-label="Kiểu đoạn văn"
          disabled={disabled || !editor}
          value={activeBlock}
          onChange={(e) => {
            if (!editor) return;
            const v = e.target.value;
            if (v === "p") editor.chain().focus().setParagraph().run();
            else if (v === "h1") editor.chain().focus().setHeading({ level: 1 }).run();
            else if (v === "h2") editor.chain().focus().setHeading({ level: 2 }).run();
            else if (v === "h3") editor.chain().focus().setHeading({ level: 3 }).run();
          }}
          className="h-8 rounded-md border border-neutral-700 bg-neutral-950 px-2 text-xs font-medium text-neutral-200 focus:border-web-title focus:outline-none"
        >
          <option value="p">Đoạn thường</option>
          <option value="h1">Tiêu đề 1 (H1)</option>
          <option value="h2">Tiêu đề 2 (H2)</option>
          <option value="h3">Tiêu đề 3 (H3)</option>
        </select>

        {/* Font size selector */}
        <select
          aria-label="Kích thước chữ"
          disabled={disabled || !editor}
          value={activeFontSize}
          onChange={(e) => {
            if (!editor) return;
            const size = e.target.value;
            editor.chain().focus().setFontSize(size).run();
          }}
          className="h-8 rounded-md border border-neutral-700 bg-neutral-950 px-2 text-xs font-medium text-neutral-200 focus:border-web-title focus:outline-none"
        >
          {FONT_SIZE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <span className="mx-0.5 h-5 w-px bg-neutral-800" aria-hidden="true" />

        {/* Text styles: Bold, Italic, Underline, Strike */}
        <button
          type="button"
          title="Chữ đậm (Ctrl+B)"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleBold().run()}
          className={toolBtnClass(Boolean(editor?.isActive("bold")))}
        >
          <Bold className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Chữ nghiêng (Ctrl+I)"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
          className={toolBtnClass(Boolean(editor?.isActive("italic")))}
        >
          <Italic className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Gạch chân (Ctrl+U)"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
          className={toolBtnClass(Boolean(editor?.isActive("customUnderline")))}
        >
          <UnderlineIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Gạch ngang"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleStrike().run()}
          className={toolBtnClass(Boolean(editor?.isActive("strike")))}
        >
          <Strikethrough className="h-4 w-4" />
        </button>

        {/* Text color */}
        <select
          aria-label="Màu chữ"
          disabled={disabled || !editor}
          value={activeColor}
          onChange={(e) => {
            if (!editor) return;
            const c = e.target.value;
            if (!c) editor.chain().focus().unsetTextColor().run();
            else editor.chain().focus().setTextColor(c).run();
          }}
          className="h-8 rounded-md border border-neutral-700 bg-neutral-950 px-2 text-xs font-medium text-neutral-200 focus:border-web-title focus:outline-none"
        >
          {TEXT_COLOR_OPTIONS.map((opt) => (
            <option key={opt.label} value={opt.value}>
              Màu: {opt.label}
            </option>
          ))}
        </select>

        <span className="mx-0.5 h-5 w-px bg-neutral-800" aria-hidden="true" />

        {/* Alignment */}
        <button
          type="button"
          title="Căn trái"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().setTextAlign("left").run()}
          className={toolBtnClass(
            Boolean(editor?.isActive({ textAlign: "left" })),
          )}
        >
          <AlignLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Căn giữa"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().setTextAlign("center").run()}
          className={toolBtnClass(
            Boolean(editor?.isActive({ textAlign: "center" })),
          )}
        >
          <AlignCenter className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Căn phải"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().setTextAlign("right").run()}
          className={toolBtnClass(
            Boolean(editor?.isActive({ textAlign: "right" })),
          )}
        >
          <AlignRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Căn đều hai bên"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().setTextAlign("justify").run()}
          className={toolBtnClass(
            Boolean(editor?.isActive({ textAlign: "justify" })),
          )}
        >
          <AlignJustify className="h-4 w-4" />
        </button>

        <span className="mx-0.5 h-5 w-px bg-neutral-800" aria-hidden="true" />

        {/* Lists, Quote, HR */}
        <button
          type="button"
          title="Danh sách dấu chấm"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
          className={toolBtnClass(Boolean(editor?.isActive("bulletList")))}
        >
          <List className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Danh sách đánh số"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          className={toolBtnClass(Boolean(editor?.isActive("orderedList")))}
        >
          <ListOrdered className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Trích dẫn"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          className={toolBtnClass(Boolean(editor?.isActive("blockquote")))}
        >
          <Quote className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Đường kẻ ngang"
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().setHorizontalRule().run()}
          className={toolBtnClass(false)}
        >
          <Minus className="h-4 w-4" />
        </button>

        <span className="mx-0.5 h-5 w-px bg-neutral-800" aria-hidden="true" />

        {/* Undo, Redo, Clear Formatting */}
        <button
          type="button"
          title="Hoàn tác (Ctrl+Z)"
          disabled={disabled || !editor?.can().undo()}
          onClick={() => editor?.chain().focus().undo().run()}
          className={toolBtnClass(false)}
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Làm lại (Ctrl+Y)"
          disabled={disabled || !editor?.can().redo()}
          onClick={() => editor?.chain().focus().redo().run()}
          className={toolBtnClass(false)}
        >
          <Redo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Xóa toàn bộ định dạng vùng chọn"
          disabled={disabled || !editor}
          onClick={() =>
            editor?.chain().focus().unsetAllMarks().clearNodes().unsetTextAlign().run()
          }
          className={toolBtnClass(false)}
        >
          <Eraser className="h-4 w-4" />
        </button>
      </div>

      {/* Editable canvas */}
      <div className="relative">
        {!plainText ? (
          <div className="pointer-events-none absolute left-4 top-3 text-sm text-neutral-500">
            {placeholder}
          </div>
        ) : null}
        <EditorContent editor={editor} />
      </div>

      {/* Footer status */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-800 bg-neutral-900/70 px-3 py-1.5 text-[11px] text-neutral-400">
        <span>
          {wordCount.toLocaleString("vi-VN")} từ · {charCount.toLocaleString("vi-VN")} ký tự
        </span>
        <span className="text-web-title">
          Tự động mã hóa khối T24C (4 vòng) khi lưu
        </span>
      </div>
    </div>
  );
}
