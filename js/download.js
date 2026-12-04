// Página de download do mapa completo (minimap.otmm) com tutorial em capturas de tela do launcher.
import { el, icon, MINIMAP, fill } from "./util.js?v=22";

const STEPS = [
  { t: "Salve o arquivo e abra as Configurações", d: "Baixe o minimap.otmm e guarde-o numa pasta só para ele. Depois abra o launcher do jogo e clique na engrenagem, no canto superior direito.",
    img: "1-engrenagem", w: 754, h: 126, alt: "Launcher do PxG com a engrenagem de Configurações destacada no canto superior direito" },
  { t: "Entre em Backup", d: "Na janela Opções, clique em Backup, o último item do menu à esquerda.",
    img: "2-backup", w: 698, h: 566, alt: "Janela Opções do PxG com o menu Backup destacado no canto inferior esquerdo" },
  { t: "Copie o caminho da pasta", d: "Abra a pasta do mapa no Explorador de Arquivos, clique na barra de endereço e copie o caminho inteiro.",
    img: "3-caminho", w: 810, h: 92, alt: "Explorador de Arquivos com o caminho da pasta selecionado na barra de endereço" },
  { t: "Carregue o mapa", d: "Em Backup, fique na aba Carregar, cole o caminho em Caminho da pasta, marque Mapa e clique em Carregar.",
    img: "4-carregar", w: 603, h: 349, alt: "Janela Backup com a aba Carregar, o caminho da pasta, a opção Mapa marcada e o botão Carregar destacados" },
];

const FAQ = [
  ["Vou perder minhas marcações?", "O carregamento troca o minimapa atual do cliente pelo arquivo baixado. Para guardar o seu, use antes a aba Salvar na mesma janela de Backup; assim dá para voltar quando quiser."],
  ["Preciso fechar o jogo?", "Sim. Faça o carregamento pelo launcher com o cliente fechado. Ao abrir o jogo, o minimapa já aparece completo."],
  ["Carreguei e nada mudou. E agora?", "Confira três coisas: a opção Mapa estava marcada, o caminho colado é o da pasta (e não o do arquivo) e o arquivo se chama exatamente minimap.otmm. Depois feche e abra o cliente de novo."],
  ["O que vem no arquivo?", "O minimapa 100% explorado de Kanto, Johto e de todos os andares, do subsolo ao topo. É o mesmo mapa que você vê aqui na wiki."],
];

export function renderDownload(root) {
  fill(root,
    el("section.dl-hero",
      el("div.dl-copy",
        el("p.eyebrow", "Mapa full"),
        el("h1", "Mapa completo do PxG no seu cliente"),
        el("p.sub", "O minimapa 100% explorado, também chamado de mapa full ou auto-map. Carregue pelo launcher e veja o mundo inteiro no minimapa do jogo, sem precisar andar por cada canto."),
        el("div.dl-cta",
          el("a.btn.mm-btn", { href: MINIMAP.href, download: "minimap.otmm" }, icon("download"),
            el("span", "Baixar minimap.otmm", el("small", MINIMAP.size + " · Kanto, Johto e todos os andares"))),
          el("a.btn.ghost", { href: "#/mapa" }, icon("map"), "Ver no mapa da wiki"))),
      el("div.dl-art", { "aria-hidden": "true" }, el("span.dl-file", icon("map"), el("b", "minimap.otmm"), el("small", MINIMAP.size)))),
    el("section.dl-steps",
      el("h2", "Como instalar"),
      el("ol", STEPS.map((s, i) => el("li.dl-step",
        el("div.dl-step-text", el("b.dl-n", String(i + 1)), el("div", el("h3", s.t), el("p", s.d))),
        el("figure", el("img.dl-shot", { src: "/media/tutorial/" + s.img + ".webp", alt: s.alt, width: s.w, height: s.h, loading: "lazy", decoding: "async" }))))),
      el("p.dl-done", icon("star"), "Pronto. Entre no jogo e o mapa completo já aparece no minimapa.")),
    el("section.dl-faq",
      el("h2", "Perguntas frequentes"),
      FAQ.map(([q, a]) => el("details.panel", el("summary", q), el("p", a)))),
    el("p.foot-note", "Arquivo do minimapa publicado pelo ", el("a", { href: MINIMAP.credit, target: "_blank", rel: "noopener" }, "PxG Map"), "."));
}
