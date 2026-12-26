(function () {
  "use strict";
  const TITULO = document.title;
  const $ = id => document.getElementById(id);
  const aqui = new URL(".", location.href).href;
  const LIB = aqui + "lib/alphatab-1.9.0/";
  const TESTE = new URLSearchParams(location.search).has("teste");
  const BASE = new URL(TESTE ? "teste/" : CONFIG.baseAcervo, aqui).href;
  const TOCAVEIS = ["gp", "gp5", "gp4", "gp3", "gpx", "musicxml", "mxl", "xml"]; // ordem de preferência
  const NOMES = { gp: "Guitar Pro", gp3: "Guitar Pro 3", gp4: "Guitar Pro 4", gp5: "Guitar Pro 5", gpx: "Guitar Pro 6", musicxml: "MusicXML", mxl: "MusicXML compactado", xml: "MusicXML", mid: "MIDI", midi: "MIDI", pdf: "PDF", ly: "LilyPond", mei: "MEI", krn: "Humdrum" };
  const LIMITE = 20 * 1024 * 1024;

  let pecas = [], api = null, vez = 0, pedido = null;
  let bytesAtuais = null, arquivoAtual = null, pronto = false, arrastando = false, rolagemLista = 0;
  let vozes = null, vozEscolhida = "", modoVoz = "destacar";
  let escolhas = [], canais = [], trocaVez = 0, carregadosNoTocador = new Set(), trocando = false, aoCarregarNotas = null, pecaAtual = null, contada = false;

  // A biblioteca que desenha e toca é grande. Ela vem depois da lista, para a página abrir rápido.
  let biblioteca = null;
  function pegarBiblioteca() {
    if (!biblioteca) biblioteca = new Promise((ok, falha) => {
      const e = document.createElement("script");
      e.src = LIB + "alphaTab.min.js"; e.onload = ok;
      e.onerror = () => { biblioteca = null; e.remove(); falha(new Error("A biblioteca não carregou")); };
      document.head.append(e);
    });
    return biblioteca;
  }

  /* ---------- utilidades ---------- */
  const { texto, simples, NIVEIS } = Catalogo;
  const relogio = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  function criar(nome, conteudo, classe) {
    const e = document.createElement(nome);
    if (conteudo) e.textContent = conteudo;
    if (classe) e.className = classe;
    return e;
  }
  // Só aceita links da web.
  function linkSeguro(v) {
    try { const u = new URL(texto(v)); return u.protocol === "https:" || u.protocol === "http:" ? u.href : null; } catch { return null; }
  }
  // Só aceita arquivos que ficam dentro da pasta do acervo.
  function caminhoSeguro(v) {
    try { const u = new URL(texto(v), BASE); return u.href.startsWith(BASE) && !u.search && !u.hash ? u.href : null; } catch { return null; }
  }
  function avisar(msg, erro) {
    const e = $("estado");
    e.hidden = !msg; e.textContent = msg || "";
    e.classList.toggle("erro", !!erro);
  }

  /* ---------- catálogo ---------- */
  const RETIRADAS = new Set(Array.isArray(CONFIG.retiradas) ? CONFIG.retiradas.concat(Object.keys(CONFIG.trocadas || {})).map(String) : []);
  async function pegarJson(caminho) {
    const r = await fetch(new URL(caminho, BASE), { cache: "no-cache" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }
  const temas = new Map(TEMAS.map(t => [t.id, t.nome]));
  const normal = (p, i) => Catalogo.normalizar(p, i, caminhoSeguro, linkSeguro, temas);
  let leve = false;
  const fichas = new Map(); // detalhes já baixados
  async function completar(p) {
    if (!p.bruto) return p;
    const n = Number(p.bruto.ficha);
    if (!Number.isInteger(n) || n < 0) return p;
    if (!fichas.has(n)) fichas.set(n, await pegarJson(new URL("ficha-" + n + ".json", new URL(CONFIG.lista, aqui))));
    const f = fichas.get(n), d = f && Object.hasOwn(f, p.id) ? f[p.id] : null;
    if (!d) return p;
    const inteira = normal({ ...p.bruto, ...d, id: p.id }, 0);
    return Object.assign(p, inteira, { bruto: null });
  }
  async function carregarCatalogo() {
    $("contagem").textContent = "Carregando a lista de peças...";
    try {
      let j = null; leve = false;
      if (CONFIG.lista && !TESTE) try { j = await pegarJson(new URL(CONFIG.lista, aqui)); leve = true; } catch (e) { console.warn("Lista leve:", e.message); }
      if (!leve) j = await pegarJson(TESTE ? "catalogo.json" : CONFIG.catalogo);
      const extras = Object.create(null);
      for (const e of TESTE ? [] : CONFIG.extras || []) {
        try { const x = await pegarJson(e); for (const id of Object.keys(x || {})) extras[id] = { ...extras[id], ...x[id] }; }
        catch (erro) { console.warn("Dados extras:", e, erro.message); }
      }
      const vistas = new Set();
      pecas = (Array.isArray(j) ? j : j && j.pecas || []).map((p, i) => {
        const x = p && extras[p.id], q = x ? { ...p, ...x, id: p.id, titulo: p.titulo } : p;
        const n = normal(q, i); if (n && leve) n.bruto = q; return n;
      }).filter(p => p && !RETIRADAS.has(p.id) && !vistas.has(p.id) && vistas.add(p.id));
      const ordem = new Intl.Collator("pt-BR", { numeric: true });
      pecas.sort((a, b) => ordem.compare(a.titulo, b.titulo));
      Lista.iniciar(pecas);
    } catch (e) {
      console.warn("Catálogo:", e.message);
      $("contagem").textContent = "Não foi possível carregar a lista de peças. Confira a internet e recarregue a página. Você ainda pode abrir um arquivo seu.";
      return false;
    }
    return true;
  }
  const autor = p => p.compositor + (p.compositor && /^\d{3,4}$/.test(p.morte) ? " (morte em " + p.morte + ")" : "");

  /* ---------- tela da peça ---------- */
  function mostrarTela(peca) {
    if (peca && $("tela-peca").hidden) rolagemLista = scrollY;
    $("tela-lista").hidden = peca; $("tela-peca").hidden = !peca;
    scrollTo(0, peca ? 0 : rolagemLista);
  }
  function limpar() {
    vez++; pronto = false; bytesAtuais = arquivoAtual = null;
    if (pedido) { pedido.abort(); pedido = null; }
    if (api) { api.destroy(); api = null; }
    TelaAcesa.mudar(false);
    trocaVez++; trocando = false; aoCarregarNotas = null; pecaAtual = null; contada = false; vozes = null; vozEscolhida = ""; modoVoz = "destacar"; escolhas = []; canais = []; carregadosNoTocador = new Set();
    $("partitura").replaceChildren(); $("parte").replaceChildren(); $("sons-partes").replaceChildren();
    for (const id of ["folha", "barra", "ficha", "nota-tab", "nota-andamento", "linha-parte", "sons", "sons-aviso", "sons-original", "acoes", "link-manual"]) $(id).hidden = true;
    for (const id of ["tocar", "parar", "posicao"]) $(id).disabled = true;
    $("tocar").textContent = "Tocar"; $("posicao").value = 0; $("tempo").textContent = "0:00 / 0:00";
    $("velocidade").value = 100; $("velocidade-valor").textContent = "100%";
    $("repetir").checked = $("metronomo").checked = false;
    avisar("");
  }
  function cabecalho(titulo, dados) {
    $("peca-titulo").textContent = titulo; $("peca-dados").textContent = dados;
    document.title = titulo + " | Partitura Livre";
    $("peca-titulo").focus({ preventScroll: true });
  }
  function ficha(p) {
    const dl = $("ficha-dados"); dl.replaceChildren();
    const linha = (nome, valor) => { if (!valor) return; const dd = criar("dd"); dd.append(valor); dl.append(criar("dt", nome), dd); };
    linha("Compositor", autor(p));
    if (p.apelidos.length) linha("Também conhecida como", p.apelidos.join(", "));
    linha("Tom", p.tom);
    if (p.nivel) linha(p.estimado ? "Nível estimado" : "Nível", NIVEIS[p.nivel]);
    if (p.duracao) linha("Duração", Lista.tempo(p.duracao));
    linha("Crédito", textoComLinks(p.credito));
    linha("Licença", textoComLinks([p.licenca || (p.licencaTexto ? "" : "Não informada"), p.licencaTexto].filter(Boolean).join(". ")));
    if (p.prova) linha("Prova da licença", ligar(p.prova));
    if (p.fonte) linha("Fonte", ligar(p.fonte)); else linha("Fonte", "Não informada");
    linha("Observações", p.obs);
    ligarAviso($("avisar-peca"), [p.titulo, p.compositor, linkDaPeca(p)].filter(Boolean).join("\n"));
    $("baixar").replaceChildren(...p.arquivos.map(a => {
      const b = criar("button", "Baixar " + (NOMES[a.ext] || a.ext.toUpperCase()), "botao");
      b.type = "button"; b.onclick = () => baixar(a, b); return b;
    }));
    $("ficha").hidden = false;
  }
  function linkDaPeca(p) { return (linkSeguro(CONFIG.enderecoPublico) || location.href).split("#")[0] + "#peca=" + encodeURIComponent(p.id); }
  function acoes(p) {
    const f = $("favorita");
    const pintar = sim => { f.replaceChildren(Lista.desenho(Lista.ASTRO, "traco astro"), "Favorita"); f.setAttribute("aria-pressed", String(sim)); };
    pintar(Lista.favorita(p.id)); f.onclick = () => pintar(Lista.alternarFavorita(p.id));
    const c = $("copiar"), m = $("link-manual"), url = linkDaPeca(p); c.textContent = "Copiar link";
    c.onclick = async () => {
      let deu = false;
      try { await navigator.clipboard.writeText(url); deu = true; } catch { /* tenta de outro jeito */ }
      if (!deu) { m.hidden = false; m.value = url; m.focus(); m.select(); try { deu = document.execCommand("copy"); } catch { /* fica o campo para copiar */ } if (deu) { m.hidden = true; c.focus(); } }
      c.textContent = deu ? "Link copiado" : "Copie o link ao lado";
      setTimeout(() => { c.textContent = "Copiar link"; }, 4000);
    };
    $("acoes").hidden = false;
  }
  // Alguns créditos obrigatórios pedem o link da fonte no meio do texto.
  function textoComLinks(texto) {
    if (!texto) return null;
    const s = criar("span"); let fim = 0;
    for (const m of texto.matchAll(/https?:\/\/[^\s<>()"]+?(?=[.,;)]*(?:\s|$))/g)) {
      const a = criar("a", m[0]); a.href = m[0]; a.target = "_blank"; a.rel = "noopener noreferrer";
      s.append(texto.slice(fim, m.index), a); fim = m.index + m[0].length;
    }
    s.append(texto.slice(fim)); return s;
  }
  function ligar(url) {
    const a = criar("a", new URL(linkSeguro(url)).hostname.replace(/^www\./, ""));
    a.href = linkSeguro(url); a.target = "_blank"; a.rel = "noopener noreferrer"; return a;
  }
  async function baixar(a, botao) {
    const antes = botao.textContent;
    try {
      botao.disabled = true; botao.textContent = "Baixando...";
      const dados = arquivoAtual === a && bytesAtuais ? bytesAtuais : await buscar(a.url);
      const l = document.createElement("a");
      l.href = URL.createObjectURL(new Blob([dados], { type: "application/octet-stream" }));
      l.download = a.nome; l.click();
      setTimeout(() => URL.revokeObjectURL(l.href), 30000);
      botao.textContent = antes;
    } catch { botao.textContent = "Não deu certo. Tentar de novo"; }
    botao.disabled = false;
  }
  async function buscar(url, signal) {
    const r = await fetch(url, { signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return new Uint8Array(await r.arrayBuffer());
  }

  async function abrirPeca(p) {
    limpar(); mostrarTela(true);
    cabecalho(p.titulo, [p.compositor, p.instrumentos.join(", "), p.nivel ? "nível " + (p.estimado ? "estimado " : "") + NIVEIS[p.nivel].toLowerCase() : "", p.duracao ? Lista.tempo(p.duracao) : ""].filter(Boolean).join(", "));
    acoes(p); pecaAtual = p;
    const minha = vez;
    if (p.bruto) {
      avisar("Carregando a partitura...");
      try { await completar(p); } catch (e) {
        if (minha !== vez) return;
        console.warn("Ficha:", e.message); avisar("Não foi possível carregar os dados desta peça. Confira a internet e tente de novo.", true); return;
      }
      if (minha !== vez) return;
    }
    ficha(p);
    const a = TOCAVEIS.map(e => p.arquivos.find(x => x.ext === e)).find(Boolean);
    if (!a) { avisar(p.arquivos.length ? "Esta peça não tem um arquivo que o tocador consiga abrir. Você pode baixar o arquivo abaixo." : "Esta peça está sem arquivo no momento.", true); return; }
    avisar("Carregando a partitura...");
    pedido = new AbortController();
    let dados;
    try { [dados] = await Promise.all([buscar(a.url, pedido.signal), pegarBiblioteca()]); }
    catch (e) {
      if (minha !== vez) return;
      console.warn("Arquivo:", e.message);
      avisar("Não foi possível baixar esta partitura. Confira a internet e tente de novo.", true); return;
    }
    if (minha !== vez) return;
    const xml = await Arrumar.lerXml(dados);
    if (minha !== vez) return;
    bytesAtuais = dados; arquivoAtual = a;
    desenhar(dados, p, xml);
  }
  async function abrirProprio(f) {
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    limpar(); mostrarTela(true); cabecalho(f.name, "Arquivo do seu aparelho");
    const minha = vez;
    if (f.size > LIMITE) { avisar("Este arquivo passa de 20 MB. Escolha um arquivo menor.", true); return; }
    avisar("Abrindo o arquivo...");
    try {
      const dados = new Uint8Array(await f.arrayBuffer());
      await pegarBiblioteca();
      const xml = await Arrumar.lerXml(dados);
      if (minha === vez) desenhar(dados, null, xml);
    } catch { if (minha === vez) avisar("Não foi possível ler este arquivo.", true); }
  }

  /* ---------- partitura e som ---------- */
  const quais = (score, l) => { const n = [...new Set(l)].map(i => score.masterBars[i].barNumberText || i + 1); return n.length > 12 ? n.slice(0, 12).join(", ") + " e outros" : n.length > 1 ? n.slice(0, -1).join(", ") + " e " + n[n.length - 1] : String(n[0]); };
  // Devolve os avisos que aparecem em cima da partitura.
  function preparar(score, peca, xml) {
    Arrumar.estrutura(score, xml);
    Ordem.usar(score, peca && peca.id);
    const violao = peca && peca.instrumentos.length === 1 && /violao|guitarra/.test(simples(peca.instrumentos[0]));
    const nota = [];
    for (const faixa of score.tracks) for (const pauta of faixa.staves) {
      if (pauta.isPercussion) continue;
      if (violao && !pauta.isStringed) {
        const r = calcularTablatura(pauta);
        if (!r) nota.push("Não foi possível calcular a tablatura desta peça.");
        else {
          nota.push("A tablatura desta peça foi calculada automaticamente. Use como sugestão, pois pode haver dedilhado melhor.");
          if (r.semPosicao.length) nota.push((r.semPosicao.length > 1 ? "Nos compassos " : "No compasso ") + quais(score, r.semPosicao) + " há notas juntas que a mão não alcança. Elas aparecem só na pauta, sem tablatura.");
          if (r.encurtadas.length) nota.push((r.encurtadas.length > 1 ? "Nos compassos " : "No compasso ") + quais(score, r.encurtadas) + " algumas notas longas precisam ser soltas antes do fim.");
        }
      }
      if (pauta.isStringed) {
        pauta.showTablature = pauta.showStandardNotation = true;
        if (pauta.stringTuning.name === "Guitar Standard Tuning") pauta.stringTuning.name = "Afinação padrão";
      }
    }
    if (peca) {
      // Quando o arquivo não define o instrumento, usa o que o catálogo diz.
      const so = peca.instrumentos.length === 1 && score.tracks.length === 1 ? { violino: 40, violao: 24, piano: 0 }[simples(peca.instrumentos[0])] : undefined;
      let violinos = 0;
      const partes = score.tracks.map(f => Arrumar.nomeParte(f.name, f.playbackInfo.program)), solista = Instrumentos.temSolista(partes);
      const nomes = score.tracks.map((f, k) => {
        const i = f.playbackInfo, nome = solista ? partes[k].replace(/ (\d)$/, (_, n) => " " + (["", "I", "II", "III", "IV"][n] || n)) : partes[k];
        if (so !== undefined) i.program = so;
        else if (/^Violino/.test(nome)) i.program = 40; else if (/^Piano/.test(nome)) i.program = 0; else if (/^Violão/.test(nome)) i.program = 24;
        // Em duos, o segundo violino usa o outro som, para dar para distinguir.
        if (i.program === 40 && violinos++ % 2) i.program = 110;
        return so === 40 ? "Violino" : so === 24 ? "Violão" : so === 0 ? "Piano" : nome;
      });
      score.tracks.forEach((f, i) => {
        const iguais = nomes.filter(n => n === nomes[i]).length;
        f.name = iguais > 1 ? nomes[i] + " " + (nomes.slice(0, i).filter(n => n === nomes[i]).length + 1) : nomes[i];
        f.shortName = solista ? f.name : ""; // sem isto, o nome na pauta seria cortado em 10 letras
      });
    }
    $("nota-tab").textContent = nota.join(" "); $("nota-tab").hidden = !nota.length;
    const a = Arrumar.andamento(score, alphaTab, peca && peca.bpm);
    $("nota-andamento").hidden = !a;
    if (a) $("nota-andamento").textContent = "Este arquivo não informa a velocidade. O andamento sugerido é de " + a.bpm + " batidas por minuto. Você pode mudar em Ajustes.";
  }
  /* Na tela só ficam prontas as linhas visíveis. Para o papel, a partitura inteira é desenhada na hora de imprimir. */
  function montarImpressao() {
    const alvo = $("impressao"); alvo.replaceChildren();
    if (!api || !api.score || $("tela-peca").hidden) return;
    const s = api.settings, antes = [s.core.enableLazyLoading, s.display.scale];
    const tela = document.querySelector("#partitura .at-surface");
    if (tela) alvo.className = tela.className; // traz a fonte musical
    let r = null;
    try {
      s.core.enableLazyLoading = false; s.display.scale = .8;
      r = new alphaTab.rendering.ScoreRenderer(s); r.width = 700;
      r.partialRenderFinished.on(p => {
        if (typeof p.renderResult !== "string") return;
        const d = document.createElement("div");
        d.style.height = p.height + "px"; d.innerHTML = p.renderResult; // desenho feito pelo alphaTab, com os textos já protegidos
        alvo.append(d);
      });
      r.renderScore(api.score, api.tracks.map(f => f.index));
    } catch (e) { console.error("Impressão:", e.message); alvo.replaceChildren(); }
    finally { [s.core.enableLazyLoading, s.display.scale] = antes; if (r) r.destroy(); }
    document.body.classList.toggle("com-impressao", alvo.childElementCount > 0);
  }
  addEventListener("beforeprint", montarImpressao);
  addEventListener("afterprint", () => { $("impressao").replaceChildren(); document.body.classList.remove("com-impressao"); });
  $("imprimir").addEventListener("click", () => print());

  function desenhar(dados, peca, xml) {
    const minha = vez, AT = alphaTab, s = new AT.Settings();
    s.core.scriptFile = LIB + "alphaTab.min.js";
    s.core.fontDirectory = LIB + "font/";
    s.core.smuflFontSources = new Map([[AT.FontFileFormat.Woff2, LIB + "font/Bravura.woff2"], [AT.FontFileFormat.Woff, LIB + "font/Bravura.woff"]]);
    s.core.includeNoteBounds = false;
    s.core.logLevel = AT.LogLevel.Error;
    s.display.scale = innerWidth < 560 ? 0.8 : 1;
    s.player.playerMode = AT.PlayerMode.EnabledSynthesizer;
    s.player.soundFont = null; // os sons vêm de som.js, conforme os instrumentos da peça
    s.player.enablePlaybackRangeSelection = false;
    s.player.resetPlaybackRangeOnClick = false;
    s.display.resources.secondaryGlyphColor = s.display.resources.mainGlyphColor; // todas as vozes em preto
    s.display.resources.staffLineColor = new AT.model.Color(108, 108, 108); // também é a cor do crédito "alphaTab.net", que precisa ser legível
    Ordem.ligar(AT);
    const E = AT.NotationElement;
    // Título e autor já aparecem no alto da página.
    for (const e of [E.ScoreTitle, E.ScoreSubTitle, E.ScoreArtist, E.ScoreAlbum, E.ScoreWords, E.ScoreMusic, E.ScoreWordsAndMusic]) s.notation.elements.set(e, false);
    // A biblioteca escreve "All Rights Reserved" sozinha. Nas peças livres isso seria falso; a licença certa está na ficha.
    if (peca) s.notation.elements.set(E.ScoreCopyright, false);

    let score;
    try { score = AT.importer.ScoreLoader.loadScoreFromBytes(dados, s); }
    catch (e) {
      console.warn("Leitura:", e.message);
      avisar(peca ? "Este arquivo tem um problema e não pôde ser aberto." : "Não consegui ler este arquivo. Use Guitar Pro (gp, gp3, gp4, gp5, gpx) ou MusicXML (xml, musicxml, mxl). Arquivos MIDI e PDF não funcionam aqui.", true);
      return;
    }
    if (!score.tracks.length || !score.masterBars.length) { avisar("Este arquivo não tem notas para mostrar.", true); return; }
    preparar(score, peca, xml);
    if (!peca && score.title) cabecalho(score.title, [score.artist || score.music, "Arquivo do seu aparelho"].filter(Boolean).join(", "));

    avisar("Desenhando a partitura...");
    $("folha").hidden = false; $("barra").hidden = false;
    try { api = new AT.AlphaTabApi($("partitura"), s); }
    catch (e) { console.error(e); avisar("Seu navegador não conseguiu abrir o tocador.", true); return; }

    api.customScrollHandler = rolagem();
    const vale = f => (...a) => { if (minha === vez) f(...a); };
    let desenhou = false, somFalhou = false, bancos = -1, carregados = 0, reserva = false, parcela = "";
    const conferir = () => {
      if (somFalhou) avisar("A partitura abriu, mas o som não carregou. Recarregue a página para tentar de novo.", true);
      else if (desenhou && pronto) avisar(reserva ? "Os sons melhores não carregaram. A peça vai tocar com os sons simples." : "");
      else if (desenhou) avisar("Carregando os sons dos instrumentos..." + parcela);
    };
    const demora = setTimeout(vale(() => { if (!pronto) { somFalhou = true; conferir(); } }), 90000);
    api.error.on(vale(e => {
      console.error("Tocador:", e && e.message || e);
      if (!desenhou) avisar("Não foi possível desenhar esta partitura.", true);
      else if (!pronto) { somFalhou = true; conferir(); }
    }));
    api.postRenderFinished.on(vale(() => { desenhou = true; conferir(); }));
    api.soundFontLoaded.on(vale(() => { carregados++; }));
    api.playerReady.on(vale(() => {
      if (pronto || carregados !== bancos) return;
      pronto = true; somFalhou = false; clearTimeout(demora);
      for (const id of ["tocar", "parar", "posicao"]) $(id).disabled = false;
      $("tempo").textContent = "0:00 / " + relogio(api.endTime);
      conferir(); montarSons(); aplicarRepeticao();
    }));
    api.midiLoaded.on(vale(() => { const f = aoCarregarNotas; aoCarregarNotas = null; if (f) f(); }));
    api.midiLoad.on(vale(m => {
      if (vozes) try { canais = Vozes.aplicar(m, api.score, vozes, escolhas, AT, api.settings, Instrumentos.OPCOES); return; }
      catch (e) { console.warn("Vozes:", e.message); vozes = null; escolhas = porParte(); if (pronto) montarSons(); }
      canais = Instrumentos.aplicar(m, api.score, escolhas, AT, api.settings);
      if (peca) try { Instrumentos.equilibrar(m, api.score, api.score.tracks.map(t => t.name), AT); } catch (e) { console.warn("Equilíbrio:", e.message); }
    }));
    api.playerStateChanged.on(vale(e => {
      if (e.state === AT.synth.PlayerState.Playing && peca && !contada) { contada = true; Lista.tocou(peca.id); } $("tocar").textContent = e.state === AT.synth.PlayerState.Playing ? "Pausar" : "Tocar"; TelaAcesa.mudar(e.state === AT.synth.PlayerState.Playing); }));
    api.playerPositionChanged.on(vale(e => {
      $("tempo").textContent = relogio(e.currentTime) + " / " + relogio(e.endTime);
      if (!arrastando && e.endTime) {
        $("posicao").value = Math.round(e.currentTime / e.endTime * 1000);
        $("posicao").setAttribute("aria-valuetext", relogio(e.currentTime) + " de " + relogio(e.endTime));
      }
    }));
    api.masterVolume = $("volume").value / 100;

    const n = Math.max(1, ...score.masterBars.map(numero).filter(Boolean));
    $("de").max = $("ate").max = n; $("de").value = 1; $("ate").value = Math.min(4, n);

    // Peças do acervo mostram tudo. Arquivos grandes de banda começam pela primeira parte.
    // No celular, concerto com solista começa pela parte do solista. O som continua com todos.
    const solo = peca && score.tracks.length > 4 && innerWidth < 560 && Instrumentos.temSolista(score.tracks.map(t => t.name)) ? score.tracks.findIndex(t => / solo$/.test(t.name)) : -1;
    const todas = solo < 0 && score.tracks.length <= (peca ? 6 : 2), primeira = Math.max(0, solo);
    if (score.tracks.length > 1) {
      const opcao = (v, t) => { const o = criar("option", t); o.value = v; return o; };
      $("parte").replaceChildren(opcao("todas", score.tracks.length > 4 ? "Todas as partes" : "Todas"), ...score.tracks.map((t, i) => opcao(i, t.name || "Parte " + (i + 1))));
      $("parte").value = todas ? "todas" : String(primeira); $("linha-parte").hidden = false;
      $("parte").onchange = () => {
        avisar("Desenhando a partitura..."); desenhou = false;
        api.renderTracks($("parte").value === "todas" ? score.tracks : [score.tracks[+$("parte").value]]);
      };
    }
    const porParte = () => score.tracks.map(t => { const o = Instrumentos.doPrograma(t.playbackInfo.program); return { original: o, som: o, junto: null, oitava: 0 }; });
    escolhas = porParte();
    vozes = peca && peca.vozes && Instrumentos.podeTrocar(score) ? Vozes.ler(score, peca.vozes) : null;
    if (vozes) escolhas = vozes.map(v => ({ ...escolhas[v.parte], voz: v }));
    api.renderScore(score, todas ? score.tracks.map(t => t.index) : [primeira]);
    window.tocador = api; // usado só para testes no console

    const percussao = score.tracks.some(t => t.staves.some(p => p.isPercussion));
    const programas = score.tracks.filter(t => !t.staves.every(p => p.isPercussion)).map(t => t.playbackInfo.program);
    Som.preparar(programas, percussao, vale((n, total) => {
      parcela = " " + Math.round(n / total * 100) + "%";
      if (!somFalhou) conferir();
    })).then(vale(r => {
      bancos = r.bancos.length; reserva = r.reserva; if (!reserva) programas.forEach(p => carregadosNoTocador.add(p)); parcela = "";
      r.bancos.forEach((b, i) => api.loadSoundFont(b, i > 0));
    }), vale(e => { console.warn("Som:", e.message); somFalhou = true; conferir(); }));
  }

  /* ---------- tocar com outros instrumentos ---------- */
  const mudou = () => escolhas.some(e => e.som !== e.original || e.junto || e.oitava);
  function montarSons() {
    const score = api.score;
    if (!Instrumentos.podeTrocar(score)) return;
    const { OPCOES } = Instrumentos;
    const caixa = $("sons-partes"); caixa.replaceChildren();
    if (vozes) return montarVozes(caixa);
    escolhas.forEach((e, i) => {
      const linha = criar("div", "", "som-parte"), nome = score.tracks.length > 1 ? score.tracks[i].name || "Parte " + (i + 1) : "";
      const seletor = (rotulo, valor, lista, aoMudar, falado) => {
        const l = criar("label", rotulo), s = criar("select");
        for (const [v, t] of lista) { const o = criar("option", t); o.value = v; s.append(o); }
        s.value = valor || ""; s.setAttribute("aria-label", falado); s.onchange = () => aoMudar(s.value || null); l.append(s); linha.append(l); return s;
      };
      const ids = Object.keys(OPCOES);
      e.principal = seletor(nome ? nome + ": tocar com" : "Tocar com", e.som, [...(e.original ? [] : [["", "Som do arquivo"]]), ...ids.map(k => [k, OPCOES[k].nome])],
        v => trocarSom(i, { som: v, oitava: 0, junto: e.junto === v ? null : e.junto }), nome ? "Tocar " + nome + " com" : "Tocar com");
      e.segundo = seletor("Junto com", e.junto, [["", "Nenhum"], ...ids.map(k => [k, OPCOES[k].nome])], v => trocarSom(i, { junto: v === e.som ? null : v }), nome ? "Dois instrumentos juntos em " + nome : "Dois instrumentos juntos");
      e.aviso = criar("p"); linha.append(e.aviso);
      caixa.append(linha);
    });
    $("sons").hidden = false; mostrarSons();
  }
  /* ---------- vozes de um hino ---------- */
  let seletorVoz = null, seletorModo = null, seletorSom = null, rotuloSom = null, avisoVoz = null;
  function montarVozes(caixa) {
    const linha = criar("div", "", "som-parte"), { OPCOES } = Instrumentos;
    const campo = (rotulo, itens, aoMudar) => {
      const l = criar("label"), t = criar("span", rotulo), s = criar("select");
      for (const [v, n] of itens) { const o = criar("option", n); o.value = v; s.append(o); }
      s.onchange = () => aoMudar(s.value); l.append(t, s); linha.append(l); return [s, t];
    };
    [seletorVoz] = campo("Vozes", [["", "Todas"], ...vozes.map(v => [v.id, v.nome])], v => {
      vozEscolhida = v; Vozes.pintar(vozes, v, alphaTab); volumesDasVozes(); mostrarSons(); api.render();
    });
    [seletorModo] = campo("Como ouvir", [["destacar", "Destacar"], ["so", "Só esta"]], v => { modoVoz = v; volumesDasVozes(); });
    [seletorSom, rotuloSom] = campo("Tocar com", [["misto", "Vários"], ["", "Som do arquivo"], ...Object.keys(OPCOES).map(k => [k, OPCOES[k].nome])],
      v => trocarSom(vozEscolhida ? vozes.findIndex(x => x.id === vozEscolhida) : "todas", { som: v || null, oitava: 0 }));
    avisoVoz = criar("p"); linha.append(avisoVoz); caixa.append(linha);
    $("sons").hidden = false; mostrarSons();
  }
  // Só mexe no volume dos canais: a música não para nem muda de lugar.
  function volumesDasVozes() {
    const mistura = new Set(escolhas.map(e => e.som)).size > 1;
    for (const c of canais) {
      const base = mistura && c.som ? Som.volumeMistura(Instrumentos.OPCOES[c.som].programa) : 1, minha = !vozEscolhida || vozes[c.voz].id === vozEscolhida;
      api.player.setChannelVolume(c.canal, minha ? base : modoVoz === "so" ? 0 : base * 0.3);
    }
  }
  function mostrarVozes() {
    const e = vozEscolhida ? escolhas.filter(x => x.voz.id === vozEscolhida) : escolhas, { OPCOES } = Instrumentos;
    seletorVoz.value = vozEscolhida; seletorModo.value = modoVoz; seletorModo.closest("label").hidden = !vozEscolhida;
    rotuloSom.textContent = vozEscolhida ? Vozes.NOMES[vozEscolhida] + " com" : "Tocar com";
    const varios = new Set(e.map(x => x.som)).size > 1;
    seletorSom.options[0].hidden = seletorSom.options[0].disabled = !varios;
    seletorSom.options[1].hidden = seletorSom.options[1].disabled = !e.some(x => !x.original);
    seletorSom.value = varios ? "misto" : e[0].som || "";
    const frases = [], botoes = [], altura = n => (Math.abs(n) > 1 ? "duas oitavas" : "uma oitava") + (n > 0 ? " acima" : " abaixo");
    for (const x of e) if (x.som && (x.som !== x.original || x.oitava)) {
      const o = OPCOES[x.som], s = Vozes.situacao(x.voz, o, x.oitava), i = escolhas.indexOf(x), nome = x.voz.nome;
      if (s.fora) frases.push(nome + ": " + (s.fora === 1 ? "uma nota não existe " + o.no + " e não vai soar." : s.fora + " notas não existem " + o.no + " e não vão soar."));
      if (x.oitava) frases.push(nome + " está " + altura(x.oitava) + " do que está escrito.");
      if (!x.oitava && !(s.fora && s.oitava)) continue;
      const b = criar("button", x.oitava ? nome + " na altura escrita" : nome + " " + altura(s.oitava), "botao");
      b.type = "button"; b.onclick = () => trocarSom(i, { oitava: x.oitava ? 0 : s.oitava }); botoes.push(b);
    }
    avisoVoz.replaceChildren(frases.join(" ") + (botoes.length ? " " : ""), ...botoes); avisoVoz.hidden = !frases.length;
    $("sons-original").hidden = !mudou();
  }
  function mostrarSons() {
    if (vozes) return mostrarVozes();
    escolhas.forEach((e, i) => {
      if (!e.principal) return;
      e.principal.value = e.som || ""; e.segundo.value = e.junto || "";
      for (const o of e.segundo.options) o.hidden = o.disabled = !!o.value && o.value === e.som;
      const frases = [], botoes = [];
      const olhar = (id, principal) => {
        const s = Instrumentos.situacao(api.score, i, id, e.oitava), no = Instrumentos.OPCOES[id].no, N = no.charAt(0).toUpperCase() + no.slice(1);
        if (s.direita) frases.push(N + " toca só a mão direita.");
        if (s.fora) frases.push((s.fora === 1 ? "Uma nota desta parte não existe " : s.fora + " notas desta parte não existem ") + no + " e não " + (s.fora === 1 ? "vai" : "vão") + " soar.");
        if (principal && !e.oitava && s.fora && s.oitava) {
          const b = criar("button", "Tocar " + (Math.abs(s.oitava) > 1 ? "duas oitavas" : "uma oitava") + (s.oitava > 0 ? " acima" : " abaixo"), "botao");
          b.type = "button"; b.onclick = () => trocarSom(i, { oitava: s.oitava }); botoes.push(b);
        }
      };
      if (e.som && (e.som !== e.original || e.oitava)) olhar(e.som, true);
      if (e.junto) olhar(e.junto, false);
      if (e.oitava) {
        frases.push("O som está " + (Math.abs(e.oitava) > 1 ? "duas oitavas" : "uma oitava") + (e.oitava > 0 ? " acima" : " abaixo") + " do que está escrito.");
        const b = criar("button", "Voltar à altura escrita", "botao"); b.type = "button"; b.onclick = () => trocarSom(i, { oitava: 0 }); botoes.push(b);
      }
      e.aviso.replaceChildren(frases.join(" ") + (botoes.length ? " " : ""), ...botoes); e.aviso.hidden = !frases.length && !botoes.length;
    });
    $("sons-original").hidden = !mudou();
  }
  const avisoSom = m => { $("sons-aviso").textContent = m || ""; $("sons-aviso").hidden = !m; };
  async function trocarSom(parte, novo) {
    const antes = escolhas.map(({ som, junto, oitava }) => ({ som, junto, oitava }));
    if (parte === null) escolhas.forEach(e => Object.assign(e, { som: e.original, junto: null, oitava: 0 })); else if (parte === "todas") escolhas.forEach(e => Object.assign(e, novo));
    else Object.assign(escolhas[parte], novo);
    mostrarSons();
    const minha = vez, troca = ++trocaVez, ok = () => minha === vez && troca === trocaVez;
    const programas = escolhas.flatMap((e, i) => [e.som ? Instrumentos.OPCOES[e.som].programa : api.score.tracks[e.voz ? e.voz.parte : i].playbackInfo.program, ...(e.junto ? [Instrumentos.OPCOES[e.junto].programa] : [])]);
    const faltam = [...new Set(escolhas.flatMap(e => [e.som, e.junto]).filter(Boolean))].map(k => Instrumentos.OPCOES[k]).filter(o => !carregadosNoTocador.has(o.programa));
    try {
      for (const o of faltam) {
        const dizer = parte => avisoSom("Carregando o som de " + o.nome.toLowerCase() + "... " + parte);
        dizer("");
        const dados = await Som.extra(o.programa, (n, t) => { if (ok()) dizer(Math.round(n / t * 100) + "%"); });
        if (minha !== vez) return;
        if (!carregadosNoTocador.has(o.programa)) { carregadosNoTocador.add(o.programa); api.loadSoundFont(dados, true); }
      }
    } catch (e) {
      if (!ok()) return;
      console.warn("Som:", e.message);
      escolhas.forEach((x, i) => Object.assign(x, antes[i])); mostrarSons();
      avisoSom("Não foi possível carregar esse som. Confira a internet e escolha de novo."); return;
    }
    if (!ok()) return;
    // Recarrega só as notas: a partitura, a posição e a velocidade ficam como estavam.
    const tocava = api.playerState === alphaTab.synth.PlayerState.Playing || trocando === "tocando", onde = api.tickPosition;
    trocando = tocava ? "tocando" : "parado";
    avisoSom("Trocando o som...");
    if (tocava) api.pause();
    const carregou = new Promise((r, f) => { aoCarregarNotas = r; setTimeout(() => f(new Error("demorou")), 30000); });
    Som.ajustarVolume(programas);
    api.loadMidiForScore();
    try { await carregou; } catch (e) { if (ok()) { trocando = false; avisoSom("A troca de som não terminou. Recarregue a página para tentar de novo."); } return; }
    if (!ok()) return;
    if (vozes) volumesDasVozes();
    else for (const c of canais) api.player.setChannelVolume(c.canal, c.dupla ? Som.volumeDupla(c.som ? Instrumentos.OPCOES[c.som].programa : -1) : 1);
    aplicarRepeticao();
    api.metronomeVolume = $("metronomo").checked ? Som.metronomo : 0;
    api.playbackSpeed = $("velocidade").value / 100;
    api.tickPosition = onde;
    if (tocava) api.play();
    trocando = false; avisoSom("");
  }
  $("sons-original").onclick = () => { trocarSom(null); $("sons-partes").querySelector("select").focus(); };

  /* ---------- rolagem ---------- */
  // A página só anda sozinha enquanto a música toca, ou quando a pessoa muda a posição.
  function rolagem() {
    let ultima = -1;
    const ir = (b, forcar) => {
      const m = b.barBounds.masterBarBounds, y = m.staffSystemBounds ? m.staffSystemBounds.realBounds.y : m.realBounds.y;
      if (!forcar && y === ultima) return;
      ultima = y;
      const alto = $("partitura").getBoundingClientRect().top + scrollY + y - 12;
      scrollTo({ top: Math.max(0, alto), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    };
    return {
      forceScrollTo: b => ir(b, true),
      onBeatCursorUpdating: b => { if (api && api.playerState === alphaTab.synth.PlayerState.Playing) ir(b, false); },
      [Symbol.dispose || "dispose"]() {}
    };
  }
  const numero = mb => Number.isFinite(mb.barNumber) ? mb.barNumber : 0; // número escrito na partitura; 0 na anacruse

  function aplicarRepeticao() {
    if (!api || !pronto) return;
    if (!$("repetir").checked) { api.playbackRange = null; api.isLooping = $("continuo").checked; return; }
    // A lista segue a ordem tocada, já com os ritornelos.
    const ordem = api.tickCache.masterBars, n = Math.max(...ordem.map(b => numero(b.masterBar)));
    const inteiro = id => Math.min(n, Math.max(1, Math.round(+$(id).value) || 1));
    let de = inteiro("de"), ate = inteiro("ate");
    if (ate < de) ate = de;
    $("de").value = de; $("ate").value = ate;
    const i = ordem.findIndex(b => numero(b.masterBar) === de);
    if (i < 0) return;
    let f = ordem.findIndex((b, k) => k >= i && numero(b.masterBar) === ate);
    if (f < 0) f = i;
    while (f + 1 < ordem.length && !numero(ordem[f + 1].masterBar) && ordem[f + 1].masterBar.index === ordem[f].masterBar.index + 1) f++; // compasso dividido em dois
    const faixa = new alphaTab.synth.PlaybackRange();
    faixa.startTick = ordem[i].start; faixa.endTick = ordem[f].end;
    api.playbackRange = faixa; api.isLooping = true;
  }

  /* ---------- controles ---------- */
  $("tocar").onclick = () => { if (pronto) api.playPause(); };
  $("parar").onclick = () => { if (pronto) api.stop(); };
  $("posicao").oninput = () => { arrastando = true; if (pronto) $("tempo").textContent = relogio($("posicao").value / 1000 * api.endTime) + " / " + relogio(api.endTime); };
  $("posicao").onchange = () => { arrastando = false; if (!pronto) return; api.timePosition = $("posicao").value / 1000 * api.endTime; const minha = vez; setTimeout(() => { if (minha === vez && api) api.scrollToCursor(); }, 150); };
  $("velocidade").oninput = () => { $("velocidade-valor").textContent = $("velocidade").value + "%"; if (api) api.playbackSpeed = $("velocidade").value / 100; };
  $("volume").oninput = () => { $("volume-valor").textContent = $("volume").value + "%"; if (api) api.masterVolume = $("volume").value / 100; };
  $("metronomo").onchange = () => { if (api) api.metronomeVolume = $("metronomo").checked ? Som.metronomo : 0; };
  $("sala").onchange = () => Som.comSala($("sala").checked);
  // Trecho ou música inteira: ligar um desliga o outro. "Sem parar" continua ligado ao trocar de peça.
  $("repetir").onchange = () => { if ($("repetir").checked) $("continuo").checked = false; aplicarRepeticao(); };
  $("continuo").onchange = () => { if ($("continuo").checked) $("repetir").checked = false; aplicarRepeticao(); };
  $("de").onchange = $("ate").onchange = () => { if ($("repetir").checked) aplicarRepeticao(); };
  $("ajustes").onclick = () => { const abrir = $("painel").hidden; $("painel").hidden = !abrir; $("ajustes").setAttribute("aria-expanded", String(abrir)); };
  $("arquivo").onchange = () => { const f = $("arquivo").files[0]; $("arquivo").value = ""; if (f) abrirProprio(f); };
  $("voltar-lista").onclick = () => document.querySelector(".voltar").click();
  document.querySelector(".voltar").onclick = e => { e.preventDefault(); if (location.hash) location.hash = voltarPara; else rota(); };

  let voltarPara = "", catalogoOk = false;
  function rota() {
    const h = location.hash;
    let id = null;
    try { id = (/^#peca=(.+)$/.exec(h) || [])[1]; id = id && decodeURIComponent(id); } catch { id = null; }
    if (!id) {
      const daPeca = !$("tela-peca").hidden;
      limpar(); if (catalogoOk) Lista.abrir(h);
      if (daPeca || $("tela-lista").hidden) mostrarTela(false);
      voltarPara = h; document.title = TITULO; return;
    }
    voltarPara = Lista.endereco;
    const p = pecas.find(x => x.id === id);
    if (p) { abrirPeca(p); return; }
    const nova = CONFIG.trocadas && Object.hasOwn(CONFIG.trocadas, id) && CONFIG.trocadas[id];
    if (nova && pecas.some(x => x.id === nova)) { location.replace("#peca=" + encodeURIComponent(nova)); return; }
    limpar(); mostrarTela(true);
    if (RETIRADAS.has(id)) { cabecalho("Esta partitura foi retirada", ""); avisar("Esta partitura foi retirada do site. Volte e escolha outra."); }
    else if (!catalogoOk) { cabecalho("Lista indisponível", ""); avisar("Não foi possível carregar a lista de peças. Confira a internet e recarregue a página.", true); }
    else { cabecalho("Peça não encontrada", ""); avisar("Esta peça não está na lista. Volte e escolha outra.", true); }
  }
  // Antes de sair da lista, o endereço dela guarda a busca, para o botão voltar do navegador.
  document.addEventListener("click", () => { if (Lista.pendente && !$("tela-lista").hidden) Lista.gravarEndereco(); }, true);
  // Usado pelo chat para mostrar o cartão de uma peça.
  window.Partituras = { achar: id => { const p = pecas.find(x => x.id === id); return p ? { titulo: p.titulo, compositor: p.compositor } : null; } };
  addEventListener("hashchange", rota);
  carregarCatalogo().then(ok => { catalogoOk = ok; rota(); pegarBiblioteca().catch(() => {}); });
})();
