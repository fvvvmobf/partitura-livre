/* Página inicial: temas, busca, filtros, favoritas e recentes. */
window.Lista = (function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const { simples, NIVEIS } = Catalogo;
  const NOMES_TEMAS = new Map(TEMAS.map(t => [t.id, t.nome])), POR_VEZ = 40;
  const VAZIO = { q: "", tema: "", instrumento: "", nivel: "", compositor: "", ordem: "", ver: "" };
  const ASTRO = "M12 3.200l2.700 5.500 6 .9-4.350 4.250 1 6L12 17l-5.350 2.850 1-6L3.300 9.600l6-.9Z";
  let pecas = [], buscar = () => null, estado = { ...VAZIO }, mostradas = POR_VEZ, relogioEndereco = 0;

  function criar(nome, conteudo, classe) {
    const e = document.createElement(nome);
    if (conteudo) e.textContent = conteudo;
    if (classe) e.className = classe;
    return e;
  }
  function desenho(traco, classe) {
    const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", classe || "traco");
    p.setAttribute("d", traco); s.append(p); return s;
  }
  const quantas = n => n === 1 ? "1 peça" : n.toLocaleString("pt-BR") + " peças";
  const tempo = s => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

  /* ---------- guardado só neste navegador; sem permissão, vale só até fechar a página ---------- */
  const memoria = {};
  function ler(nome) {
    try { const v = JSON.parse(localStorage.getItem("partitura-" + nome)); if (Array.isArray(v)) return v.filter(x => typeof x === "string"); } catch { /* bloqueado ou estragado */ }
    return memoria[nome] || [];
  }
  function guardar(nome, v) {
    memoria[nome] = v;
    try { localStorage.setItem("partitura-" + nome, JSON.stringify(v)); } catch { /* bloqueado ou cheio */ }
  }
  const favorita = id => ler("favoritas").includes(id);
  function alternarFavorita(id) {
    const f = ler("favoritas"), tinha = f.includes(id);
    guardar("favoritas", tinha ? f.filter(x => x !== id) : [id, ...f].slice(0, 1000));
    return !tinha;
  }
  function tocou(id) { guardar("recentes", [id, ...ler("recentes").filter(x => x !== id)].slice(0, 30)); }
  function pintarEstrela(b, ligada, titulo) {
    b.setAttribute("aria-pressed", String(ligada));
    b.setAttribute("aria-label", titulo ? "Favorita: " + titulo : "Favorita");
    b.title = ligada ? "Tirar das favoritas" : "Guardar nas favoritas";
  }

  /* ---------- endereço ---------- */
  function endereco(e) {
    const p = new URLSearchParams();
    for (const k of ["tema", "instrumento", "nivel", "compositor", "ver", "ordem", "q"]) if (e[k]) p.set(k, k === "instrumento" ? simples(e[k]) : e[k]);
    const s = p.toString(); return s ? "#" + s : "";
  }
  function doEndereco(hash) {
    let p; try { p = new URLSearchParams(hash.replace(/^#/, "")); } catch { p = new URLSearchParams(); }
    const e = { ...VAZIO }, vale = (k, ok) => { const v = p.get(k) || ""; if (v && ok(v)) e[k] = v; };
    vale("tema", v => NOMES_TEMAS.has(v)); vale("nivel", v => !!NIVEIS[v]); vale("ver", v => ["favoritas", "recentes"].includes(v));
    vale("ordem", v => ["titulo", "compositor", "nivel", "duracao"].includes(v)); vale("compositor", v => pecas.some(x => x.compositor === v));
    e.instrumento = pecas.flatMap(x => x.instrumentos).find(i => simples(i) === simples(p.get("instrumento"))) || "";
    e.q = (p.get("q") || "").slice(0, 100);
    return e;
  }
  function mudar(novo) {
    estado = { ...estado, ...novo }; mostradas = POR_VEZ; desenhar();
    clearTimeout(relogioEndereco);
    relogioEndereco = setTimeout(gravarEndereco, 250); // não a cada letra
  }
  function gravarEndereco() {
    clearTimeout(relogioEndereco); relogioEndereco = 0;
    try { history.replaceState(null, "", endereco(estado) || location.pathname + location.search); } catch { /* sem permissão */ }
  }

  /* ---------- filtro ---------- */
  function filtrar(e) {
    const achados = buscar(e.q);
    const ids = e.ver ? new Set(ler(e.ver)) : null;
    const r = pecas.filter(p => (!achados || achados.has(p)) && (!e.tema || p.temas.includes(e.tema)) && (!e.instrumento || p.instrumentos.includes(e.instrumento)) &&
      (!e.nivel || p.nivel === +e.nivel) && (!e.compositor || p.compositor === e.compositor) && (!ids || ids.has(p.id)));
    // A lista de peças já vem por título; a ordenação do navegador mantém os empates nessa ordem.
    if (e.ordem === "titulo") return r;
    if (e.ordem === "compositor") r.sort((a, b) => !a.compositor - !b.compositor || a.compositor.localeCompare(b.compositor, "pt-BR"));
    else if (e.ordem === "nivel") r.sort((a, b) => (a.nivel || 9) - (b.nivel || 9));
    else if (e.ordem === "duracao") r.sort((a, b) => (a.duracao || 1e9) - (b.duracao || 1e9));
    else if (achados) r.sort((a, b) => achados.get(b) - achados.get(a));
    else if (e.ver === "recentes") { const o = ler("recentes"); r.sort((a, b) => o.indexOf(a.id) - o.indexOf(b.id)); }
    else r.sort((a, b) => lugar(a) - lugar(b));
    return r;
  }
  const FAMA = new Map((window.DESTAQUES || []).map((id, i) => [id, i])), lugar = p => FAMA.has(p.id) ? FAMA.get(p.id) : 1e6;
  function emUso() {
    const l = [];
    if (estado.q.trim()) l.push(["q", "Busca: " + estado.q.trim(), "a busca"]);
    if (estado.tema) l.push(["tema", NOMES_TEMAS.get(estado.tema), "o tema " + NOMES_TEMAS.get(estado.tema)]);
    if (estado.instrumento) l.push(["instrumento", estado.instrumento, "o instrumento " + estado.instrumento]);
    if (estado.nivel) l.push(["nivel", NIVEIS[estado.nivel], "o nível " + NIVEIS[estado.nivel]]);
    if (estado.compositor) l.push(["compositor", estado.compositor, "o compositor " + estado.compositor]);
    if (estado.ver) l.push(["ver", estado.ver === "favoritas" ? "Favoritas" : "Tocadas recentemente", estado.ver === "favoritas" ? "a lista de favoritas" : "a lista de recentes"]);
    return l;
  }

  /* ---------- tela ---------- */
  function desenhar() {
    if ($("busca").value !== estado.q) $("busca").value = estado.q;
    $("nivel").value = estado.nivel; $("ordem").value = estado.ordem;
    $("ordem").options[0].textContent = estado.q.trim() ? "Mais parecidas" : estado.ver === "recentes" ? "Mais recentes" : "Mais conhecidas";
    for (const b of $("filtros").children) b.setAttribute("aria-pressed", String(b.dataset.valor === estado.instrumento));
    for (const a of $("lista-temas").querySelectorAll("a")) {
      const t = a.dataset.tema;
      a.href = endereco({ ...estado, tema: t }) || "#";
      if (t === estado.tema) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    }
    if (estado.tema && [...$("lista-temas").children].findIndex(li => li.firstChild.dataset.tema === estado.tema) > 7) abrirTemas(true);
    desenharCompositores(); desenharColecoes();
    const usados = emUso();
    $("ativos").hidden = !usados.length;
    $("ativos").replaceChildren(...usados.map(([k, nome, falado]) => {
      const b = criar("button", nome, "botao"), x = criar("span", "×");
      x.setAttribute("aria-hidden", "true"); b.type = "button"; b.append(x); b.setAttribute("aria-label", "Tirar " + falado);
      b.onclick = () => { mudar({ [k]: "" }); ($("ativos").querySelector("button") || $("busca")).focus(); };
      return b;
    }));
    if (usados.length > 1) {
      const b = criar("button", "Limpar tudo", "ligacao"); b.type = "button";
      b.onclick = () => { mudar({ ...VAZIO, ordem: estado.ordem }); $("busca").focus(); }; $("ativos").append(b);
    }
    const n = ["nivel", "compositor", "ordem"].filter(k => estado[k]).length;
    $("abrir-filtros").textContent = n ? "Filtros (" + n + " em uso)" : "Filtros";
    listar();
  }
  function desenharCompositores() {
    const conta = new Map();
    for (const p of filtrar({ ...estado, compositor: "", ordem: "titulo" })) if (p.compositor) conta.set(p.compositor, (conta.get(p.compositor) || 0) + 1);
    if (estado.compositor && !conta.has(estado.compositor)) conta.set(estado.compositor, 0);
    const opcao = (v, t) => { const o = criar("option", t); o.value = v; return o; };
    $("compositor").replaceChildren(opcao("", "Todos"), ...[...conta].sort((a, b) => a[0].localeCompare(b[0], "pt-BR")).map(([c, n]) => opcao(c, c + " (" + n + ")")));
    $("compositor").value = estado.compositor;
  }
  function desenharColecoes() {
    const existe = new Set(pecas.map(p => p.id));
    const l = [["favoritas", "Favoritas"], ["recentes", "Tocadas recentemente"]].map(([k, nome]) => [k, nome, ler(k).filter(id => existe.has(id)).length]).filter(x => x[2] || estado.ver === x[0]);
    $("colecoes").hidden = !l.length;
    $("colecoes").replaceChildren(...l.map(([k, nome, n]) => {
      const b = criar("button", nome + " (" + n + ")", "botao"); b.type = "button"; b.setAttribute("aria-pressed", String(estado.ver === k));
      b.onclick = () => { mudar({ ver: estado.ver === k ? "" : k }); [...$("colecoes").children].find(x => x.textContent.startsWith(nome))?.focus(); };
      return b;
    }));
  }
  function linha(p) {
    const li = criar("li"), a = criar("a"), quem = criar("div"), b = criar("button", "", "estrela");
    a.href = "#peca=" + encodeURIComponent(p.id);
    quem.append(criar("strong", p.titulo), criar("span", p.compositor));
    a.append(quem, criar("span", [p.instrumentos.join(", "), NIVEIS[p.nivel], p.duracao ? tempo(p.duracao) : ""].filter(Boolean).join(", "), "extra"));
    b.type = "button"; b.append(desenho(ASTRO, "traco astro")); pintarEstrela(b, favorita(p.id), p.titulo);
    b.onclick = () => { pintarEstrela(b, alternarFavorita(p.id), p.titulo); desenharColecoes(); };
    li.append(a, b); return li;
  }
  let achadas = [];
  function listar() {
    achadas = filtrar(estado);
    $("contagem").textContent = achadas.length ? quantas(achadas.length) : "Nenhuma peça encontrada.";
    $("lista").replaceChildren(...achadas.slice(0, mostradas).map(linha));
    botaoMais(); sugerir();
  }
  function botaoMais() { const falta = achadas.length - mostradas; $("mais").hidden = falta <= 0; $("mais").textContent = "Mostrar mais (" + (falta > 0 ? falta : 0) + ")"; }
  function sugerir() {
    const s = $("sugestoes"); s.replaceChildren(); s.hidden = !!achadas.length;
    if (achadas.length || !pecas.length) { s.hidden = true; return; }
    const usados = emUso(), saidas = usados.map(([k, , falado]) => [k, falado, filtrar({ ...estado, [k]: "" }).length]).filter(x => x[2]).sort((a, b) => a[2] - b[2]);
    if (usados.length > 1) for (const [k, falado, n] of saidas) {
      const b = criar("button", "Tirar " + falado + " (" + quantas(n) + ")", "botao"); b.type = "button";
      b.onclick = () => { mudar({ [k]: "" }); $("busca").focus(); }; s.append(b);
    }
    const dica = usados.length > 1 && saidas.length ? "Tente com menos filtros:" : estado.ver && usados.length === 1 ? "Esta lista ainda está vazia." : "Tente só o nome do compositor ou uma palavra do título.";
    s.prepend(criar("p", dica));
    const t = criar("button", "Ver todas as peças", "botao"); t.type = "button"; t.onclick = () => { mudar({ ...VAZIO }); $("busca").focus(); }; s.append(t);
  }
  function abrirTemas(sim) {
    $("temas").classList.toggle("aberto", sim); $("mais-temas").setAttribute("aria-expanded", String(sim));
    $("mais-temas").textContent = sim ? "Mostrar menos temas" : "Mostrar todos os temas";
  }

  function iniciar(lista) {
    pecas = lista; buscar = Catalogo.criarBusca(pecas);
    const ordem = ["Piano", "Violino", "Violão"], posicao = n => ordem.includes(n) ? ordem.indexOf(n) : 9;
    const nomes = [...new Set(pecas.flatMap(p => p.instrumentos))].sort((a, b) => posicao(a) - posicao(b) || a.localeCompare(b, "pt-BR"));
    $("filtros").replaceChildren(...["", ...nomes].map(n => {
      const b = criar("button", n || "Todos", "botao"); b.type = "button"; b.dataset.valor = n; b.onclick = () => mudar({ instrumento: n }); return b;
    }));
    const conta = new Map(); for (const p of pecas) for (const t of p.temas) conta.set(t, (conta.get(t) || 0) + 1);
    const cheios = TEMAS.filter(t => conta.get(t.id));
    $("temas").hidden = !cheios.length;
    $("mais-temas").hidden = cheios.length < 8;
    $("lista-temas").replaceChildren(...[{ id: "", nome: "Todas", traco: TRACO_TODAS }, ...cheios].map(t => {
      const li = criar("li"), a = criar("a"); a.dataset.tema = t.id;
      a.append(desenho(t.traco), criar("span", t.nome), criar("span", quantas(t.id ? conta.get(t.id) : pecas.length), "quantas")); li.append(a); return li;
    }));
  }
  $("busca").oninput = () => mudar({ q: $("busca").value });
  $("busca").onkeydown = e => { if (e.key === "Enter") $("busca").blur(); };
  for (const k of ["nivel", "compositor", "ordem"]) $(k).onchange = () => mudar({ [k]: $(k).value });
  $("mais").onclick = () => {
    const antes = mostradas; mostradas += POR_VEZ;
    $("lista").append(...achadas.slice(antes, mostradas).map(linha)); botaoMais();
    $("lista").children[antes]?.querySelector("a").focus({ preventScroll: true });
  };
  $("abrir-filtros").onclick = () => { const s = $("mais-filtros").classList.toggle("aberto"); $("abrir-filtros").setAttribute("aria-expanded", String(s)); };
  $("mais-temas").onclick = () => abrirTemas($("mais-temas").getAttribute("aria-expanded") !== "true");

  return {
    iniciar, desenho, ASTRO, pintarEstrela, favorita, alternarFavorita, tocou, tempo, gravarEndereco,
    get endereco() { return endereco(estado); }, get pendente() { return !!relogioEndereco; },
    abrir(hash) { const e = doEndereco(hash); if (endereco(e) !== endereco(estado)) mostradas = POR_VEZ; estado = e; desenhar(); }
  };
})();
