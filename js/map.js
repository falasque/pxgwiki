// Mapa-mundo do PokeXGames com respawns, drops e itens.
import {
  el, icon, fmt, keyOf, typeChip, typeColor, sprite, dexNo, chanceLabel, amountLabel, chanceRank,
  floorLabel, copy, toast, debounce, pagedList, profBadges, sourceLabel, fill,
} from "./util.js?v=22";
import { db, loadAtlas, mapSourceOf, respawnsFor, iconOf } from "./store.js?v=22";

const EMPTY = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
const PALETTE = ["#23D8FF", "#ff6a4d", "#41d3b4", "#9d8cff", "#ff8fd1", "#7fd35b", "#4fb3ff", "#ffa24d", "#e2e2e2"];
// Mapas jogáveis: limites (x0, y0, x1, y1), o z do térreo e o andar que abre selecionado.
const REGIONS = {
  // home: onde o mapa abre (cidade em destaque, já com zoom)
  Johto: { label: "Johto", box: [1500, 29700, 4200, 31600], ground: 6, start: 6, home: [2882, 30598, 9] },   // "+1" é o chão de Johto · Golden Rod
  Kanto: { label: "Kanto", box: [2700, 3000, 4850, 6500], ground: 7, start: "s", home: [3800, 4000, 8.5] },
};
const regionBounds = (id) => {
  const [x0, y0, x1, y1] = REGIONS[id].box;
  return L.latLngBounds([y0, x0], [y1, x1]);
};
const FLOORS = ["s", 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

const ll = (x, y) => L.latLng(y + 0.5, x + 0.5);
const CRS = L.extend({}, L.CRS.Simple, { transformation: new L.Transformation(1 / 256, 0, 1 / 256, 0) });

const state = {
  mode: "respawns",       // respawns | itens
  view: "list",           // list | pokemon | item
  slug: null,
  query: "",
  region: localStorage.getItem("pxgwiki-regiao") === "Kanto" ? "Kanto" : "Johto",
  type: "",
  floor: "s",              // definido pelo mapa em setRegion()
  focus: null,            // respawn em destaque
  layers: { respawns: true, orbs: false, refs: false },
};
state.floor = REGIONS[state.region].start;

let map, tiles, markerLayer, detailLayer, extraLayer, pinLayer, manifest;
let ui = {};
let dropperColors = new Map();
let initialised = false;
let listCleanup = () => {};

export async function initMap(root) {
  if (initialised) return;
  initialised = true;
  buildShell(root);
  fill(ui.body, el("div.loading", el("span.spinner"), "Carregando o atlas…"));
  const [m] = await Promise.all([
    fetch("/tiles/manifest.json").then((r) => r.json()),
    loadAtlas(),
  ]);
  manifest = {};
  for (const [floor, zooms] of Object.entries(m.floors)) {
    manifest[floor] = {};
    for (const [z, keys] of Object.entries(zooms)) manifest[floor][z] = new Set(keys);
  }
  buildMap();
  buildFloors();
  renderPanel();
  paint();
}

/* ------------------------------------------------------------------ estrutura */

function buildShell(root) {
  ui.map = el("div.world", { id: "world", "aria-label": "Mapa-mundo do PokeXGames", tabindex: "0" });
  ui.search = el("input.ex-search", {
    type: "search", placeholder: "Buscar Pokémon, item ou x, y, z", autocomplete: "off", spellcheck: false,
    "aria-label": "Buscar no mapa",
  });
  ui.search.addEventListener("input", debounce(() => {
    state.query = ui.search.value;
    const coord = parseCoord(state.query);
    if (coord) return;
    if (state.view !== "list") go({ mode: state.mode });
    else { renderPanel(); paint(); }
  }, 140));
  ui.search.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const coord = parseCoord(ui.search.value);
    if (coord) { gotoCoord(coord); return; }
    const first = ui.body.querySelector("[data-go]");
    first?.click();
  });
  ui.tabs = el("div.seg", { role: "tablist", "aria-label": "Modo do explorador" },
    segBtn("respawns", "Respawns"), segBtn("itens", "Itens & drops"));
  ui.body = el("div.ex-body");
  ui.crumb = el("div.ex-crumb");
  ui.regionSwitch = el("div.region-switch", { role: "radiogroup", "aria-label": "Mapa" },
    Object.entries(REGIONS).map(([id, r]) => el("button", {
      type: "button", role: "radio", dataset: { region: id }, onclick: () => setRegion(id, { frame: true }),
    }, r.label)));
  ui.panel = el("aside.explorer", { "aria-label": "Explorador do mapa" },
    el("div.ex-head",
      ui.regionSwitch,
      el("label.ex-searchbox", icon("search"), ui.search, el("kbd", "/")),
      ui.tabs),
    ui.crumb,
    ui.body);
  ui.toggle = el("button.panel-toggle", {
    type: "button", "aria-label": "Mostrar ou esconder o explorador", title: "Explorador (E)",
    onclick: () => root.classList.toggle("panel-hidden"),
  }, icon("panel"));
  ui.floors = el("nav.floors", { "aria-label": "Andar do mapa" });
  ui.coords = el("div.coordbar",
    el("span.cb-xyz", { id: "cursor-xyz" }, "x —  y —  z —"),
    el("form.cb-go", {
      onsubmit: (e) => {
        e.preventDefault();
        const c = parseCoord(e.target.elements.c.value);
        if (c) gotoCoord(c); else toast("Use o formato x, y, z");
      },
    }, el("input", { name: "c", placeholder: "Ir para x, y, z", "aria-label": "Ir para coordenada", autocomplete: "off" }),
      el("button", { type: "submit", "aria-label": "Ir" }, icon("target"))));
  ui.layers = el("div.layers",
    layerToggle("respawns", "Respawns", "pin"),
    layerToggle("orbs", "Rainbow Orbs", "orb"),
    layerToggle("refs", "Pontos de guias", "book"),
    el("a.layer-dl", { href: "#/download", title: "Baixar o mapa completo para o cliente" },
      icon("download"), el("span", "Mapa full")));
  root.append(ui.map, ui.panel, ui.toggle, ui.floors, ui.coords, ui.layers);
  document.addEventListener("keydown", (e) => {
    if (root.hidden || e.target.closest("input, textarea, select")) return;
    if (e.key === "/") { e.preventDefault(); ui.search.focus(); }
    if (e.key === "e" || e.key === "E") root.classList.toggle("panel-hidden");
    if (e.key === "PageUp") stepFloor(-1);
    if (e.key === "PageDown") stepFloor(1);
  });
}

