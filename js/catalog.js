// Páginas de catálogo: Pokédex e Itens (grade + ficha).
import {
  el, icon, fmt, keyOf, typeChip, typeColor, TYPES, sprite, dexNo, chanceLabel, amountLabel, chanceRank, debounce, pagedList,
  profBadges, sourceLabel, fill,
} from "./util.js?v=22";
import { db, loadAtlas, loadWiki, mapSourceOf, respawnsFor, iconOf } from "./store.js?v=22";

const dexState = { q: "", type: "", tier: "", scope: "species", onMap: false };
const itemState = { q: "", cat: "", drops: true };

const wikiSearch = "https://wiki.pokexgames.com/index.php?search=";

function pageHead(eyebrow, title, sub, extra) {
  return el("header.page-head", el("div", el("p.eyebrow", eyebrow), el("h1", title), sub ? el("p.sub", sub) : null), extra);
}

function loading(root) {
  fill(root, el("div.loading.page-loading", el("span.spinner"), "Carregando…"));
}

function sourceLink(href, label = "Wiki oficial") {
  return el("a.src", { href, target: "_blank", rel: "noopener" }, label, icon("external"));
}

function table(headers, rows) {
  return el("div.table-wrap", el("table",
    el("thead", el("tr", headers.map((h) => el("th", { scope: "col" }, h)))),
    el("tbody", rows.map((r) => el("tr", r.map((c) => el("td", c)))))));
}

/* ================================================================= Pokédex */

export async function renderDex(root, slug) {
  loading(root);
  await loadAtlas();
  if (slug) return renderPokemonPage(root, slug);
  const tiers = [...new Set(db.pokemon.map((p) => p.tier).filter(Boolean))].sort();
  const grid = el("ul.card-grid");
  const count = el("p.count");
  const search = el("input.input", { type: "search", placeholder: "Nome ou número", value: dexState.q, "aria-label": "Buscar Pokémon" });
  const draw = () => {
    const q = keyOf(dexState.q);
    const num = /^#?\d+$/.test(q) ? Number(q.replace("#", "")) : null;
    const list = db.pokemon.filter((p) => {
      if (dexState.scope === "species" && (p.st === "variant" || p.st === "reference")) return false;
      if (dexState.scope === "forms" && p.st !== "variant") return false;
      if (dexState.type && !p.t.includes(dexState.type)) return false;
      if (dexState.tier && p.tier !== dexState.tier) return false;
      if (dexState.onMap && !mapSourceOf(p)) return false;
      return num != null ? p.no === num : !q || keyOf(p.n).includes(q);
    }).sort((a, b) => (a.no ?? 9999) - (b.no ?? 9999) || a.n.localeCompare(b.n));
    count.textContent = fmt.format(list.length) + " Pokémon";
    if (!list.length) { grid.replaceChildren(el("li.empty", "Nenhum Pokémon com esses filtros.")); return; }
    pagedList(grid, list, dexCard, 60);
  };
  search.addEventListener("input", debounce(() => { dexState.q = search.value; draw(); }));
  const sel = (label, key, options) => el("label.field", el("span", label), el("select.select", {
    onchange: (e) => { dexState[key] = e.target.value; draw(); },
  }, options.map(([v, t]) => el("option", { value: v, selected: dexState[key] === v }, t))));
  const onMap = el("input", { type: "checkbox", checked: dexState.onMap, onchange: (e) => { dexState.onMap = e.target.checked; draw(); } });
  fill(root, 
    pageHead("Pokédex", "Todos os Pokémon do PxG", "Tipos, tier, drops e onde cada um aparece no mapa."),
    el("div.toolbar",
      el("label.field.grow", el("span", "Buscar"), el("span.inputwrap", icon("search"), search)),
      sel("Tipo", "type", [["", "Todos"], ...Object.keys(TYPES).map((t) => [t, t])]),
      sel("Tier", "tier", [["", "Todos"], ...tiers.map((t) => [t, t])]),
      sel("Catálogo", "scope", [["species", "Espécies"], ["forms", "Formas (Shiny, Mega…)"], ["all", "Tudo"]]),
      el("label.switch", onMap, el("span", "Só com respawn no mapa"))),
    count, grid);
  draw();
}

function dexCard(p) {
  const src = mapSourceOf(p);
  return el("li", el("a.card", { href: "#/pokedex/" + p.s, style: { "--c": typeColor(p.t[0]) } },
    el("span.card-no", dexNo(p.no)),
    src ? el("span.card-badge", { title: "Tem respawn no mapa" }, icon("pin")) : null,
    el("span.card-art", sprite(iconOf(p), "", "spr lg")),
    el("strong.card-name", p.n),
    el("span.types", p.t.map(typeChip)),
    el("span.card-meta", [p.lv ? "Nv. " + p.lv : null, p.tier].filter(Boolean).join(" · "))));
}

