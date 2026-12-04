// Profissões e ferramentas (calculadoras, ganhos do dia, hunts do Nightmare World).
import { el, icon, fmt, keyOf, sprite, debounce, fill, minimapGuide } from "./util.js?v=22";
import { loadWiki } from "./store.js?v=22";

function head(eyebrow, title, sub) {
  return el("header.page-head", el("div", el("p.eyebrow", eyebrow), el("h1", title), sub ? el("p.sub", sub) : null));
}
function table(headers, rows) {
  return el("div.table-wrap", el("table",
    el("thead", el("tr", headers.map((h) => el("th", { scope: "col" }, h)))),
    el("tbody", rows.map((r) => el("tr", r.map((c) => el("td", c)))))));
}
function duration(s) {
  if (!Number.isFinite(s)) return "";
  return [[Math.floor(s / 86400), " d"], [Math.floor(s % 86400 / 3600), " h"], [Math.floor(s % 3600 / 60), " min"], [s % 60, " s"]]
    .filter(([v]) => v > 0).map(([v, u]) => v + u).join(" ") || "0 s";
}

/* ================================================================= Profissões */

export async function renderProfessions(root, id, recipeSlug) {
  fill(root, el("div.loading.page-loading", el("span.spinner"), "Carregando receitas…"));
  const wiki = await loadWiki();
  const profiles = wiki.professions;
  const p = profiles.find((x) => x.id === id) ?? profiles.find((x) => x.id === "adventurer") ?? profiles[0];
  const total = profiles.reduce((n, x) => n + x.recipes.length, 0);
  const RANKS = ["E", "D", "C", "B", "A", "S"];
  const ranks = RANKS.filter((k) => p.recipes.some((r) => r.rank === k));
  const linked = p.recipes.find((r) => r.slug === recipeSlug);
  const state = { q: "", rank: linked?.rank ?? ranks[0] ?? "", slug: recipeSlug, lots: 1 };

  const listNode = el("ul.recipe-list");
  const detail = el("article.recipe-detail.panel");
  const count = el("p.count");
  const search = el("input.input", { type: "search", placeholder: "Receita ou material (ex.: Iron Ore)", "aria-label": "Buscar receita" });

  function filtered() {
    const q = keyOf(state.q);
    return p.recipes.filter((r) => (ranks.length < 2 || r.rank === state.rank) && matches(r, q));
  }
  function matches(r, q) {
    return !q || keyOf(r.nome).includes(q) || r.materiais.some((m) => keyOf(m.nome).includes(q));
  }
  const tabs = ranks.length > 1 ? el("div.bench-tabs", { role: "tablist", "aria-label": "Nível da bancada" }) : null;
  function drawTabs() {
    if (!tabs) return;
    const q = keyOf(state.q);
    tabs.replaceChildren(...ranks.map((k) => {
      const n = p.recipes.filter((r) => r.rank === k && matches(r, q)).length;
      return el("button.bench-tab", {
        type: "button", role: "tab", "aria-selected": String(k === state.rank), dataset: { r: k },
        disabled: n === 0, title: "Bancada nível " + k,
        onclick: () => { state.rank = k; drawTabs(); drawList(); listNode.scrollTop = 0; },
      }, el("b", k), el("small", String(n)));
    }));
  }
  function drawList() {
    const rows = filtered();
    count.textContent = ranks.length > 1
      ? fmt.format(rows.length) + " receitas na bancada " + state.rank + " · " + fmt.format(p.recipes.length) + " no total"
      : fmt.format(rows.length) + " de " + fmt.format(p.recipes.length) + " receitas";
    if (!rows.some((r) => r.slug === state.slug)) state.slug = rows[0]?.slug;
    listNode.replaceChildren(...rows.slice(0, 400).map((r) => {
      const item = wiki.itemBySlug.get(r.resultSlug);
      return el("li", el("button.recipe-row", {
        type: "button", "aria-pressed": String(r.slug === state.slug),
        onclick: () => { state.slug = r.slug; history.replaceState(null, "", "#/profissoes/" + p.id + "/" + r.slug); drawList(); drawDetail(); },
      }, sprite(r.imagem_aplicacao ?? item?.sprite, "", "spr item sm"), el("span", r.nome), r.skill != null ? el("small.skill", "skill " + r.skill) : null));
    }));
    drawDetail();
  }
  function drawDetail() {
    const r = p.recipes.find((x) => x.slug === state.slug);
    if (!r) { fill(detail, el("p.note", "Nenhuma receita com esses filtros.")); return; }
    const item = wiki.itemBySlug.get(r.resultSlug);
    const lots = el("input.input.lots", { type: "number", min: "1", max: "999", value: String(state.lots), "aria-label": "Lotes" });
    lots.addEventListener("input", () => { state.lots = Math.max(1, Math.min(999, lots.valueAsNumber || 1)); drawMaterials(); });
    const mats = el("div");
    function drawMaterials() {
      mats.replaceChildren(
        el("p.total", "Produção total ", el("b", fmt.format(r.resultado * state.lots))),
        table(["Material", "Por lote", "Total"], r.materiais.map((m) => {
          const mi = wiki.itemBySlug.get(m.slug);
          return [el("a.mat", { href: "#/itens/" + m.slug }, sprite(mi?.sprite, "", "spr item sm"), m.nome),
            fmt.format(m.quantidade), el("b", fmt.format(m.quantidade * state.lots))];
        })));
    }
    drawMaterials();
    fill(detail, 
      el("div.recipe-head", sprite(r.imagem_aplicacao ?? item?.sprite, "", "spr item lg"),
        el("div", el("h2", r.nome), el("div.meta",
          r.rank ? el("span", "Rank ", el("b", r.rank)) : null,
          r.skill != null ? el("span", "Skill ", el("b", r.skill)) : null,
          r.tempo_segundos ? el("span", el("b", duration(r.tempo_segundos)), " por lote") : null,
          r.unico ? el("span.badge", "Único") : null))),
      el("label.field.inline", el("span", "Lotes"), lots),
      mats,
      r.especializacao ? el("p.note", "Especialização · " + r.especializacao) : null,
      r.workshops?.length ? el("p.note", "Estações · " + r.workshops.join(", ")) : null,
      item ? el("a.btn.sm", { href: "#/itens/" + r.resultSlug }, icon("bag"), "Ficha do item produzido") : null);
  }
  search.addEventListener("input", debounce(() => {
    state.q = search.value;
    const q = keyOf(state.q);
    // se a bancada atual não tem resultado, pula para a primeira que tem
    if (ranks.length > 1 && !p.recipes.some((r) => r.rank === state.rank && matches(r, q))) {
      state.rank = ranks.find((k) => p.recipes.some((r) => r.rank === k && matches(r, q))) ?? state.rank;
    }
    drawTabs(); drawList();
  }));

  const MAIN = [["engineer", "E"], ["professor", "P"], ["estilista", "S"], ["adventurer", "A"]];
  const others = profiles.filter((x) => !MAIN.some(([mid]) => mid === x.id));
  const otherRow = el("nav.other-profs", { "aria-label": "Outras profissões e workshops" },
    others.map((x) => el("a.pill", { href: "#/profissoes/" + x.id, "aria-current": String(x.id === p.id) }, x.name, el("small", x.recipes.length))));
  function profIcons(x) {
    const seen = new Set();
    const out = [];
    for (const r of [...x.recipes].reverse()) {
      const src = r.imagem_aplicacao ?? wiki.itemBySlug.get(r.resultSlug)?.sprite;
      if (!src || seen.has(src)) continue;
      seen.add(src); out.push(src);
      if (out.length === 3) break;
    }
    return el("span.prof-sprites", out.map((src) => sprite(src, "", "spr item")));
  }
  const cards = el("nav.prof-cards", { "aria-label": "Profissões" },
    MAIN.map(([mid, letter]) => {
      const x = profiles.find((y) => y.id === mid);
      if (!x) return null;
      return el("a.prof-card", { href: "#/profissoes/" + x.id, "aria-current": String(x.id === p.id), dataset: { p: letter } },
        el("span.prof-letter", letter), profIcons(x),
        el("strong", x.name), el("small", fmt.format(x.recipes.length) + " receitas · bancadas E → S"));
    }));

  const adv = p.id === "adventurer" && wiki.adventurer ? el("details.panel.adv",
    el("summary", "Ranks, mentor e ferramentas de Aventureiro"),
    el("div.adv-grid",
      el("div", el("p", "Mentor ", el("b", wiki.adventurer.mentor.nome), " · " + wiki.adventurer.mentor.local),
        table(["Rank", "Skill", "Nível mínimo"], wiki.adventurer.ranks.map((r) => [r.rank, r.skill_min + "–" + r.skill_max, r.nivel_min]))),
      el("div", table(["Item", "Como obter", "Uso"], wiki.adventurer.recursos_e_ferramentas.map((r) => [
        el("a", { href: "#/itens/" + r.item_slug }, r.item), r.como_obter, r.uso]))))) : null;

  fill(root, 
    head("Profissões", "Receitas e workshops", fmt.format(total) + " receitas do planejador oficial, com cálculo de materiais por lote."),
    cards, otherRow,
    adv,
    el("div.recipes",
      el("div.recipe-side.panel",
        el("div.toolbar.tight",
          el("span.inputwrap.grow", icon("search"), search),
        ),
        tabs ? el("p.bench-label", "Nível da bancada · comece pela E") : null, tabs,
        count, listNode),
      detail),
    el("p.foot-note", el("a", { href: p.source ?? "https://wiki.pokexgames.com/index.php/Craft_Profiss%C3%B5es", target: "_blank", rel: "noopener" }, "Fonte: planejador oficial de profissões")));
  drawTabs();
  drawList();
}