function segBtn(mode, label) {
  return el("button", {
    type: "button", role: "tab", dataset: { mode },
    onclick: () => go({ mode }),
  }, label);
}

function layerToggle(key, label, ic) {
  const input = el("input", { type: "checkbox", checked: state.layers[key] });
  input.addEventListener("change", () => { state.layers[key] = input.checked; paint(); });
  const ico = ic === "orb" ? el("img.orb-ico", { src: "/media/icons/rainbow-orb-32.png", alt: "" }) : icon(ic);
  return el("label.layer", { title: label }, input, el("span", ico, label));
}

function buildMap() {
  map = L.map(ui.map, {
    crs: CRS, minZoom: 2, maxZoom: 11, zoomSnap: 0.5, zoomDelta: 0.5, wheelPxPerZoomLevel: 90,
    attributionControl: true, zoomControl: false, preferCanvas: false,
    maxBoundsViscosity: 0.9,
  });
  L.control.zoom({ position: "bottomright", zoomInTitle: "Aproximar", zoomOutTitle: "Afastar" }).addTo(map);
  map.attributionControl.setPrefix(false).addAttribution("Minimapa do PokeXGames · respawns PxG Map e Pokédex do jogo");
  const Tiles = L.TileLayer.extend({
    getTileUrl(c) {
      const set = manifest[state.floor]?.[c.z];
      if (!set || c.x < 0 || c.y < 0 || !set.has(c.x * 1024 + c.y)) return EMPTY;
      return `/tiles/${state.floor}/${c.z}/${c.x}_${c.y}.webp`;
    },
  });
  tiles = new Tiles("", {
    tileSize: 256, minZoom: 2, maxZoom: 11, minNativeZoom: 2, maxNativeZoom: 8, noWrap: true,
    bounds: regionBounds(state.region), keepBuffer: 3, updateWhenZooming: false,
  }).addTo(map);
  extraLayer = L.layerGroup().addTo(map);
  detailLayer = L.layerGroup().addTo(map);
  markerLayer = L.layerGroup().addTo(map);
  pinLayer = L.layerGroup().addTo(map);
  setRegion(state.region, { frame: true, initial: true });
  map.on("zoomend moveend", debounce(paint, 30));
  map.on("zoomend", () => ui.map.dataset.zoom = Math.round(map.getZoom()));
  map.on("mousemove", (e) => {
    const x = Math.floor(e.latlng.lng), y = Math.floor(e.latlng.lat);
    document.getElementById("cursor-xyz").textContent =
      `x ${x}  y ${y}  z ${state.floor === "s" ? "sup." : state.floor}`;
  });
  map.on("contextmenu", (e) => {
    const x = Math.floor(e.latlng.lng), y = Math.floor(e.latlng.lat);
    const z = state.floor === "s" ? 7 : state.floor;
    copy(`${x}, ${y}, ${z}`, "Coordenada copiada");
  });
}

/* ------------------------------------------------------------------ mapas */

function setRegion(id, { frame = false, initial = false } = {}) {
  if (!REGIONS[id]) return;
  const changed = state.region !== id;
  state.region = id;
  if (changed || initial) {
    state.floor = REGIONS[id].start;
    if (!initial) syncFloors();
  }
  try { localStorage.setItem("pxgwiki-regiao", id); } catch {}
  for (const b of ui.regionSwitch.children) b.setAttribute("aria-checked", String(b.dataset.region === id));
  const bounds = regionBounds(id);
  tiles.options.bounds = bounds;
  map.setMaxBounds(bounds.pad(0.08));
  const fitZoom = map.getBoundsZoom(bounds, false);
  map.setMinZoom(Math.max(2, Math.floor((fitZoom - 0.5) * 2) / 2));
  if (frame || changed) goHome(initial);
  syncBackdrop();
  if (changed && !initial) {
    tiles.redraw();
    renderPanel();
    paint();
  }
}

/** Abre o mapa focado na cidade principal da região, já com zoom. */
function goHome(instant = false) {
  const [x, y, zoom] = REGIONS[state.region].home;
  if (!instant) { flyCentered(ll(x, y), zoom); return; }
  const [dx] = panelPadding();
  const [, dy] = sheetPadding();
  const pt = map.project(ll(x, y), zoom).subtract([dx / 2, -dy / 2]);
  map.setView(map.unproject(pt, zoom), zoom, { animate: false });
}

/** Fundo atrás dos tiles: oceano no térreo, vazio escuro nos outros andares. */
function syncBackdrop() {
  const ground = REGIONS[state.region].ground;
  // só o térreo da região (e a vista de cima) tem mar em volta; acima ou abaixo é vazio
  ui.map.dataset.bg = state.floor === "s" || state.floor === ground ? "sea" : "deep";
}

/* ------------------------------------------------------------------ andares */

function buildFloors() {
  ui.floors.replaceChildren(
    el("button.fl-step", { type: "button", "aria-label": "Subir um andar", onclick: () => stepFloor(-1) }, icon("up")),
    el("div.fl-list", FLOORS.map((f) => el("button.fl", {
      type: "button", dataset: { f: String(f) }, title: f === "s" ? "Superfície (vista de cima)" : "Andar z " + f,
      onclick: () => setFloor(f),
    }, el("span.fl-name", f === "s" ? "SUP" : floorLabel(f)), f === "s" ? null : el("span.fl-z", "z" + f), el("i.fl-dot")))),
    el("button.fl-step", { type: "button", "aria-label": "Descer um andar", onclick: () => stepFloor(1) }, icon("down")));
  syncFloors();
}

function stepFloor(dir) {
  const i = FLOORS.indexOf(state.floor);
  const next = FLOORS[Math.min(FLOORS.length - 1, Math.max(0, (state.floor === "s" ? FLOORS.indexOf(7) : i) + dir))];
  setFloor(next);
}

function setFloor(f) {
  if (state.floor === f) return;
  state.floor = f;
  syncBackdrop();
  tiles.redraw();
  syncFloors();
  paint();
}

function syncFloors() {
  const counts = new Map();
  for (const r of selectionSet()) {
    counts.set(r.z, (counts.get(r.z) ?? 0) + 1);
    if (r.s) counts.set("s", (counts.get("s") ?? 0) + 1);
  }
  const showCounts = state.view !== "list" || state.query;
  for (const b of ui.floors.querySelectorAll(".fl")) {
    const f = b.dataset.f === "s" ? "s" : Number(b.dataset.f);
    b.setAttribute("aria-pressed", String(f === state.floor));
    const n = counts.get(f) ?? 0;
    b.classList.toggle("has", !!(showCounts && n));
    b.querySelector(".fl-dot").textContent = showCounts && n ? n : "";
  }
}

