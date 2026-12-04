// Utilidades compartilhadas da PxG Wiki.

export const fmt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
export const fmtChance = new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: 4 });
export const keyOf = (v) => String(v ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
export const slugify = (v) => keyOf(v).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Cria elemento: el("div.card.big", {onclick}, ...filhos) */
export function el(spec, attrs, ...children) {
  const [tag, ...classes] = spec.split(".");
  const node = document.createElement(tag || "div");
  if (classes.length) node.className = classes.join(" ");
  if (attrs && (typeof attrs !== "object" || attrs instanceof Node || Array.isArray(attrs))) {
    children.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k === "className" || k === "class") node.classList.add(...String(v).split(" ").filter(Boolean));
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") {
      for (const [prop, val] of Object.entries(v)) {
        if (prop.startsWith("--")) node.style.setProperty(prop, val);
        else node.style[prop] = val;
      }
    }
    else if (k === "dataset") Object.assign(node.dataset, v);
    else if (k in node && k !== "list" && typeof v !== "string") node[k] = v;
    else node.setAttribute(k, v === true ? "" : v);
  }
  append(node, children);
  return node;
}

function append(node, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export const TYPES = {
  "Normal": "#a8a77a", "Fogo": "#ee8130", "Água": "#4f8fe8", "Elétrico": "#f2c531", "Planta": "#62bb48",
  "Gelo": "#7fd3cf", "Lutador": "#c4423a", "Venenoso": "#a24fa8", "Terra": "#d9b45f", "Voador": "#9a8cf0",
  "Psíquico": "#f5577f", "Inseto": "#a6b91a", "Pedra": "#b6a136", "Fantasma": "#735797", "Dragão": "#6f3bf5",
  "Sombrio": "#6b5848", "Aço": "#9fa3c3", "Fada": "#e48fc6", "Cristal": "#7ee0f0",
};
export const typeColor = (t) => TYPES[t] ?? "#7d8a8c";

export function typeChip(t) {
  return el("span.type", { style: { "--t": typeColor(t) } }, t);
}

export function sprite(src, alt = "", cls = "spr") {
  if (!src) return el("span." + cls + ".spr-empty", alt.slice(0, 1));
  const img = el("img." + cls, { src, alt, loading: "lazy", decoding: "async" });
  img.addEventListener("error", () => img.replaceWith(el("span." + cls + ".spr-empty", alt.slice(0, 1) || "?")), { once: true });
  return img;
}

export function dexNo(n) {
  return n ? "#" + String(n).padStart(4, "0") : "";
}

export function chanceLabel(d) {
  if (d.ch != null) return fmtChance.format(d.ch) + "%";
  return d.rr ? "Raro" : "—";
}
export function amountLabel(d) {
  if (d.mn == null && d.mx == null) return "—";
  if (d.mn == null || d.mn === d.mx) return String(d.mx ?? d.mn);
  return d.mn + "–" + d.mx;
}
/** valor para ordenar drops (chance numérica > raro > desconhecido) */
export const chanceRank = (d) => d.ch != null ? d.ch : d.rr ? 0.5 : -1;

export function floorLabel(f) {
  if (f === "s") return "Superfície";
  if (f === 7) return "Térreo";
  return f < 7 ? "+" + (7 - f) : "−" + (f - 7);
}

let toastTimer;
export function toast(text) {
  let node = document.querySelector(".toast");
  if (!node) document.body.append(node = el("div.toast", { role: "status" }));
  node.textContent = text;
  node.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove("show"), 2200);
}

export async function copy(text, label = "Copiado") {
  try {
    await navigator.clipboard.writeText(text);
    toast(label + " · " + text);
  } catch {
    toast(text);
  }
}