async function renderPokemonPage(root, slug) {
  const base = db.poke.get(slug);
  const wiki = await loadWiki().catch(() => null);
  const full = wiki?.pokeBySlug.get(slug);
  if (!base && !full) {
    fill(root, pageHead("Pokédex", "Pokémon não encontrado"), el("a.btn", { href: "#/pokedex" }, "Voltar à Pokédex"));
    return;
  }
  const p = base ?? { s: slug, n: full.name, t: full.types ?? [], no: full.number };
  const color = typeColor(p.t[0]);
  const resp = respawnsFor(p);
  const src = mapSourceOf(p);
  const baseSlug = p.b ?? p.s;
  const forms = db.pokemon.filter((f) => f.s === baseSlug || f.b === baseSlug);
  const regions = [...new Set(resp.map((r) => r.reg))];
  const drops = [...(p.d ?? [])].sort((a, b) => chanceRank(b) - chanceRank(a));

  const hero = el("section.dex-hero", { style: { "--c": color } },
    el("div.dex-hero-art", sprite(full?.sprite ?? p.sp ?? iconOf(p), p.n, "spr xxl")),
    el("div.dex-hero-text",
      el("a.backlink", { href: "#/pokedex" }, icon("back"), "Pokédex"),
      el("span.dexno", dexNo(p.no)),
      el("h1", p.n),
      el("div.types", p.t.map(typeChip)),
      el("dl.facts",
        fact("Nível", full?.level ?? p.lv), fact("Tier", full?.tier ?? p.tier),
        fact("Boost", full?.boost), fact("Matéria", full?.materia),
        fact("Habilidades", full?.abilities?.join(", "))),
      el("div.actions",
        src ? el("a.btn.primary", { href: "#/mapa?p=" + p.s }, icon("map"), "Ver " + resp.length + " respawns no mapa") :
          el("span.btn.disabled", icon("map"), "Sem respawn mapeado"),
        sourceLink(full?.wikiSource ?? full?.wiki ?? wikiSearch + encodeURIComponent(p.n)))));

  const sections = [];
  if (forms.length > 1) {
    sections.push(block("Formas", el("div.form-strip", forms.map((f) => el("a.form-card", { href: "#/pokedex/" + f.s, "aria-current": String(f.s === p.s) },
      sprite(iconOf(f), "", "spr"), el("span", f.n))))));
  }
  if (resp.length) {
    sections.push(block("Onde encontrar", el("div.where",
      el("div.where-grid", regions.map((reg) => {
        const rs = resp.filter((r) => r.reg === reg);
        return el("a.where-card", { href: "#/mapa?p=" + p.s },
          el("strong", reg), el("span", rs.length + " respawns · " + rs.reduce((s, r) => s + r.n, 0) + " pontos"),
          el("small", "Andares " + [...new Set(rs.map((r) => r.z))].sort((a, b) => a - b).map((z) => "z" + z).join(", ")));
      })))));
  }
  const dropCard = (d) => {
    const it = db.item.get(d.i);
    const hasValue = d.ch != null || d.rr;
    return el("li", el("a.drop-card", { href: "#/mapa?i=" + d.i, title: "Ver onde dropar " + (it?.n ?? d.i) + " · fonte: " + sourceLabel(d) },
      sprite(it?.i, "", "spr item"),
      el("span.drop-main", el("strong", it?.n ?? d.i, profBadges(it)), el("small", amountLabel(d) === "—" ? (hasValue ? "" : "chance não informada") : "Qtd. " + amountLabel(d))),
      hasValue ? el("span.chance", el("i", { style: { width: d.ch != null ? Math.max(4, Math.min(100, d.ch)) + "%" : "6%" } }), el("b", chanceLabel(d)))
        : el("span.chance.unknown", el("b", "—"))));
  };
  const normal = drops.filter((d) => !db.item.get(d.i)?.nw);
  const nw = drops.filter((d) => db.item.get(d.i)?.nw);
  sections.push(block("Drops de " + p.n,
    normal.length ? el("ul.drop-grid", normal.map(dropCard)) : el("p.note", "Os drops desta forma ainda estão em verificação."),
    nw.length ? el("details.nw-drops", el("summary", "Só na Nightmare World ", el("span.n", nw.length)), el("ul.drop-grid", nw.map(dropCard))) : null,
    drops.length && drops.every((d) => d.src === "wiki") ? el("p.source-note", "Lista das páginas de cada item na wiki oficial, sem chance.") : null));
  if (full?.elementDrops?.length) {
    sections.push(block("Itens associados ao tipo", el("div.tagcloud", full.elementDrops.map((d) =>
      el("a.tag", { href: "#/itens/" + (d.itemSlug ?? "") }, d.name, d.element ? el("small", d.element) : null))),
    el("p.note", "Associação por tipo; a ocorrência varia por Pokémon.")));
  }
  if (full?.stats) {
    const labels = { healthLevel: "Vida", def: "Defesa", speed: "Velocidade", attack: "Dano", dps: "DPS" };
    sections.push(block("Atributos", el("div.bars", Object.entries(labels).filter(([k]) => Number.isFinite(Number(full.stats[k]))).map(([k, label]) => {
      const v = Number(full.stats[k]);
      return el("div.bar", el("span", label), el("span.track", el("i", { style: { width: Math.min(100, v) + "%" } })), el("b", fmt.format(v)));
    }))));
  }
  const eff = full?.effectiveness ?? full?.wikiEffectiveness;
  if (eff) {
    const order = ["Muito efetivo", "Efetivo", "Normal", "Inefetivo", "Muito inefetivo", "Nulo"];
    const entries = Object.entries(eff).sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
    sections.push(block("Efetividade contra " + p.n, el("div.eff", entries.filter(([k]) => k !== "Normal").map(([k, types]) =>
      el("div.eff-row", { dataset: { k: keyOf(k) } }, el("span.eff-k", k), el("div.types", types.map(typeChip)))))));
  }
  if (full?.wikiMoves) {
    sections.push(block("Golpes", el("div.moves", Object.entries(full.wikiMoves).map(([mode, moves], i) =>
      el("details.moveset", { open: i === 0 }, el("summary", mode, el("small", moves.length + " golpes")),
        table(["", "Golpe", "Nível", "Recarga"], moves.map((m) => ["M" + m.slot, m.nome, m.nivel ?? "—",
          m.recarga_segundos == null ? "—" : fmt.format(m.recarga_segundos) + " s"])))))));
  }
  if (full?.wikiHuntGuides?.length) {
    sections.push(block("Hunts no Nightmare World", table(["Hunt", "Resistência", "Dificuldade"], full.wikiHuntGuides.map((g) => [
      el("a", { href: g.source, target: "_blank", rel: "noopener" }, g.name), g.cities.join(", "), g.difficulty]))));
  }
  fill(root, hero, el("div.dex-body", sections));
  scrollTo({ top: 0 });
}

