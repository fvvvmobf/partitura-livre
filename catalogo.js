/* Leitura do catálogo e busca. Não mexe na tela. */
(function (raiz) {
  "use strict";
  const texto = v => typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
  const simples = s => texto(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const lista = v => Array.isArray(v) ? v.map(texto).filter(Boolean) : texto(v) ? [texto(v)] : [];
  const NIVEIS = { 1: "Iniciante", 2: "Intermediário", 3: "Avançado" };
  const INSTRUMENTOS = { piano: "Piano", violino: "Violino", violao: "Violão", guitarra: "Guitarra" };

  /* Palavras com o mesmo sentido em outras línguas. */
  const IGUAIS = {};
  for (const g of ["noturno nocturne nocturno nocturnes noturnos", "luar moonlight", "elisa elise", "valsa waltz valse walzer valsas", "minueto minuet menuet menuett", "preludio prelude praludium preludios preludes",
    "estudo etude study estudio estudos etudes", "marcha march marche", "violao guitar guitarre", "violino violin", "sonata sonate", "op opus", "sonho dream traumerei", "gota raindrop", "danca dance danse tanz dancas",
    "concerto concert konzert", "natal christmas noel", "cancao song chanson lied", "primavera spring", "minuto minute", "clair claro", "luna lune lua", "turca turkish turco"]) {
    const p = g.split(" "); for (const x of p) IGUAIS[x] = p[0];
  }
  const VAZIAS = new Set("a o e as os um uma de da do das dos d em no na para por pour fur for the of la le les du des n nr numero".split(" "));

  function palavras(s) {
    return simples(s).replace(/['’‘`´ʼ′]/g, "").replace(/\bop(us)?\.?\s*(\d)/g, "op $2").replace(/\b(bwv|k|kv|woo|rv|hob)\.?\s*(\d)/g, "$1 $2")
      .replace(/n[ºo°]\.?\s*(?=\d)/g, " ").split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(p => IGUAIS[p] || p);
  }
  // Forma parecida com o som: ajuda em "betoven" e "chopim".
  const som = p => p.replace(/th/g, "t").replace(/ph/g, "f").replace(/w/g, "v").replace(/y/g, "i").replace(/ck|k|q/g, "c").replace(/m$/, "n").replace(/(.)\1+/g, "$1");
  function distancia(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return 99;
    let antes = [], linha = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const nova = [i]; let menor = i;
      for (let j = 1; j <= b.length; j++) {
        nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) nova[j] = Math.min(nova[j], antes[j - 2] + 1);
        menor = Math.min(menor, nova[j]);
      }
      if (menor > max) return 99;
      antes = linha; linha = nova;
    }
    return linha[b.length];
  }

  const FAMOSAS = new Set(raiz.DESTAQUES || []);
  function normalizar(p, i, caminhoSeguro, linkSeguro, temas) {
    if (!p || typeof p !== "object" || Array.isArray(p) || !texto(p.titulo)) return null;
    const nomes = Array.isArray(p.instrumento) ? lista(p.instrumento) : texto(p.instrumento).split(/\s*[,;/+]\s*| e /).filter(Boolean);
    const instrumentos = [...new Set(nomes.map(n => INSTRUMENTOS[simples(n)] || n.charAt(0).toUpperCase() + n.slice(1)))];
    const arquivos = (Array.isArray(p.arquivos) ? p.arquivos : [p.arquivos]).map(a => {
      const cam = typeof a === "string" ? a : a && (a.caminho || a.arquivo || a.path), url = cam && caminhoSeguro(cam);
      if (!url) return null;
      const nome = url.split("/").pop();
      let legivel = nome; try { legivel = decodeURIComponent(nome); } catch { /* fica como está */ }
      return { url, ext: (/\.([a-z0-9]+)$/i.exec(legivel) || ["", ""])[1].toLowerCase(), nome: legivel };
    }).filter(Boolean);
    const dif = { iniciante: 1, facil: 1, intermediario: 2, medio: 2, avancado: 3, dificil: 3 }[simples(p.dificuldade)];
    const temNivel = [1, 2, 3].includes(Number(texto(p.nivel)));
    const duracao = Number(texto(p.duracao_s)), bpm = Number(texto(p.andamento_bpm));
    const peca = {
      id: texto(p.id) || "peca-" + i, titulo: texto(p.titulo), compositor: texto(p.compositor),
      morte: texto(p.ano_morte ?? p.ano_de_morte ?? p.compositor_morte ?? p.morte), instrumentos, arquivos,
      nivel: temNivel ? Number(p.nivel) : dif || 0, estimado: temNivel && simples(p.nivel_origem) === "estimado",
      apelidos: lista(p.apelidos), vozes: p.vozes && typeof p.vozes === "object" ? p.vozes : null,
      temas: [...new Set([...lista(p.temas).map(simples), ...(p.hino === true ? ["hinos", "religioso"] : []), ...(FAMOSAS.has(p.id) ? ["famosas"] : [])])].filter(t => temas.has(t)),
      duracao: duracao > 0 && duracao < 36000 ? Math.round(duracao) : 0, tom: texto(p.tom),
      bpm: bpm >= 20 && bpm <= 300 ? bpm : 0,
      fonte: linkSeguro(p.url_fonte), licenca: texto(p.licenca), licencaTexto: texto(p.licenca_texto), prova: linkSeguro(p.prova_licenca ?? p.prova_da_licenca ?? p.prova),
      credito: texto(p.credito), obs: p.licenca_texto ? texto(p.observacoes) : observacoes(p.observacoes)
    };
    const t = palavras(peca.titulo), ap = peca.apelidos.flatMap(palavras), c = palavras(peca.compositor);
    const resto = [...instrumentos, ...peca.temas.map(x => temas.get(x)), NIVEIS[peca.nivel] || "", peca.tom].flatMap(palavras);
    peca.busca = new Map(); // palavra e peso do campo
    for (const [l, peso] of [[resto, 0], [c, 2], [ap, 2], [t, 3]]) for (const w of l) peca.busca.set(w, peso);
    peca.frases = [peca.titulo, ...peca.apelidos, peca.compositor].map(s => palavras(s).join(" "));
    return peca;
  }
  // Notas sobre o arquivo interessam a quem monta o acervo, não a quem lê.
  function observacoes(v) {
    return texto(v).split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý])/).filter(f => f && !/arquivo|tocador|^partes?:|musescore|openscore|pdmx|cc0|t[ií]tulo (interno|na fonte)|etiqueta|midi|mxl|xml|metadad|pauta de tablatura|din[aâ]mica|registro|digitador|importa|[<>{}]/i.test(f)).join(" ");
  }

  function criarBusca(pecas) {
    const vocabulario = [...new Set(pecas.flatMap(p => [...p.busca.keys()]))], sons = new Map(vocabulario.map(w => [w, som(w)])), memoria = new Map();
    function acertos(q) {
      if (memoria.has(q)) return memoria.get(q);
      const m = new Map(), numero = /^\d+$/.test(q);
      for (const w of vocabulario) {
        if (w === q) m.set(w, 10);
        else if (!numero && w.startsWith(q)) m.set(w, 7);
        else if (!numero && q.length > 2 && w.includes(q)) m.set(w, 5);
      }
      if (!m.size && !numero && q.length > 2) { // só procura erro de digitação quando nada bate
        const s = som(q), max = s.length > 6 ? 2 : 1;
        let melhor = 99;
        for (const w of vocabulario) {
          const v = sons.get(w); let d = distancia(s, v, max);
          if (d > max && v.length > s.length && s.length > 4) d = distancia(s, v.slice(0, s.length), max) + 0.5;
          if (d <= max) { m.set(w, d); melhor = Math.min(melhor, d); }
        }
        for (const [w, d] of m) if (d > melhor) m.delete(w); else m.set(w, 3 - d);
      }
      if (memoria.size > 500) memoria.clear();
      memoria.set(q, m); return m;
    }
    // Devolve null quando não há busca, ou um Map de peça e pontos.
    return function (frase) {
      const todas = palavras(frase);
      if (!todas.length) return null;
      const uteis = todas.filter(w => !VAZIAS.has(w)), termos = uteis.length ? uteis : todas, junta = todas.join(" "), r = new Map();
      const mapas = termos.map(acertos);
      for (const p of pecas) {
        let pontos = 0;
        for (const m of mapas) {
          let melhor = 0;
          for (const [w, peso] of p.busca) { const v = m.get(w); if (v) melhor = Math.max(melhor, v + peso); }
          if (!melhor) { pontos = 0; break; }
          pontos += melhor;
        }
        if (!pontos) continue;
        pontos /= termos.length;
        if (p.frases.includes(junta)) pontos += 20; else if (p.frases.some(f => (" " + f).includes(" " + junta))) pontos += 5;
        r.set(p, pontos);
      }
      return r;
    };
  }
  raiz.Catalogo = { normalizar, criarBusca, simples, texto, NIVEIS, palavras };
})(typeof window === "undefined" ? globalThis : window);