const onFloor = (r) => state.floor === "s" ? r.s === 1 : r.z === state.floor;

/* ------------------------------------------------------------------ seleção */

function matchPokemon(p, q) {
  return !q || keyOf(p.n).includes(q) || String(p.no ?? "") === q.replace("#", "");
}

/** Respawns que o mapa deve mostrar no estado atual (todas as camadas de andar). */
function selectionSet() {
  return selectionAll().filter((r) => r.reg === state.region);
}

/** Seleção em todos os mapas (para saber se há respawns no outro mapa). */
function selectionAll() {
  if (state.view === "pokemon") return respawnsFor(db.poke.get(state.slug));
  if (state.view === "item") {
    return (db.farmers.get(state.slug) ?? []).flatMap(({ p }) => respawnsFor(p));
  }
  const q = keyOf(state.query);
  if (state.mode === "itens" && q) {
    const items = db.items.filter((i) => keyOf(i.n).includes(q));
    const set = new Set();
    for (const it of items.slice(0, 40)) for (const { p } of db.farmers.get(it.s) ?? []) set.add(mapSourceOf(p)?.slug);
    return db.respawns.filter((r) => set.has(r.p));
  }
  return db.respawns.filter((r) => {
    const p = db.poke.get(r.p);
    if (state.type && !p?.t.includes(state.type)) return false;
    return state.mode === "itens" || matchPokemon(p, q);
  });
}

function colorFor(r) {
  if (state.view === "item") return dropperColors.get(r.p) ?? "#fff";
  const p = db.poke.get(r.p);
  return typeColor(p?.t?.[0]);
}

/* ------------------------------------------------------------------ desenho */

function paint() {
  if (!map) return;
  markerLayer.clearLayers();
  detailLayer.clearLayers();
  extraLayer.clearLayers();
  syncFloors();
  const zoom = map.getZoom();
  const bounds = map.getBounds().pad(0.25);
  if (state.layers.orbs) {
    for (const o of db.orbs) {
      const at = ll(o.x, o.y);
      if (!bounds.contains(at)) continue;
      if (!(state.floor === "s" || o.z === state.floor)) { orbHint(o, at).addTo(extraLayer); continue; }
      L.marker(at, { icon: L.divIcon({ className: "orb-mk", html: '<img src="/media/icons/rainbow-orb-64.png" alt="">', iconSize: [30, 30], iconAnchor: [15, 15] }), keyboard: false })
        .bindTooltip(o.n + " · " + o.x + ", " + o.y + ", " + o.z, { direction: "top", offset: [0, -8] })
        .on("click", () => copy(`${o.x}, ${o.y}, ${o.z}`, "Coordenada do orb copiada"))
        .addTo(extraLayer);
    }
  }
  if (state.layers.refs) {
    for (const r of db.refs) {
      if (!(state.floor === r.z || (state.floor === "s" && r.z === 7))) continue;
      const at = ll(r.x, r.y);
      if (!bounds.contains(at)) continue;
      const p = db.poke.get(r.p);
      L.marker(at, { icon: L.divIcon({ className: "ref-mk", html: "<i></i>", iconSize: [14, 14] }) })
        .bindTooltip((p?.n ?? r.p) + " · " + (r.l ?? "Guia"), { direction: "top" })
        .on("click", () => go({ mode: "respawns", view: "pokemon", slug: r.p }))
        .addTo(extraLayer);
    }
  }
  if (!state.layers.respawns) return;
  const all = selectionSet().filter(onFloor);
  const focused = state.view !== "list";
  if (focused && zoom >= 7) {
    for (const r of all) {
      const color = colorFor(r);
      L.circle(ll(r.x, r.y), { radius: Math.max(6, r.r + 3), color, weight: 1.5, opacity: 0.8, fillOpacity: 0.08, interactive: false, dashArray: "4 4" }).addTo(detailLayer);
      if (zoom >= 8) {
        for (let i = 0; i < r.pts.length; i += 2) {
          L.circleMarker(ll(r.x + r.pts[i], r.y + r.pts[i + 1]), {
            radius: zoom >= 9 ? 4 : 3, color: "#0b1114", weight: 1, fillColor: color, fillOpacity: 1, interactive: false,
          }).addTo(detailLayer);
        }
      }
    }
  }
  // agrupamento por distância no mundo: um respawn "líder" + a área que cobre os vizinhos
  // sem seleção: só os líderes, mais espaçados e sem áreas; com seleção: líderes + áreas + dicas de andar
  const groups = zoom >= CLUSTER_OFF_ZOOM ? all.map((r) => [r]) : clusterRespawns(all, zoom, focused ? 1 : OVERVIEW_SPREAD);
  for (const group of groups) {
    const lead = group[0];
    if (!group.some((r) => bounds.contains(ll(r.x, r.y)))) continue;
    if (group.length === 1) { respawnMarker(lead).addTo(markerLayer); continue; }
    if (focused) groupArea(group, zoom).addTo(markerLayer);
    respawnMarker(lead, group).addTo(markerLayer);
  }
  if (state.view === "pokemon") paintFloorHints(bounds, zoom);
  if (state.focus && onFloor(state.focus)) {
    L.circleMarker(ll(state.focus.x, state.focus.y), { radius: 26, className: "focus-ring", interactive: false }).addTo(detailLayer);
  }
}

function respawnMarker(r, group = null) {
  const p = db.poke.get(r.p);
  const focus = state.focus === r ? " is-focus" : "";
  const more = group ? group.length - 1 : 0;
  const html = `<div class="rm${focus}${more ? " lead" : ""}" style="--c:${colorFor(r)}"><img src="${iconOf(p) ?? ""}" alt="" loading="lazy">` +
    (more ? `<em>+${more}</em>` : r.n > 1 ? `<b>${r.n}</b>` : "") + `</div>`;
  const m = L.marker(ll(r.x, r.y), {
    icon: L.divIcon({ className: "rm-wrap", html, iconSize: [30, 30], iconAnchor: [15, 15] }),
    riseOnHover: true, title: p?.n ?? r.p, alt: p?.n ?? r.p,
  });
  if (more && state.view !== "list") {
    m.bindTooltip(`<strong>${p?.n ?? r.p} + ${more} por perto</strong><span>${groupNames(group)}</span><span>Clique para abrir a área</span>`, { direction: "top", offset: [0, -14], className: "tip" });
    m.on("click", () => openGroup(group));
    return m;
  }
  if (more) {
    // tela inicial: o líder abre o Pokémon; os vizinhos aparecem ao aproximar
    m.bindTooltip(`<strong>${p?.n ?? r.p}</strong><span>+ ${more} respawns por perto: ${groupNames(group.slice(1))}</span><span>Clique para ver drops · aproxime para ver os outros</span>`, { direction: "top", offset: [0, -14], className: "tip" });
    m.on("click", () => { state.focus = r; go({ mode: "respawns", view: "pokemon", slug: r.p }, { keepView: true }); });
    return m;
  }
  m.bindTooltip(`<strong>${p?.n ?? r.p}</strong><span>${r.reg} · ${r.x}, ${r.y}, ${r.z}</span>`, { direction: "top", offset: [0, -14], className: "tip" });
  m.on("click", () => {
    state.focus = r;
    if (state.view === "pokemon" && state.slug === r.p) { renderPanel(); paint(); return; }
    if (state.view === "item") { focusRespawnPopup(r); return; }
    go({ mode: "respawns", view: "pokemon", slug: r.p }, { keepView: true });
  });
  return m;
}