/* ================================================================= Ferramentas */

export async function renderTools(root) {
  fill(root, 
    head("Ferramentas", "Calculadoras e downloads", "Mapa completo para o cliente, experiência até o nível, boost, ganhos do dia e guias de hunts do Nightmare World."),
    el("section.panel.mm-card",
      el("div.mm-intro", el("p.eyebrow", "Mapa full"), el("h2", "Mapa completo para o cliente"),
        el("p", "Baixe o minimapa 100% explorado e veja o mundo inteiro no minimapa do jogo, sem precisar andar por cada canto.")),
      minimapGuide()),
    el("div.tool-grid", xpCard(), boostCard(), gainsCard()),
    nightmareCard());
}

function xpCard() {
  const out = el("output.result", "Carregando tabela de experiência…");
  const form = el("form.panel.tool",
    el("h2", "Experiência até o nível"),
    numField("Nível atual", "current", 20, 1, 600),
    numField("Nível desejado", "target", 50, 1, 600),
    numField("XP já ganho no nível atual", "progress", 0, 0),
    numField("XP por hora (opcional)", "rate", "", 1),
    out,
    el("a.src", { href: "https://wiki.pokexgames.com/index.php/Tabela_de_Experi%C3%AAncia", target: "_blank", rel: "noopener" }, "Tabela oficial", icon("external")));
  form.addEventListener("submit", (e) => e.preventDefault());
  loadWiki().then((wiki) => {
    const table = wiki.experience;
    const calc = () => {
      const { current, target, progress, rate } = form.elements;
      const a = current.valueAsNumber, b = target.valueAsNumber, got = progress.valueAsNumber || 0, h = rate.valueAsNumber;
      if (!form.checkValidity()) { out.textContent = "Informe níveis de 1 a 600."; return; }
      if (b < a) { out.textContent = "O nível desejado deve ser maior ou igual ao atual."; return; }
      const left = Math.max(0, table[b] - table[a] - got);
      out.replaceChildren(el("b", fmt.format(left)), " XP restantes", left > 0 && h > 0 ? el("span", " · cerca de " + fmt.format(left / h) + " h") : "");
    };
    form.addEventListener("input", calc);
    calc();
  }).catch(() => { out.textContent = "A tabela de experiência não carregou."; });
  return form;
}