function fact(label, value) {
  if (value == null || value === "") return null;
  return el("div", el("dt", label), el("dd", String(value)));
}

function block(title, ...content) {
  return el("section.panel", el("h2", title), ...content);
}

/* ================================================================= Itens */

export async function renderItems(root, slug) {
  loading(root);
  await loadAtlas();
  if (slug) return renderItemPage(root, slug);
  const cats = [...new Set(db.items.flatMap((i) => i.c))].sort();
  const grid = el("ul.card-grid.items");
  const count = el("p.count");
  const search = el("input.input", { type: "search", placeholder: "Ex.: Leaves, Seed, Ruby", value: itemState.q, "aria-label": "Buscar item" });
  const draw = () => {
    const q = keyOf(itemState.q);
    const list = db.items.filter((i) => (!itemState.cat || i.c.includes(itemState.cat))
      && (!itemState.drops || db.droppers.has(i.s)) && (!q || keyOf(i.n).includes(q)))
      .sort((a, b) => Number(!!q && keyOf(b.n).startsWith(q)) - Number(!!q && keyOf(a.n).startsWith(q)) || a.n.localeCompare(b.n));
    count.textContent = fmt.format(list.length) + " itens";
    if (!list.length) { grid.replaceChildren(el("li.empty", "Nenhum item com esses filtros.")); return; }
    pagedList(grid, list, itemCard, 72);
  };
  search.addEventListener("input", debounce(() => { itemState.q = search.value; draw(); }));
  fill(root, 
    pageHead("Itens", "Loot, materiais e receitas", "Veja quem derruba cada item e abra no mapa os respawns para farmar."),
    el("div.toolbar",
      el("label.field.grow", el("span", "Buscar"), el("span.inputwrap", icon("search"), search)),
      el("label.field", el("span", "Categoria"), el("select.select", { onchange: (e) => { itemState.cat = e.target.value; draw(); } },
        el("option", { value: "" }, "Todas"), cats.map((c) => el("option", { value: c, selected: itemState.cat === c }, c)))),
      el("label.switch", el("input", { type: "checkbox", checked: itemState.drops, onchange: (e) => { itemState.drops = e.target.checked; draw(); } }),
        el("span", "Só itens de drop"))),
    count, grid);
  draw();
}