function focusRespawnPopup(r) {
  const p = db.poke.get(r.p);
  const content = el("div.pop",
    el("div.pop-h", sprite(iconOf(p), "", "spr sm"), el("strong", p?.n ?? r.p)),
    el("p", r.reg + " · " + r.n + (r.n === 1 ? " ponto" : " pontos")),
    el("div.pop-a",
      el("button.btn.sm", { type: "button", onclick: () => copy(`${r.x}, ${r.y}, ${r.z}`, "Coordenada copiada") }, icon("copy"), `${r.x}, ${r.y}, ${r.z}`),
      el("button.btn.sm.primary", { type: "button", onclick: () => { map.closePopup(); go({ mode: "respawns", view: "pokemon", slug: r.p }, { keepView: true }); } }, "Ver drops")));
  L.popup({ offset: [0, -14], className: "pop-wrap" }).setLatLng(ll(r.x, r.y)).setContent(content).openOn(map);
  state.focus = r;
  paint();
}

/* ------------------------------------------------------------------ dicas de outros andares */

/** Orb em outro andar: orb apagado + seta e quantos andares subir ou descer. */
function orbHint(o, at) {
  const up = o.z < state.floor;
  const steps = Math.abs(o.z - state.floor);
  const html = `<div class="orb-ghost ${up ? "up" : "down"}"><img src="/media/icons/rainbow-orb-64.png" alt=""><i>${up ? "▲" : "▼"}${steps}</i></div>`;
  return L.marker(at, { icon: L.divIcon({ className: "orb-mk", html, iconSize: [26, 26], iconAnchor: [13, 13] }), keyboard: false, zIndexOffset: -600 })
    .bindTooltip(`<strong>${up ? "▲ Acima" : "▼ Abaixo"} · ${o.n}</strong><span>${o.x}, ${o.y}, ${o.z} · andar ${floorLabel(o.z)}</span><span>Clique para ir</span>`, { direction: "top", offset: [0, -10], className: "tip" })
    .on("click", () => setFloor(o.z));
}

// Sem seleção, os grupos ficam mais largos: menos marcadores na tela inicial.
const OVERVIEW_SPREAD = 1.5;

/** -1 = o respawn está acima do andar visto, 1 = abaixo, 0 = no andar visto. */
function floorDir(r) {
  if (onFloor(r)) return 0;
  const ref = state.floor === "s" ? REGIONS[state.region].ground : state.floor;
  if (r.z === ref) return state.floor === "s" ? 1 : 0;   // no térreo mas coberto: está "por baixo" da vista de cima
  return r.z < ref ? -1 : 1;
}

/** Fantasmas dos respawns de outros andares: sprite + seta indicando subir ou descer. */
function paintFloorHints(bounds, zoom) {
  const up = [], down = [];
  for (const r of selectionSet()) {
    const d = floorDir(r);
    if (!d || !bounds.contains(ll(r.x, r.y))) continue;
    (d < 0 ? up : down).push(r);
  }
  for (const [list, dir] of [[up, -1], [down, 1]]) {
    const groups = zoom >= CLUSTER_OFF_ZOOM ? list.map((r) => [r]) : clusterRespawns(list, zoom, 1.6);
    for (const group of groups) hintMarker(group, dir).addTo(markerLayer);
  }
}

function hintMarker(group, dir) {
  const r = group[0];
  const p = db.poke.get(r.p);
  const floors = [...new Set(group.map((x) => x.z))].sort((a, b) => dir < 0 ? b - a : a - b);
  const ref = state.floor === "s" ? REGIONS[state.region].ground : state.floor;
  const steps = Math.max(1, Math.abs(floors[0] - ref));
  const html = `<div class="fh ${dir < 0 ? "up" : "down"}" style="--c:${colorFor(r)}">` +
    `<img src="${iconOf(p) ?? ""}" alt="" loading="lazy"><i>${dir < 0 ? "▲" : "▼"}${steps}</i></div>`;
  const m = L.marker(ll(r.x, r.y), {
    icon: L.divIcon({ className: "fh-wrap", html, iconSize: [26, 26], iconAnchor: [13, 13] }),
    zIndexOffset: -500, title: (p?.n ?? r.p) + (dir < 0 ? " no andar de cima" : " no andar de baixo"),
  });
  const names = group.length > 1 ? groupNames(group) : `${r.x}, ${r.y}, ${r.z}`;
  m.bindTooltip(`<strong>${dir < 0 ? "▲ Acima" : "▼ Abaixo"} · ${p?.n ?? r.p}${group.length > 1 ? " + " + (group.length - 1) : ""}</strong>` +
    `<span>${names}</span><span>${floors.length > 1 ? "Andares" : "Andar"} ${floors.map((z) => floorLabel(z) + " (z" + z + ")").join(", ")} · clique para ir</span>`, { direction: "top", offset: [0, -12], className: "tip" });
  m.on("click", () => {
    setFloor(r.z);
    if (group.length > 1) openGroup(group.filter((x) => x.z === r.z));
  });
  return m;
}

/* ------------------------------------------------------------------ agrupamento */

// Raio do grupo em pixels de tela; vira sqm conforme o zoom (zoom 8 = 1 px por sqm).
const CLUSTER_PX = 56;
const CLUSTER_OFF_ZOOM = 10;
const sqmPerPx = (zoom) => 1 / 2 ** (zoom - 8);

/**
 * Agrupa respawns próximos. Os maiores (mais pontos) viram líderes e absorvem
 * os vizinhos dentro do raio. Feito em coordenadas do mundo, os grupos não
 * mudam ao arrastar o mapa, só ao mudar o zoom.
 */
