// Dados do atlas (leve) e da wiki (completo, sob demanda).
import { chanceRank } from "./util.js?v=22";

const VERSION = "22";
let atlasPromise;
let wikiPromise;

export const db = {
  pokemon: [], items: [], respawns: [], orbs: [], refs: [],
  poke: new Map(), item: new Map(),
  respawnsOf: new Map(),   // slug -> [respawn]
  droppers: new Map(),     // itemSlug -> [{p, d}]
  respawnPokemon: [],      // Pokémon com respawn, ordenados
  evoOf: new Map(),        // slug -> [[slug, nível], ...] cadeia evolutiva
  farmers: new Map(),      // itemSlug -> [{p, d}] só Pokémon que dropam E têm respawn no mapa
};

export function loadAtlas() {
  atlasPromise ??= fetch("/data/atlas.json?v=" + VERSION).then((r) => {
    if (!r.ok) throw new Error("Falha ao carregar o atlas");
    return r.json();
  }).then((data) => {
    Object.assign(db, { pokemon: data.pokemon, items: data.items, respawns: data.respawns, orbs: data.orbs, refs: data.refs });
    for (const p of data.pokemon) db.poke.set(p.s, p);
    for (const i of data.items) db.item.set(i.s, i);
    for (const r of data.respawns) {
      if (!db.respawnsOf.has(r.p)) db.respawnsOf.set(r.p, []);
      db.respawnsOf.get(r.p).push(r);
    }
    for (const p of data.pokemon) {
      for (const d of p.d ?? []) {
        if (!db.droppers.has(d.i)) db.droppers.set(d.i, []);
        db.droppers.get(d.i).push({ p, d });
      }
    }
    for (const list of db.droppers.values()) {
      list.sort((a, b) => Number(!!mapSourceOf(b.p)) - Number(!!mapSourceOf(a.p)) || chanceRank(b.d) - chanceRank(a.d) || a.p.n.localeCompare(b.p.n));
    }
    for (const [slug, list] of db.droppers) {
      const f = list.filter(({ p }) => mapSourceOf(p));
      if (f.length) db.farmers.set(slug, f);
    }
    for (const chain of data.evo ?? []) for (const [s] of chain) db.evoOf.set(s, chain);
    db.respawnPokemon = data.pokemon.filter((p) => p.r).sort((a, b) => (a.no ?? 9999) - (b.no ?? 9999) || a.n.localeCompare(b.n));
    return db;
  });
  return atlasPromise;
}

/** Catálogo completo da wiki (efetividades, golpes, receitas...). Carregado sob demanda. */
export function loadWiki() {
  wikiPromise ??= fetch("/wiki-data.json?v=22").then((r) => {
    if (!r.ok) throw new Error("Falha ao carregar a wiki");
    return r.json();
  }).then((data) => {
    data.pokeBySlug = new Map(data.pokemon.map((p) => [p.slug, p]));
    data.itemBySlug = new Map(data.items.map((i) => [i.slug, i]));
    return data;
  });
  return wikiPromise;
}

/** Respawns são sempre da forma exata: nada é herdado da forma base. */
export function mapSourceOf(p) {
  if (!p) return null;
  return db.respawnsOf.has(p.s) ? { slug: p.s, inherited: false } : null;
}

export function respawnsFor(p) {
  const src = mapSourceOf(p);
  return src ? db.respawnsOf.get(src.slug) : [];
}

export function iconOf(p) {
  return p?.ic ?? p?.sp ?? null;
}