function boostCard() {
  const out = el("output.result");
  const form = el("form.panel.tool",
    el("h2", "Boost +50 a +80"),
    numField("Boost atual", "current", 50, 50, 80),
    numField("Boost desejado", "target", 80, 50, 80),
    out,
    el("a.src", { href: "https://wiki.pokexgames.com/index.php/Calculadora_de_Boost", target: "_blank", rel: "noopener" }, "Calculadora oficial por Pokémon", icon("external")));
  const calc = () => {
    const a = form.elements.current.valueAsNumber, b = form.elements.target.valueAsNumber;
    if (!form.checkValidity() || b < a) { out.textContent = "Informe uma faixa crescente entre +50 e +80."; return; }
    const materia = Math.max(0, Math.min(b, 70) - a);
    const pink = Math.max(0, b - Math.max(a, 70));
    out.replaceChildren(el("b", materia), " Matérias ou Powered Boost Stones · ", el("b", pink), " Pink Star Pieces");
  };
  form.addEventListener("input", calc);
  form.addEventListener("submit", (e) => e.preventDefault());
  calc();
  return form;
}

function numField(label, name, value, min, max) {
  return el("label.field", el("span", label), el("input.input", { type: "number", name, value: String(value), min: String(min), max: max ? String(max) : null, step: "1", required: value !== "" }));
}