function clusterRespawns(list, zoom, scale = 1) {
  const R = CLUSTER_PX * scale * sqmPerPx(Math.floor(zoom * 2) / 2);
  const R2 = R * R;
  const order = [...list].sort((a, b) => (b === state.focus) - (a === state.focus) || b.n - a.n || a.id - b.id);
  const grid = new Map();
  const cellOf = (x, y) => Math.floor(x / R) + ":" + Math.floor(y / R);
  for (const r of order) {
    const k = cellOf(r.x, r.y);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(r);
  }
  const taken = new Set();
  const groups = [];
  for (const lead of order) {
    if (taken.has(lead)) continue;
    taken.add(lead);
    const group = [lead];
    const cx = Math.floor(lead.x / R), cy = Math.floor(lead.y / R);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const r of grid.get((cx + dx) + ":" + (cy + dy)) ?? []) {
        if (taken.has(r)) continue;
        const ddx = r.x - lead.x, ddy = r.y - lead.y;
        if (ddx * ddx + ddy * ddy <= R2) { taken.add(r); group.push(r); }
      }
    }
    groups.push(group);
  }
  return groups;
}

/** Área do grupo: envoltória convexa dos respawns, com folga arredondada. */
function groupArea(group, zoom) {
  const pad = Math.max(10 * sqmPerPx(zoom), 4);
  const pts = [];
  for (const r of group) {
    const rad = Math.max(pad, (r.r ?? 0) + pad * 0.5);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pts.push([r.x + 0.5 + Math.cos(a) * rad, r.y + 0.5 + Math.sin(a) * rad]);
    }
  }
  const hull = convexHull(pts);
  const color = colorFor(group[0]);
  const poly = L.polygon(hull.map(([x, y]) => [y, x]), {
    color, weight: 1.5, opacity: 0.9, dashArray: "5 5", fillColor: color, fillOpacity: 0.12, className: "resp-area",
  });
  poly.on("mouseover", () => poly.setStyle({ fillOpacity: 0.22, dashArray: null }));
  poly.on("mouseout", () => poly.setStyle({ fillOpacity: 0.12, dashArray: "5 5" }));
  poly.on("click", () => openGroup(group));
  poly.bindTooltip(`<strong>${group.length} respawns nesta área</strong><span>${groupNames(group)}</span>`, { sticky: true, className: "tip" });
  return poly;
}

function convexHull(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

function groupNames(group) {
  const tally = new Map();
  for (const r of group) tally.set(r.p, (tally.get(r.p) ?? 0) + 1);
  const ranked = [...tally.entries()].sort((a, b) => b[1] - a[1]);
  return ranked.slice(0, 6).map(([s, n]) => (db.poke.get(s)?.n ?? s) + (n > 1 ? " ×" + n : "")).join(", ") + (ranked.length > 6 ? "…" : "");
}

/** Aproxima até o grupo se separar (ou até o zoom em que tudo aparece). */
function openGroup(group) {
  const b = L.latLngBounds(group.map((r) => ll(r.x, r.y)));
  const fit = map.getBoundsZoom(b.pad(0.5), false, L.point(...panelPadding()));
  map.flyToBounds(b.pad(0.5), {
    maxZoom: Math.max(Math.min(CLUSTER_OFF_ZOOM, fit), Math.min(CLUSTER_OFF_ZOOM, map.getZoom() + 1.5)),
    duration: 0.6, paddingTopLeft: panelPadding(), paddingBottomRight: sheetPadding(),
  });
}

/* ------------------------------------------------------------------ navegação */

/** Muda o estado do explorador pela URL, para o botão voltar funcionar. */
function go(next, opts = {}) {
  const params = new URLSearchParams();
  const mode = next.mode ?? state.mode;
  if (mode === "itens") params.set("modo", "itens");
  if (next.view === "pokemon") params.set("p", next.slug);
  if (next.view === "item") params.set("i", next.slug);
  pendingKeepView = !!opts.keepView;
  const hash = "#/mapa" + (params.toString() ? "?" + params : "");
  if (location.hash !== hash) location.hash = hash;
  else applyRoute(params);
}
let pendingKeepView = false;

/** Chamado pelo roteador. */
export function applyRoute(params) {
  if (!map) { queueMicrotask(() => initialisedRoute(params)); return; }
  const prev = state.view + ":" + state.slug;
  state.mode = params.get("modo") === "itens" || params.get("i") ? "itens" : "respawns";
  if (params.get("p") && db.poke.has(params.get("p"))) { state.view = "pokemon"; state.slug = params.get("p"); }
  else if (params.get("i") && db.item.has(params.get("i"))) { state.view = "item"; state.slug = params.get("i"); }
  else { state.view = "list"; state.slug = null; state.focus = null; }
  if (state.view === "item") assignDropperColors();
  const changed = prev !== state.view + ":" + state.slug;
  if (changed && state.view !== "list" && !pendingKeepView) frameSelection();
  if (changed && state.view === "pokemon" && pendingKeepView && state.focus?.p !== state.slug) state.focus = null;
  pendingKeepView = false;
  const at = params.get("at");
  if (at) {
    const [x, y, z, zoom] = at.split(",").map(Number);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      if (Number.isFinite(z)) setFloor(z);
      map.setView(ll(x, y), Number.isFinite(zoom) ? zoom : 9);
    }
  }
  renderPanel();
  paint();
}

let routeQueue;
function initialisedRoute(params) {
  routeQueue = params;
  const wait = setInterval(() => {
    if (!map) return;
    clearInterval(wait);
    applyRoute(routeQueue);
  }, 50);
}

function assignDropperColors() {
  dropperColors = new Map();
  let i = 0;
  for (const { p } of db.farmers.get(state.slug) ?? []) {
    if (respawnsFor(p).length && !dropperColors.has(p.s)) dropperColors.set(p.s, PALETTE[i++ % PALETTE.length]);
  }
}

/** Enquadra os respawns da seleção, escolhendo o andar com mais pontos. */
function frameSelection() {
  if (!selectionSet().length) {
    const other = selectionAll().find((r) => r.reg !== state.region);
    if (other) setRegion(other.reg);
  }
  const set = selectionSet();
  if (!set.length) return;
  const start = REGIONS[state.region].start;
  const onStart = start === "s" ? [] : set.filter((r) => r.z === start);
  const surface = set.filter((r) => r.s);
  let floor = "s";
  let list = surface;
  if (onStart.length) {
    floor = start;
    list = onStart;
  } else if (!surface.length) {
    const counts = new Map();
    for (const r of set) counts.set(r.z, (counts.get(r.z) ?? 0) + 1);
    floor = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    list = set.filter((r) => r.z === floor);
  }
  setFloor(floor);
  const b = L.latLngBounds(list.map((r) => ll(r.x, r.y)));
  map.flyToBounds(b.pad(0.35), { maxZoom: 8.5, duration: 0.7, paddingTopLeft: panelPadding(), paddingBottomRight: sheetPadding() });
}

