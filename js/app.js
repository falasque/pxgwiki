// Roteador e busca global (Ctrl+K).
import { el, icon, keyOf, sprite, dexNo, typeColor, debounce } from "./util.js?v=22";
import { db, loadAtlas, mapSourceOf, iconOf } from "./store.js?v=22";
import { initMap, applyRoute, invalidateMapSize } from "./map.js?v=22";
import { renderDex, renderItems } from "./catalog.js?v=22";
import { renderProfessions, renderTools } from "./tools.js?v=22";
import { renderDownload } from "./download.js?v=22";

const mapView = document.getElementById("map-view");
const page = document.getElementById("page");
const navLinks = [...document.querySelectorAll("[data-route]")];

function parseHash() {
  let hash = location.hash.replace(/^#\/?/, "");
  // rotas antigas do site anterior
  if (/^(mapa|pokedex|itens|profissoes|ferramentas|download|calculadoras|ganhos|guias|dicas|aventureiro)(\/|\?|$)/.test(hash) === false && hash) hash = "";
  if (hash.startsWith("calculadoras") || hash.startsWith("ganhos") || hash.startsWith("guias") || hash.startsWith("dicas")) hash = "ferramentas";
  if (hash.startsWith("aventureiro")) hash = "profissoes/adventurer/" + (hash.split("/")[1] ?? "");
  const [path, query = ""] = hash.split("?");
  const parts = path.split("/").filter(Boolean);
  return { name: parts[0] || "mapa", parts: parts.slice(1), params: new URLSearchParams(query) };
}

async function route() {
  const { name, parts, params } = parseHash();
  const legacy = new URLSearchParams(location.search);
  if (name === "mapa" && legacy.get("local") && !params.get("p")) params.set("p", legacy.get("local"));
  for (const link of navLinks) link.toggleAttribute("aria-current", link.dataset.route === name);
  document.body.dataset.route = name;
  const isMap = name === "mapa";
  mapView.hidden = !isMap;
  page.hidden = isMap;
  if (isMap) {
    await initMap(mapView);
    invalidateMapSize();
    applyRoute(params);
    document.title = "Mapa · PxG Wiki";
    return;
  }
  const titles = { pokedex: "Pokédex", itens: "Itens", profissoes: "Profissões", ferramentas: "Ferramentas", download: "Mapa full" };
  document.title = (titles[name] ?? "PxG Wiki") + " · PxG Wiki";
  if (name === "pokedex") await renderDex(page, parts[0]);
  else if (name === "itens") await renderItems(page, parts[0]);
  else if (name === "profissoes") await renderProfessions(page, parts[0], parts[1]);
  else if (name === "ferramentas") await renderTools(page);
  else if (name === "download") renderDownload(page);
  else location.hash = "#/mapa";
  page.focus({ preventScroll: true });
}

window.addEventListener("hashchange", () => route().catch(showError));
route().catch(showError);

function showError(err) {
  console.error(err);
  page.hidden = false;
  page.replaceChildren(el("div.panel.error", el("h2", "Algo não carregou"), el("p", "Verifique a conexão e recarregue a página."), el("code", String(err?.message ?? err))));
}

/* ------------------------------------------------------------------ busca global */

const dialog = document.getElementById("palette");
const pInput = dialog.querySelector("input");
const pList = dialog.querySelector("ul");
let pIndex = 0;
let pResults = [];

document.getElementById("open-palette").addEventListener("click", openPalette);
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); }
});

async function openPalette() {
  dialog.showModal();
  pInput.value = "";
  pInput.focus();
  await loadAtlas();
  search();
}

dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
pInput.addEventListener("input", debounce(search, 80));
pInput.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
  if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
  if (e.key === "Enter") { e.preventDefault(); pResults[pIndex]?.go(e.shiftKey); }
});

function move(d) {
  if (!pResults.length) return;
  pIndex = (pIndex + d + pResults.length) % pResults.length;
  [...pList.querySelectorAll("[role=option]")].forEach((n, i) => n.setAttribute("aria-selected", String(i === pIndex)));
  pList.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
}

