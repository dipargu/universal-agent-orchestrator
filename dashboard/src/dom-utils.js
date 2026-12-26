/**
 * Shared safe DOM and SVG creation utilities (textContent-only, no innerHTML).
 */

export const SVG_NS = "http://www.w3.org/2000/svg";

export function createEl(doc, tag, cls, text) {
  const node = doc.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

export function createSvgEl(doc, tag, attrs = {}, text) {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  if (text !== undefined) {
    el.textContent = String(text);
  }
  return el;
}

export function bindActivate(el, handler) {
  el.addEventListener("click", (ev) => {
    ev.stopPropagation();
    handler(ev);
  });
  el.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      ev.stopPropagation();
      handler(ev);
    }
  });
}