export function icon(name) {
  const paths = {
    search: "M11 4a7 7 0 1 0 4.2 12.6l4.1 4.1 1.4-1.4-4.1-4.1A7 7 0 0 0 11 4zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10z",
    back: "M15.4 5.4 14 4l-8 8 8 8 1.4-1.4L8.8 12z",
    close: "M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4 17.6 5 12 10.6z",
    pin: "M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z",
    copy: "M8 3h10a2 2 0 0 1 2 2v12h-2V5H8zM5 7h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm0 2v11h10V9z",
    link: "M10.6 13.4a1 1 0 0 1 0-1.4l3.5-3.5a1 1 0 1 1 1.4 1.4L12 13.4a1 1 0 0 1-1.4 0zM7 17a3 3 0 0 1 0-4.2l2-2 1.4 1.4-2 2a1 1 0 0 0 1.4 1.4l2-2 1.4 1.4-2 2A3 3 0 0 1 7 17zm6.6-6.4-1.4-1.4 2-2a3 3 0 0 1 4.2 4.2l-2 2-1.4-1.4 2-2a1 1 0 0 0-1.4-1.4z",
    layers: "M12 3 2 8l10 5 10-5zm-8 9.2L2 13.2l10 5 10-5-2-1-8 4z",
    map: "M9 3 3 5.5v15.5l6-2.5 6 2.5 6-2.5V3l-6 2.5zm0 2.2 6 2.5v11.1l-6-2.5z",
    book: "M5 3h11a3 3 0 0 1 3 3v15H7a2 2 0 0 1-2-2zm2 2v12h10V6a1 1 0 0 0-1-1z",
    bag: "M8 7V6a4 4 0 0 1 8 0v1h3l1 14H4L5 7zm2 0h4V6a2 2 0 0 0-4 0z",
    hammer: "M14 3 9 8l2 2-8 8 3 3 8-8 2 2 5-5z",
    calc: "M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm1 3v4h10V5zm0 7v2h2v-2zm4 0v2h2v-2zm4 0v6h2v-6zm-8 4v2h2v-2zm4 0v2h2v-2z",
    target: "M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 3a7 7 0 1 1-7 7 7 7 0 0 1 7-7zm0 3a4 4 0 1 0 4 4 4 4 0 0 0-4-4z",
    chevron: "M8.6 5.4 10 4l8 8-8 8-1.4-1.4L15.2 12z",
    up: "M12 6 5 13l1.4 1.4L12 8.8l5.6 5.6L19 13z",
    down: "M12 18l7-7-1.4-1.4L12 15.2 6.4 9.6 5 11z",
    plus: "M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z",
    minus: "M5 11h14v2H5z",
    filter: "M3 5h18l-7 8v6l-4 2v-8z",
    star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
    panel: "M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v12h5V6z",
    orb: "M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9zm-3 5a2 2 0 1 1-2 2 2 2 0 0 1 2-2z",
    external: "M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14zM5 5h6v2H5v12h12v-6h2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
    gear: "M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.7a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.7a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z",
    download: "M11 3h2v9.2l3.6-3.6 1.4 1.4-6 6-6-6 1.4-1.4 3.6 3.6zM4 18h16v2H4z",
  };
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("ico");
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", paths[name] ?? "");
  svg.append(p);
  return svg;
}

export function debounce(fn, ms = 120) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

/** Lista paginada com "Mostrar mais". */
export function pagedList(container, rows, render, step = 60) {
  let shown = 0;
  const more = el("button.btn.ghost.more", { type: "button" }, "Mostrar mais");
  function next() {
    const slice = rows.slice(shown, shown + step);
    shown += slice.length;
    more.remove();
    for (const row of slice) container.append(render(row));
    if (shown < rows.length) {
      more.textContent = "Mostrar mais · " + fmt.format(rows.length - shown) + " restantes";
      container.after(more);
    }
  }
  more.addEventListener("click", next);
  container.replaceChildren();
  next();
  return () => more.remove();
}

export const PROFESSIONS = {
  E: ["Engenheiro", "engineer"], P: ["Professor", "professor"], S: ["Estilista", "estilista"], A: ["Aventureiro", "adventurer"],
};

/** Selos pequenos E/P/S/A para itens usados em receitas de profissão. */
export function profBadges(item) {
  if (!item?.pr) return null;
  return el("span.profs", [...item.pr].map((k) => el("abbr.prof", {
    dataset: { p: k }, title: "Usado em receitas de " + PROFESSIONS[k][0],
  }, k)));
}

export function sourceLabel(d) {
  if (d.src === "jogo") return "Pokédex do jogo";
  if (d.src === "pxgtools") return "PXG Tools";
  return "Página do item na wiki oficial";
}

/** replaceChildren ignorando null/false (o método nativo escreveria "null"). */
export function fill(node, ...kids) {
  node.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));
  return node;
}

/* ------------------------------------------------ mapa completo (minimap.otmm) */
export const MINIMAP = { href: "/downloads/minimap.otmm", size: "23 MB", credit: "https://pxgmap.com.br/download" };

/** Conteúdo do download do mapa completo: botão, passo a passo e crédito. */
export function minimapGuide() {
  const steps = [
    ["Salve o arquivo", "Guarde o minimap.otmm numa pasta só para ele."],
    ["Abra o backup", "Com o jogo fechado, abra o launcher, clique na engrenagem (Configurações) e depois em Backup."],
    ["Carregue o mapa", "Em Carregar, cole o caminho da pasta (não do arquivo), marque Mapa e confirme."],
    ["Entre no jogo", "O minimapa já aparece inteiro, sem precisar explorar cada canto."],
  ];
  return el("div.mm-guide",
    el("a.btn.mm-btn", { href: MINIMAP.href, download: "minimap.otmm" }, icon("download"),
      el("span", "Baixar minimap.otmm", el("small", MINIMAP.size + " · Kanto, Johto e todos os andares"))),
    el("ol.mm-steps", steps.map(([t, d], i) => el("li", el("b", String(i + 1)), el("div", el("strong", t), el("p", d))))),
    el("p.note", "Dica: o carregamento substitui o seu minimapa atual. Use antes a opção Salvar da mesma tela de Backup para guardar suas marcações."),
    el("a.btn.sm.ghost", { href: "#/download" }, icon("book"), "Tutorial completo com imagens"),
    el("p.source-note", "Arquivo publicado pelo ", el("a", { href: MINIMAP.credit, target: "_blank", rel: "noopener" }, "PxG Map"), "."));
}