function panelPadding() {
  const hidden = ui.panel.closest(".map-view")?.classList.contains("panel-hidden");
  return hidden || innerWidth < 760 ? [0, 0] : [400, 0];
}

/** No celular o painel é uma gaveta inferior: reserva a altura dela. */
function sheetPadding() {
  const hidden = ui.panel.closest(".map-view")?.classList.contains("panel-hidden");
  return !hidden && innerWidth < 760 ? [0, Math.round(innerHeight * 0.5)] : [0, 0];
}

function flyToRespawn(r) {
  if (r.reg !== state.region) setRegion(r.reg);
  state.focus = r;
  if (!(state.floor === "s" && r.s && REGIONS[state.region].start === "s")) setFloor(r.z);
  for (const b of ui.body.querySelectorAll(".resp-row")) b.setAttribute("aria-current", String(+b.dataset.id === r.id));
  flyCentered(ll(r.x, r.y), Math.max(map.getZoom(), 8));
  paint();
}

/** Voa até o ponto, compensando a largura do painel lateral. */
function flyCentered(latlng, zoom) {
  const [dx] = panelPadding();
  const [, dy] = sheetPadding();
  const pt = map.project(latlng, zoom).subtract([dx / 2, -dy / 2]);
  map.flyTo(map.unproject(pt, zoom), zoom, { duration: 0.7 });
}

function parseCoord(text) {
  const m = String(text).trim().match(/^(\d{1,5})\s*[,; ]\s*(\d{1,5})(?:\s*[,; ]\s*(\d{1,2}))?$/);
  if (!m) return null;
  return { x: +m[1], y: +m[2], z: m[3] == null ? null : +m[3] };
}

function gotoCoord({ x, y, z }) {
  if (z != null && z >= 0 && z <= 15) setFloor(z);
  pinLayer.clearLayers();
  const label = `${x}, ${y}${z != null ? ", " + z : ""}`;
  L.marker(ll(x, y), { icon: L.divIcon({ className: "pin-mk", html: "<i></i>", iconSize: [26, 34], iconAnchor: [13, 32] }) })
    .bindTooltip(label, { permanent: true, direction: "top", offset: [0, -30], className: "tip pin-tip" })
    .on("click", () => copy(label, "Coordenada copiada"))
    .addTo(pinLayer);
  flyCentered(ll(x, y), 9);
}

/* ------------------------------------------------------------------ painel */

function renderPanel() {
  listCleanup();
  listCleanup = () => {};
  for (const b of ui.tabs.children) b.setAttribute("aria-selected", String(b.dataset.mode === state.mode));
  ui.crumb.replaceChildren();
  if (state.view === "pokemon") return renderPokemon(db.poke.get(state.slug));
  if (state.view === "item") return renderItem(db.item.get(state.slug));
  return state.mode === "itens" ? renderItemList() : renderRespawnList();
}

function crumb(label) {
  ui.crumb.replaceChildren(
    el("button.crumb-back", { type: "button", onclick: () => history.length > 1 ? history.back() : go({ mode: state.mode }) },
      icon("back"), "Voltar"),
    el("span", label));
}

function renderRespawnList() {
  const q = keyOf(state.query);
  const set = selectionSet();
  const counts = new Map();
  for (const r of set) counts.set(r.p, (counts.get(r.p) ?? 0) + 1);
  const list = db.respawnPokemon.filter((p) => counts.has(p.s));
  const types = [...new Set(db.respawnPokemon.flatMap((p) => p.t))].sort();
  const typeSelect = el("select.select", { "aria-label": "Filtrar por tipo", onchange: (e) => { state.type = e.target.value; renderPanel(); paint(); } },
    el("option", { value: "" }, "Todos os tipos"), types.map((t) => el("option", { value: t, selected: state.type === t }, t)));
  const inRegion = db.respawns.filter((r) => r.reg === state.region);
  const intro = !q && !state.type ? el("div.intro-card",
    el("p.eyebrow", "Respawns de " + REGIONS[state.region].label),
    el("h2", "Onde caçar, o que cai, onde farmar."),
    el("div.stats",
      stat(new Set(inRegion.map((r) => r.p)).size, "Pokémon"),
      stat(inRegion.length, "respawns"),
      stat(inRegion.reduce((s, r) => s + r.n, 0), "pontos exatos")),
    el("p.hint", "Clique num Pokémon para ver os drops. Clique num item para ver todos os respawns onde ele cai.",
      el("span.kbd-hint", el("kbd", "/"), " busca · ", el("kbd", "PgUp"), el("kbd", "PgDn"), " andares · botão direito copia x, y, z"))) : null;
  const ul = el("ul.rows");
  fill(ui.body, 
    intro,
    el("div.filters", typeSelect),
    el("p.count", fmt.format(list.length) + " Pokémon · " + fmt.format(set.length) + " respawns em " + REGIONS[state.region].label),
    ul);
  if (!list.length) ul.append(el("li.empty", "Nenhum respawn encontrado em " + REGIONS[state.region].label + ". Tente outro nome ou troque o mapa."));
  listCleanup = pagedList(ul, list, (p) => el("li", el("button.row", {
    type: "button", dataset: { go: p.s },
    onclick: () => go({ mode: "respawns", view: "pokemon", slug: p.s }),
  }, sprite(iconOf(p), "", "spr"), el("span.row-main", el("strong", p.n), el("span.row-sub", dexNo(p.no), p.t.map((t) => el("i.tdot", { style: { "--t": typeColor(t) }, title: t })))),
  el("span.row-end", el("b", counts.get(p.s)), el("small", counts.get(p.s) === 1 ? "respawn" : "respawns")))), 80);
}

function stat(n, label) {
  return el("div.stat", el("b", fmt.format(n)), el("span", label));
}

const inRegionCount = (p) => respawnsFor(p).filter((r) => r.reg === state.region).length;

