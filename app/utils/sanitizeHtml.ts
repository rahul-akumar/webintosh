/**
 * Cleans HTML from the clipboard or a drop before TextEdit inserts it.
 *
 * Pasted HTML comes from whatever page the user copied from, so it can carry
 * event handlers (`<img onerror>`), `javascript:` links, styles that restyle
 * the whole OS, frames and forms. The input is parsed into an inert document
 * (nothing in it loads or runs), then rebuilt from scratch: only the tags,
 * attributes and text styles a rich-text document needs are copied across.
 * Everything else is dropped, and unknown tags are unwrapped to their text.
 */

/** Tags kept as they are (with their allowed attributes). */
const KEPT_TAGS = new Set([
  'a', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'ins', 'sub', 'sup',
  'mark', 'small', 'code', 'span', 'font', 'br', 'hr', 'img',
  'p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre',
  'ul', 'ol', 'li',
  'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th',
])

/** Tags dropped together with everything inside them. */
const DROPPED_TAGS = new Set([
  'script', 'style', 'template', 'noscript', 'head', 'title', 'meta', 'link', 'base',
  'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'portal',
  'svg', 'math', 'canvas', 'video', 'audio', 'source', 'track', 'picture',
  'form', 'input', 'button', 'select', 'option', 'optgroup', 'textarea', 'dialog',
])

/** Attributes allowed on every kept tag. */
const GLOBAL_ATTRS = ['style', 'dir', 'align']

/** Extra attributes allowed per tag. URL attributes are checked separately. */
const TAG_ATTRS: Record<string, string[]> = {
  a: ['href', 'title'],
  img: ['src', 'alt', 'width', 'height'],
  font: ['face', 'size', 'color'],
  ol: ['start', 'type'],
  td: ['colspan', 'rowspan'],
  th: ['colspan', 'rowspan'],
}

const SAFE_HREF = /^(https?:|mailto:)/i
const SAFE_IMG_SRC = /^(https?:|data:image\/)/i

/** Text styles kept from a style attribute. Layout and positioning are not. */
const KEPT_STYLES = [
  'color',
  'background-color',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'text-align',
  'text-decoration',
  'text-decoration-line',
]

function copyStyles(from: HTMLElement, to: HTMLElement) {
  for (const prop of KEPT_STYLES) {
    const value = from.style.getPropertyValue(prop)
    if (value && !/url\s*\(|expression\s*\(/i.test(value)) {
      to.style.setProperty(prop, value)
    }
  }
}

function copyAttributes(from: Element, to: HTMLElement, tag: string) {
  const allowed = new Set([...GLOBAL_ATTRS, ...(TAG_ATTRS[tag] ?? [])])
  for (const { name, value } of Array.from(from.attributes)) {
    if (!allowed.has(name)) continue
    if (name === 'style') {
      copyStyles(from as HTMLElement, to)
    } else if (name === 'href') {
      if (SAFE_HREF.test(value.trim())) to.setAttribute(name, value.trim())
    } else if (name === 'src') {
      if (SAFE_IMG_SRC.test(value.trim())) to.setAttribute(name, value.trim())
    } else {
      to.setAttribute(name, value)
    }
  }
  if (to.getAttribute('style') === '') to.removeAttribute('style')
}

function copyChildren(from: Node, to: Node, doc: Document) {
  for (const child of Array.from(from.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      to.appendChild(doc.createTextNode(child.textContent ?? ''))
      continue
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue // comments and the like

    const el = child as Element
    const tag = el.localName
    if (DROPPED_TAGS.has(tag)) continue
    if (!KEPT_TAGS.has(tag)) {
      copyChildren(el, to, doc) // unwrap: keep the text, lose the tag
      continue
    }
    const copy = doc.createElement(tag)
    copyAttributes(el, copy, tag)
    if (tag === 'img' && !copy.hasAttribute('src')) continue
    copyChildren(el, copy, doc)
    to.appendChild(copy)
  }
}

export function sanitizeHtml(html: string): string {
  // DOMParser documents are inert: scripts don't run and images don't load.
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  const out = parsed.createElement('div')
  copyChildren(parsed.body, out, parsed)
  return out.innerHTML
}