function gainsCard() {
  const key = "pxgwiki-ganhos-v1";
  let entries = [];
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(stored)) entries = stored.filter((e) => typeof e?.label === "string" && Number.isFinite(e.amount));
  } catch {}
  const today = new Date();
  const iso = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map((v) => String(v).padStart(2, "0")).join("-");
  const total = el("output.result");
  const list = el("ul.ledger");
  const form = el("form.panel.tool.gains",
    el("h2", "Ganhos do dia"),
    el("label.field", el("span", "Data"), el("input.input", { type: "date", name: "date", value: iso, required: true })),
    el("div.row2",
      el("label.field", el("span", "Descrição"), el("input.input", { name: "label", maxlength: "80", placeholder: "Saque da hunt", required: true })),
      el("label.field", el("span", "Tipo"), el("select.select", { name: "kind" }, el("option", { value: "income" }, "Ganho"), el("option", { value: "expense" }, "Gasto")))),
    el("div.row2",
      el("label.field", el("span", "Valor em K"), el("input.input", { type: "number", name: "amount", min: "0.01", step: "0.01", required: true })),
      el("button.btn.primary", { type: "submit" }, icon("plus"), "Adicionar")),
    total, list,
    el("p.note", "Os lançamentos ficam salvos só neste navegador."));
  const save = () => { try { localStorage.setItem(key, JSON.stringify(entries)); } catch {} };
  const draw = () => {
    const day = entries.filter((e) => e.date === form.elements.date.value);
    const sum = day.reduce((s, e) => s + (e.kind === "income" ? e.amount : -e.amount), 0);
    total.replaceChildren("Saldo ", el("b", { className: sum < 0 ? "neg" : "pos" }, fmt.format(sum) + " K"));
    list.replaceChildren(...(day.length ? day.map((e) => el("li",
      el("span", e.label), el("b", { className: e.kind === "income" ? "pos" : "neg" }, (e.kind === "income" ? "+" : "−") + fmt.format(e.amount) + " K"),
      el("button.icon-btn", { type: "button", "aria-label": "Remover " + e.label, onclick: () => { entries = entries.filter((x) => x !== e); save(); draw(); } }, icon("close"))))
      : [el("li.empty", "Nenhum lançamento nesta data.")]));
  };
  form.elements.date.addEventListener("change", draw);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    entries.push({ date: form.elements.date.value, label: form.elements.label.value.trim(), kind: form.elements.kind.value, amount: form.elements.amount.valueAsNumber });
    form.elements.label.value = ""; form.elements.amount.value = "";
    save(); draw(); form.elements.label.focus();
  });
  draw();
  return form;
}

function nightmareCard() {
  const out = el("div");
  const input = el("input.input", { type: "search", placeholder: "Pokémon ou resistência (ex.: Grimer, Cinnabar)", "aria-label": "Buscar hunt" });
  const card = el("section.panel.nightmare", el("h2", "Hunts do Nightmare World"), el("span.inputwrap", icon("search"), input), out);
  loadWiki().then((wiki) => {
    const guides = wiki.nightmareHunts ?? [];
    const draw = () => {
      const q = keyOf(input.value);
      const rows = guides.filter((g) => keyOf([g.name, ...g.cities].join(" ")).includes(q));
      out.replaceChildren(el("p.count", rows.length + " guias"), table(["Hunt", "Resistência", "Dificuldade"], rows.map((g) => [
        el("a", { href: g.source, target: "_blank", rel: "noopener" }, g.name), g.cities.join(", "), el("span.diff", { dataset: { d: keyOf(g.difficulty) } }, g.difficulty)])));
    };
    input.addEventListener("input", debounce(draw));
    draw();
  });
  return card;
}