function renderItemList() {
  const q = keyOf(state.query);
  const withMap = (slug) => (db.farmers.get(slug) ?? []).filter(({ p }) => inRegionCount(p)).length;
  let list;
  if (q) {
    list = db.items.filter((i) => db.farmers.has(i.s) && keyOf(i.n).includes(q))
      .sort((a, b) => Number(keyOf(b.n).startsWith(q)) - Number(keyOf(a.n).startsWith(q)) || withMap(b.s) - withMap(a.s) || a.n.localeCompare(b.n));
  } else {
    list = db.items.filter((i) => withMap(i.s) > 0).sort((a, b) => withMap(b.s) - withMap(a.s) || a.n.localeCompare(b.n));
  }
  const ul = el("ul.rows");
  fill(ui.body, 
    !q ? el("div.intro-card.compact",
      el("p.eyebrow", "Farm de itens · " + REGIONS[state.region].label),
      el("h2", "Escolha um item e veja todos os respawns que o derrubam."),
      el("p.hint", "Cada Pokémon recebe uma cor no mapa. ", el("span.profs-legend", "Selos ", profBadges({ pr: "EPSA" }), " = usado em receitas de profissão."))) : null,
    el("p.count", fmt.format(list.length) + (q ? " itens encontrados" : " itens com respawn em " + REGIONS[state.region].label)),
    ul);
  if (!list.length) ul.append(el("li.empty", "Nenhum item com esse nome que caia de Pokémon com respawn no mapa."));
  listCleanup = pagedList(ul, list, (it) => {
    const all = db.farmers.get(it.s)?.length ?? 0;
    const mapped = withMap(it.s);
    return el("li", el("button.row", {
      type: "button", dataset: { go: it.s }, onclick: () => go({ mode: "itens", view: "item", slug: it.s }),
    }, sprite(it.i, "", "spr item"), el("span.row-main", el("strong", it.n, profBadges(it)), el("span.row-sub", it.nw ? "Nightmare World" : it.c.slice(0, 2).join(" · "))),
    el("span.row-end", el("b", mapped || all), el("small", mapped ? "em " + REGIONS[state.region].label : "outra região"))));
  }, 80);
}

function otherRegionNote(all) {
  const other = all.filter((r) => r.reg !== state.region);
  if (!other.length) return null;
  const reg = other[0].reg;
  return el("button.other-region", { type: "button", onclick: () => { setRegion(reg, { frame: false }); frameSelection(); } },
    icon("map"), el("span", "Também em ", el("b", REGIONS[reg].label), " · " + other.length + (other.length === 1 ? " respawn" : " respawns")), icon("chevron"));
}

function dropRow(d) {
  const it = db.item.get(d.i);
  const hasValue = d.ch != null || d.rr;
  return el("li", el("button.drop", {
    type: "button", title: "Fonte: " + sourceLabel(d), onclick: () => go({ mode: "itens", view: "item", slug: d.i }),
  },
  sprite(it?.i, "", "spr item"),
  el("span.drop-main", el("strong", it?.n ?? d.i, profBadges(it)),
    el("small", amountLabel(d) !== "—" ? "Qtd. " + amountLabel(d) : hasValue ? "" : "chance não informada")),
  hasValue ? el("span.chance", el("i", { style: { width: d.ch != null ? Math.max(4, Math.min(100, d.ch)) + "%" : "6%" } }), el("b", chanceLabel(d)))
    : el("span.chance.unknown", el("b", "—")),
  icon("chevron")));
}

let respOpen = false;

function renderPokemon(p) {
  if (!p) return go({ mode: "respawns" });
  crumb(state.mode === "itens" ? "Pokémon" : "Respawns");
  const all = respawnsFor(p);
  const resp = all.filter((r) => r.reg === state.region);
  const forms = db.pokemon.filter((f) => f.b === (p.b ?? p.s) || f.s === (p.b ?? p.s));
  const drops = [...(p.d ?? [])].sort((a, b) => chanceRank(b) - chanceRank(a));
  const normalDrops = drops.filter((d) => !db.item.get(d.i)?.nw);
  const nwDrops = drops.filter((d) => db.item.get(d.i)?.nw);
  const fromWiki = drops.length && drops.every((d) => d.src === "wiki");
  const hero = el("div.hero", { style: { "--c": typeColor(p.t[0]) } },
    el("div.hero-art", sprite(p.sp ?? iconOf(p), p.n, "spr xl")),
    el("div.hero-text",
      el("span.dexno", dexNo(p.no)),
      el("h2", p.n),
      el("div.types", p.t.map(typeChip)),
      el("div.meta", p.lv ? el("span", "Nível ", el("b", p.lv)) : null, p.tier ? el("span", "Tier ", el("b", p.tier)) : null)),
    el("div.hero-actions",
      el("a.btn.sm", { href: "#/pokedex/" + p.s }, icon("book"), "Ficha completa"),
      shareButton(location.origin + "/#/mapa?p=" + p.s, p.n + " no PxG · respawns e drops")));
  const formChips = forms.length > 1 ? el("section.block.forms-box",
    el("h3", "Versões ", el("span.n", forms.length)),
    el("div.form-grid", forms.slice(0, 18).map((f) => el("button.form-card", {
      type: "button", "aria-pressed": String(f.s === p.s), title: f.n + (respawnsFor(f).length ? " · tem respawn mapeado" : " · sem respawn mapeado"),
      onclick: () => go({ view: "pokemon", slug: f.s }, { keepView: true }),
    }, sprite(iconOf(f), "", "spr"), el("span", formLabel(f, p)), respawnsFor(f).length ? el("i.chip-dot") : null)))) : null;
  const evoChain = evolutionOf(p);
  const evoRow = evoChain ? el("section.block.evo-box",
    el("h3", "Evolução"),
    el("div.evo-row", evoChain.map(([q, lv], i) => [
      i ? el("span.evo-arrow", { "aria-hidden": "true" }, icon("chevron")) : null,
      el("button.evo-card", {
        type: "button", "aria-pressed": String(q.s === p.s), title: q.n + (respawnsFor(q).length ? " · tem respawn mapeado" : ""),
        onclick: () => go({ view: "pokemon", slug: q.s }, { keepView: true }),
      }, sprite(iconOf(q), "", "spr"), el("strong", q.n), el("small", "Nv " + lv), respawnsFor(q).length ? el("i.chip-dot") : null),
    ]))) : null;
  const respSection = el("details.block.resp-box", { open: respOpen, ontoggle: (e) => { respOpen = e.currentTarget.open; } },
    el("summary", "Respawns em " + REGIONS[state.region].label + " ", el("span.n", resp.length), el("span.resp-hint", "coordenadas")),
    resp.length ? el("ul.resp-list.flat", resp.sort((a, b) => b.n - a.n).map((r) => el("li",
      el("button.resp-row", { type: "button", dataset: { id: r.id }, "aria-current": String(state.focus === r), onclick: () => flyToRespawn(r) },
        el("span.mono", r.x + ", " + r.y + ", " + r.z),
        el("span.fl-tag", r.s ? "superfície" : floorLabel(r.z)),
        el("small", r.n + (r.n === 1 ? " pt" : " pts"))),
      el("button.icon-btn", { type: "button", title: "Copiar coordenada", "aria-label": "Copiar " + r.x + ", " + r.y + ", " + r.z, onclick: () => copy(`${r.x}, ${r.y}, ${r.z}`, "Coordenada copiada") }, icon("copy")))))
      : el("p.note", all.length ? "Este Pokémon não tem respawn mapeado em " + REGIONS[state.region].label + "." :
        "Ainda não há respawn mapeado para " + p.n + "."),
    otherRegionNote(all));
  const dropSection = el("section.block",
    el("h3", "Drops de " + p.n + " ", el("span.n", normalDrops.length)),
    normalDrops.length ? el("ul.drops", normalDrops.map(dropRow)) : el("p.note", "Os drops desta forma ainda não foram catalogados."),
    nwDrops.length ? el("details.nw-drops", el("summary", "Só na Nightmare World ", el("span.n", nwDrops.length)), el("ul.drops", nwDrops.map(dropRow))) : null,
    fromWiki ? el("p.source-note", "Lista das páginas de cada item na wiki oficial, sem chance. As chances aparecem quando vêm da Pokédex do jogo.") : null);
  fill(ui.body, hero, evoRow, formChips, respSection, dropSection);
  ui.body.scrollTop = 0;
}