function itemCard(it) {
  const n = db.droppers.get(it.s)?.length ?? 0;
  return el("li", el("a.card.item-card", { href: "#/itens/" + it.s },
    el("span.card-art", sprite(it.i, "", "spr item lg")),
    el("strong.card-name", it.n, profBadges(it)),
    el("span.card-meta", n ? n + (n === 1 ? " Pokémon derruba" : " Pokémon derrubam") : it.c[0] ?? "Item")));
}

async function renderItemPage(root, slug) {
  const it = db.item.get(slug);
  const wiki = await loadWiki().catch(() => null);
  const full = wiki?.itemBySlug.get(slug);
  if (!it && !full) {
    fill(root, pageHead("Itens", "Item não encontrado"), el("a.btn", { href: "#/itens" }, "Voltar aos itens"));
    return;
  }
  const name = it?.n ?? full.name;
  const droppers = db.droppers.get(slug) ?? [];
  const mapped = droppers.filter(({ p }) => mapSourceOf(p));
  const sections = [];
  if (droppers.length) {
    sections.push(block("Quem derruba", el("ul.drop-grid", droppers.map(({ p, d }) => {
      const n = respawnsFor(p).length;
      return el("li", el("a.drop-card", { href: "#/pokedex/" + p.s },
        sprite(iconOf(p), "", "spr"),
        el("span.drop-main", el("strong", p.n), el("small", (n ? n + " respawns" : "sem respawn mapeado") + (amountLabel(d) !== "—" ? " · qtd. " + amountLabel(d) : ""))),
        el("span.chance", el("i", { style: { width: d.ch != null ? Math.max(4, Math.min(100, d.ch)) + "%" : d.rr ? "6%" : "0" } }), el("b", chanceLabel(d)))));
    }))));
  }
  if (full?.obtain?.length) sections.push(block("Como obter", el("ul.bullets", full.obtain.map((v) => el("li", v)))));
  if (full?.uses?.length) sections.push(block("Para que serve", el("ul.bullets", full.uses.map((v) => el("li", v)))));
  if (full?.createdByList?.length) {
    sections.push(block("Como fabricar", table(["Receita", "Profissão", "Rank", "Produz"], full.createdByList.map((r) => [
      el("a", { href: proHref(r.href) }, r.name), r.profession, r.rank ?? "—", r.quantity]))));
  }
  if (full?.recipes?.length) {
    sections.push(block("Usado em " + full.recipes.length + " receitas", table(["Receita", "Profissão", "Rank", "Qtd."], full.recipes.map((r) => [
      el("a", { href: proHref(r.href) }, r.name), r.profession, r.rank ?? "—", r.quantity]))));
  }
  fill(root, 
    el("section.dex-hero.item", { style: { "--c": "#23D8FF" } },
      el("div.dex-hero-art", sprite(it?.i ?? full?.sprite, name, "spr xxl item")),
      el("div.dex-hero-text",
        el("a.backlink", { href: "#/itens" }, icon("back"), "Itens"),
        el("span.dexno", (it?.c ?? full?.categories ?? []).join(" · ")),
        el("h1", name),
        profBadges(it) ? el("div.prof-line", profBadges(it), el("small", "usado em receitas de profissão")) : null,
        el("dl.facts",
          fact("Pokémon que derrubam", droppers.length || null),
          fact("Com respawn no mapa", mapped.length || null),
          fact("Venda ao NPC", full?.npc ? full.npc.npc + " · $" + fmt.format(full.npc.preco_dolares_pxg) : null)),
        el("div.actions",
          mapped.length ? el("a.btn.primary", { href: "#/mapa?i=" + slug }, icon("map"), "Ver onde farmar no mapa") : null,
          sourceLink(full?.wiki ?? wikiSearch + encodeURIComponent(name))))),
    el("div.dex-body", sections.length ? sections : el("p.note", "Ainda não há mais informações sobre este item.")));
  scrollTo({ top: 0 });
}

/** Converte links antigos (#profissoes/x/y) para as novas rotas. */
export function proHref(href) {
  return href?.startsWith("#profissoes") ? "#/" + href.slice(1) : href;
}
