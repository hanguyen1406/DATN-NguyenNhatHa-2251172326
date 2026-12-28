const ALLOWED_TAGS = new Set([
  "P",
  "BR",
  "HR",
  "H1",
  "H2",
  "H3",
  "STRONG",
  "B",
  "EM",
  "I",
  "U",
  "S",
  "DEL",
  "UL",
  "OL",
  "LI",
  "BLOCKQUOTE",
  "SPAN",
  "DIV",
]);

const SAFE_FONT_SIZE = /^\d{1,2}(\.\d+)?(px|rem|em|%)$/i;
const SAFE_TEXT_ALIGN = /^(left|center|right|justify)$/i;
const SAFE_COLOR = /^(#[0-9a-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))$/i;

export function isRichTextHtml(content: string): boolean {
  if (!content) return false;
  return /<(p|h[1-3]|strong|b|em|i|u|s|del|span|ul|ol|li|blockquote|br|hr|div)\b[^>]*>/i.test(
    content,
  );
}

function sanitizeInlineStyle(rawStyle: string): string {
  const safeParts: string[] = [];
  for (const decl of rawStyle.split(";")) {
    const colonIdx = decl.indexOf(":");
    if (colonIdx <= 0) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!val || /url\(|expression\(|javascript:/i.test(val)) continue;

    if (prop === "font-size" && SAFE_FONT_SIZE.test(val)) {
      safeParts.push(`font-size: ${val}`);
    } else if (prop === "text-align" && SAFE_TEXT_ALIGN.test(val)) {
      safeParts.push(`text-align: ${val}`);
    } else if (prop === "color" && SAFE_COLOR.test(val)) {
      safeParts.push(`color: ${val}`);
    }
  }
  return safeParts.join("; ");
}

function sanitizeNode(node: Node, outDoc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return outDoc.createTextNode(node.textContent || "");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toUpperCase();

  // Strip dangerous containers completely along with their inner text
  if (
    tag === "SCRIPT" ||
    tag === "STYLE" ||
    tag === "IFRAME" ||
    tag === "OBJECT" ||
    tag === "EMBED"
  ) {
    return null;
  }

  if (!ALLOWED_TAGS.has(tag)) {
    const fragment = outDoc.createDocumentFragment();
    el.childNodes.forEach((child) => {
      const clean = sanitizeNode(child, outDoc);
      if (clean) fragment.appendChild(clean);
    });
    return fragment;
  }

  const cleanEl = outDoc.createElement(tag.toLowerCase());
  const rawStyle = el.getAttribute("style");
  if (rawStyle) {
    const safeStyle = sanitizeInlineStyle(rawStyle);
    if (safeStyle) cleanEl.setAttribute("style", safeStyle);
  }

  el.childNodes.forEach((child) => {
    const cleanChild = sanitizeNode(child, outDoc);
    if (cleanChild) cleanEl.appendChild(cleanChild);
  });

  return cleanEl;
}

export function sanitizeRichTextHtml(rawHtml: string): string {
  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return rawHtml.replace(/<[^>]+>/g, "");
  }
  const parser = new DOMParser();
  const parsed = parser.parseFromString(rawHtml, "text/html");
  const outDoc = document.implementation.createHTMLDocument("");
  const container = outDoc.createElement("div");

  parsed.body.childNodes.forEach((child) => {
    const clean = sanitizeNode(child, outDoc);
    if (clean) container.appendChild(clean);
  });

  return container.innerHTML;
}