/** Botão de compartilhar: no celular abre o menu de compartilhar; no PC copia e confirma no próprio botão. */
function shareButton(url, title) {
  const label = el("span", "Compartilhar");
  const btn = el("button.btn.sm.share-btn", { type: "button", title: "Copiar link desta página", "aria-live": "polite" }, icon("link"), label);
  let timer;
  btn.addEventListener("click", async () => {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title, url }); return; } catch (err) { if (err?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); } catch { toast(url); return; }
    btn.classList.add("done");
    label.textContent = "Link copiado";
    clearTimeout(timer);
    timer = setTimeout(() => { btn.classList.remove("done"); label.textContent = "Compartilhar"; }, 2000);
  });
  return btn;
}

/** Cadeia evolutiva na mesma versão de p (Shiny Bulbasaur -> Shiny Ivysaur...), caindo para a forma base. */
function evolutionOf(p) {
  const base = p.b ?? p.s;
  const chain = db.evoOf.get(base);
  if (!chain) return null;
  const affix = p.b && p.s.includes(base) ? [p.s.slice(0, p.s.indexOf(base)), p.s.slice(p.s.indexOf(base) + base.length)] : ["", ""];
  return chain.map(([s, lv]) => [db.poke.get(affix[0] + s + affix[1]) ?? db.poke.get(s), lv]).filter(([q]) => q);
}

/** Nome curto da versão: "Shiny Bulbasaur" vira "Shiny"; a forma base fica "Normal". */
function formLabel(f, p) {
  const baseName = db.poke.get(p.b ?? p.s)?.n ?? "";
  if (f.s === (p.b ?? p.s)) return "Normal";
  const short = baseName && f.n.includes(baseName) ? f.n.replace(baseName, "").replace(/\s+/g, " ").trim() : f.n;
  return short || f.n;
}

function renderItem(it) {
  if (!it) return go({ mode: "itens" });
  crumb("Itens & drops");
  // só Pokémon que dropam o item e têm respawn no mapa
  const droppers = db.farmers.get(it.s) ?? [];
  const mapped = droppers.filter(({ p }) => inRegionCount(p));
  const elsewhere = droppers.filter(({ p }) => !inRegionCount(p));
  const total = mapped.reduce((s, { p }) => s + inRegionCount(p), 0);
  const hero = el("div.hero.item-hero",
    el("div.hero-art", sprite(it.i, it.n, "spr xl item")),
    el("div.hero-text",
      el("span.dexno", it.c.join(" · ") || "Item"),
      el("h2", it.n),
      profBadges(it) ? el("div.prof-line", profBadges(it), el("small", "usado em receitas")) : null,
      el("div.meta",
        el("span", el("b", droppers.length), droppers.length === 1 ? " Pokémon derruba" : " Pokémon derrubam"),
        el("span", el("b", total), " respawns em " + REGIONS[state.region].label),
        it.npc ? el("span", "NPC ", el("b", "$" + fmt.format(it.npc))) : null)),
    el("div.hero-actions",
      el("a.btn.sm", { href: "#/itens/" + it.s }, icon("bag"), "Ficha do item"),
      shareButton(location.origin + "/#/mapa?i=" + it.s, it.n + " · onde dropar no PxG")));
  const row = ({ p, d }) => {
    const color = dropperColors.get(p.s);
    const n = inRegionCount(p);
    const hasValue = d.ch != null || d.rr;
    return el("li", el("button.dropper", { type: "button", title: "Fonte: " + sourceLabel(d), style: color && n ? { "--c": color } : null, onclick: () => go({ mode: "itens", view: "pokemon", slug: p.s }) },
      el("span.swatch"), sprite(iconOf(p), "", "spr"),
      el("span.drop-main", el("strong", p.n), el("small", n ? n + " respawns" : respawnsFor(p).length + " respawns em " + respawnsFor(p)[0].reg, amountLabel(d) !== "—" ? " · qtd. " + amountLabel(d) : "")),
      hasValue ? el("span.chance", el("i", { style: { width: d.ch != null ? Math.max(4, Math.min(100, d.ch)) + "%" : "6%" } }), el("b", chanceLabel(d)))
        : el("span.chance.unknown", el("b", "—"))));
  };
  fill(ui.body, hero,
    it.nw ? el("p.note", "Item da Nightmare World: cai das versões dos Pokémon nas hunts do Nightmare World, não nos respawns comuns.") : null,
    el("section.block", el("h3", "Onde dropar em " + REGIONS[state.region].label + " ", el("span.n", mapped.length)),
      mapped.length ? el("ul.droppers", mapped.map(row)) : el("p.note", "Nenhum Pokémon com respawn em " + REGIONS[state.region].label + " derruba este item.")),
    otherRegionNote(selectionAll()),
    elsewhere.length ? el("details.block.more-droppers", el("summary", "Em outra região ", el("span.n", elsewhere.length)),
      el("ul.droppers", elsewhere.map(row))) : null,
    !droppers.length ? el("p.note", "Nenhum Pokémon com respawn no mapa derruba este item. ", el("a", { href: "#/itens/" + it.s }, "Veja na ficha como obter"), ".") : null);
  ui.body.scrollTop = 0;
}

export function invalidateMapSize() {
  map?.invalidateSize();
}