function search() {
  const q = keyOf(pInput.value);
  pResults = [];
  const coord = pInput.value.trim().match(/^(\d{1,5})\s*[,; ]\s*(\d{1,5})(?:\s*[,; ]\s*(\d{1,2}))?$/);
  if (coord) {
    const [, x, y, z] = coord;
    pResults.push({ kind: "Coordenada", label: `Ir para ${x}, ${y}${z ? ", " + z : ""}`, sub: "Abrir no mapa", ic: icon("target"),
      go: () => nav(`#/mapa?at=${x},${y}${z ? "," + z : ""}`) });
  }
  const pages = [["Mapa", "#/mapa", "map"], ["Pokédex", "#/pokedex", "book"], ["Itens", "#/itens", "bag"], ["Profissões", "#/profissoes", "hammer"], ["Ferramentas", "#/ferramentas", "calc"]];
  if (!q) {
    for (const [label, href, ic] of pages) pResults.push({ kind: "Página", label, ic: icon(ic), go: () => nav(href) });
  } else {
    const num = /^#?\d+$/.test(q) && !coord ? Number(q.replace("#", "")) : null;
    const score = (name) => { const k = keyOf(name); return k === q ? 0 : k.startsWith(q) ? 1 : k.includes(q) ? 2 : 9; };
    const pk = db.pokemon.filter((p) => num != null ? p.no === num : score(p.n) < 9)
      .sort((a, b) => score(a.n) - score(b.n) || Number(!!mapSourceOf(b)) - Number(!!mapSourceOf(a)) || a.n.localeCompare(b.n)).slice(0, 7);
    for (const p of pk) {
      const onMap = !!mapSourceOf(p);
      pResults.push({ sc: score(p.n), kind: "Pokémon", label: p.n, sub: [dexNo(p.no), p.t.join(" · "), onMap ? "no mapa" : null].filter(Boolean).join(" · "),
        ic: sprite(iconOf(p), "", "spr sm"), color: typeColor(p.t[0]), hint: onMap ? "Enter mapa · Shift+Enter ficha" : "Enter ficha",
        go: (alt) => nav(onMap && !alt ? "#/mapa?p=" + p.s : "#/pokedex/" + p.s) });
    }
    const it = db.items.filter((i) => score(i.n) < 9).sort((a, b) => score(a.n) - score(b.n) || a.n.localeCompare(b.n)).slice(0, 7);
    for (const i of it) {
      const n = db.droppers.get(i.s)?.length ?? 0;
      pResults.push({ sc: score(i.n) + 0.1, kind: "Item", label: i.n, sub: n ? n + " Pokémon derrubam" : i.c.slice(0, 2).join(" · "), ic: sprite(i.i, "", "spr sm item"),
        hint: n ? "Enter mapa · Shift+Enter ficha" : "Enter ficha",
        go: (alt) => nav(n && !alt ? "#/mapa?i=" + i.s : "#/itens/" + i.s) });
    }
    pResults.sort((a, b) => (a.sc ?? -1) - (b.sc ?? -1));
    for (const [label, href, ic] of pages) if (keyOf(label).includes(q)) pResults.push({ kind: "Página", label, ic: icon(ic), go: () => nav(href) });
  }
  pIndex = 0;
  pList.replaceChildren(...(pResults.length ? pResults.map((r, i) => el("li", {
    role: "option", "aria-selected": String(i === 0), style: r.color ? { "--c": r.color } : null,
    onclick: () => r.go(false), onmousemove: () => { if (pIndex !== i) { pIndex = i; move(0); } },
  }, el("span.p-ic", r.ic), el("span.p-main", el("strong", r.label), r.sub ? el("small", r.sub) : null), el("span.p-kind", r.kind)))
    : [el("li.empty", "Nada encontrado. Experimente um Pokémon, um item ou x, y, z.")]));
  dialog.querySelector(".p-hint").textContent = pResults[0]?.hint ?? "↑↓ navegar · Enter abrir · Esc fechar";
}

function nav(href) {
  dialog.close();
  location.hash = href;
}

/* menu mobile */
document.getElementById("menu-btn")?.addEventListener("click", () => document.body.classList.toggle("menu-open"));
document.querySelector(".nav")?.addEventListener("click", (e) => { if (e.target.closest("a")) document.body.classList.remove("menu-open"); });
