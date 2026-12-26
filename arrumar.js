/* Corrige, no carregamento, problemas comuns dos arquivos de partitura.
   Vale para qualquer peça. Não altera o arquivo original. */
(function (raiz) {
  "use strict";
  const simples = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const cadaTempo = (pauta, f) => { for (const c of pauta.bars) for (const v of c.voices) for (const t of v.beats) f(t, c); };

  /* ---------- claves ---------- */
  /* O alphaTab 1.9.0 ignora a clave trocada no meio do compasso e segue com a antiga, o que enche a pauta de linhas suplementares.
     Aqui as claves são lidas de novo no próprio arquivo. Como ele só desenha uma clave por compasso, cada compasso fica com aquela,
     entre as que o arquivo usa nele, que deixa as notas mais perto da pauta. Só a escrita muda: som, ordem e durações ficam iguais. */
  // Devolve o texto MusicXML do arquivo, ou null se ele for de outro tipo.
  async function lerXml(dados) {
    try {
      const texto = b => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : b[0] === 0xfe && b[1] === 0xff ? "utf-16be" : "utf-8").decode(b);
      if (dados[0] !== 0x50 || dados[1] !== 0x4b) { const t = texto(dados); return /<score-partwise/.test(t) ? t : null; }
      const v = new DataView(dados.buffer, dados.byteOffset, dados.byteLength);
      let f = dados.length - 22;
      while (f >= 0 && v.getUint32(f, true) !== 0x06054b50) f--;
      if (f < 0) return null;
      const partes = new Map();
      for (let i = v.getUint32(f + 16, true), n = v.getUint16(f + 10, true); n--;) {
        const nome = v.getUint16(i + 28, true);
        partes.set(texto(dados.subarray(i + 46, i + 46 + nome)), { modo: v.getUint16(i + 10, true), tam: v.getUint32(i + 20, true), cheio: v.getUint32(i + 24, true), em: v.getUint32(i + 42, true) });
        i += 46 + nome + v.getUint16(i + 30, true) + v.getUint16(i + 32, true);
      }
      const abrir = async nome => {
        const p = partes.get(nome);
        if (!p || p.cheio > 60e6 || p.modo && p.modo !== 8) return "";
        const em = p.em + 30 + v.getUint16(p.em + 26, true) + v.getUint16(p.em + 28, true), b = dados.subarray(em, em + p.tam);
        return texto(p.modo ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()) : b);
      };
      const raizes = /<rootfile\b[^>]*?full-path\s*=\s*["']([^"']+)/.exec(await abrir("META-INF/container.xml"));
      const t = raizes ? await abrir(raizes[1].replace(/&amp;/g, "&")) : "";
      return /<score-partwise/.test(t) ? t : null;
    } catch { return null; } // sem as claves a partitura abre do mesmo jeito
  }
  const campo = (s, n) => { const m = new RegExp("<" + n + "\\b[^>]*>\\s*([^<]*?)\\s*</" + n).exec(s); return m ? m[1] : ""; };
  // Para cada parte, os compassos com as trocas de clave: pauta, momento, clave e se o alphaTab chegou a ler.
  function trocasDeClave(xml) {
    xml = xml.replace(/<!--[\s\S]*?-->/g, "");
    const lista = xml.slice(0, xml.search(/<part\s/)), partes = new Map();
    for (const m of lista.matchAll(/<score-part\b[^>]*?\bid\s*=\s*["']([^"']*)/g)) partes.set(m[1], []);
    let compassos = null, trocas = null, onde = 0, div = 1, leu = false;
    const re = /<part\s[^>]*?\bid\s*=\s*["']([^"']*)|<measure\b|<(attributes|note|backup|forward)\b[^>]*?(?:\/>|>([\s\S]*?)<\/\2\s*>)/g;
    for (const m of xml.matchAll(re)) {
      const [tudo, id, tipo, dentro = ""] = m;
      if (id !== undefined) { compassos = partes.get(id) || []; continue; }
      if (!compassos) continue;
      if (!tipo) { compassos.push(trocas = []); onde = 0; leu = false; continue; }
      if (!trocas) continue;
      const dura = () => (parseFloat(campo(dentro, "duration")) || 0) / div * 960;
      if (tipo === "note") { leu = true; if (!/<chord\b/.test(dentro)) onde += dura(); }
      else if (tipo === "forward") onde += dura();
      else if (tipo === "backup") onde = Math.max(0, onde - dura());
      else {
        div = parseFloat(campo(dentro, "divisions")) || div;
        for (const c of dentro.matchAll(/<clef\b([^>]*)>([\s\S]*?)<\/clef\s*>/g)) {
          const sinal = campo(c[2], "sign").toUpperCase(), oitava = campo(c[2], "clef-octave-change");
          trocas.push({
            pauta: +(/\bnumber\s*=\s*["'](\d+)/.exec(c[1]) || [0, 1])[1] - 1, onde, lida: !leu, semOitava: !+oitava,
            clave: sinal === "G" ? 4 : sinal === "F" ? 3 : sinal === "C" ? campo(c[2], "line") === "3" ? 1 : 2 : 0,
            oitava: { "-2": 4, "-1": 3, 1: 1, 2: 0 }[parseInt(oitava, 10)] ?? 2
          });
        }
      }
    }
    return [...partes.values()];
  }
  const DESVIO = [24, 12, 0, -12, -24], GRAU = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6], MEIO = { 1: 35, 2: 33, 3: 29, 4: 41 }; // linha do meio de cada clave
  const linhasFora = (altura, clave) => Math.max(0, Math.floor((Math.abs(Math.floor(altura / 12) * 7 + GRAU[(altura % 12 + 12) % 12] - MEIO[clave]) - 4) / 2));
  function acertarClaves(score, xml) {
    const partes = trocasDeClave(xml);
    if (partes.length !== score.tracks.length) return;
    score.tracks.forEach((faixa, f) => {
      if (partes[f].length !== score.masterBars.length) return;
      for (const pauta of faixa.staves) {
        const trocas = partes[f].map(l => l.filter(t => t.pauta === pauta.index));
        if (pauta.isPercussion || !trocas.flat().length || trocas.flat().some(t => !t.clave)) continue;
        // Prova de que a leitura casa com a do alphaTab: refaz o que ele fez. Se algo não bate, a pauta fica como está.
        let c = 4, o = 2;
        const casa = pauta.bars.every((b, i) => {
          for (const t of trocas[i]) if (t.lida) { c = t.clave; if (!t.semOitava) o = t.oitava || 4; }
          return b.clef === c && b.clefOttava === o;
        });
        if (!casa) continue;
        /* Alguns arquivos dizem que a clave mudou e esquecem de dizer que ela voltou. Isso só aparece onde há troca no meio:
           se sobram notas a mais de 4 linhas da pauta e outra clave da mesma pauta resolve, ela vale até a próxima troca escrita. */
        const todas = [...new Map([{ clave: pauta.bars[0].clef, oitava: pauta.bars[0].clefOttava }, ...trocas.flat()].map(t => [t.clave + "/" + t.oitava, { clave: t.clave, oitava: t.oitava }])).values()];
        const perdidas = trocas.flat().some(t => !t.lida);
        let vale = { clave: 4, oitava: 2 }, volta = null;
        pauta.bars.forEach((b, i) => {
          const linha = [{ ...vale, onde: -1 }, ...trocas[i].slice().sort((x, y) => x.onde - y.onde)], usadas = new Map();
          vale = linha[linha.length - 1];
          const notas = [];
          for (const v of b.voices) for (const t of v.beats) if (t.notes.length) {
            const k = linha.findLast(x => x.onde <= t.displayStart + 10), nome = k.clave + "/" + k.oitava, u = usadas.get(nome) || { ...k, votos: 0 };
            usadas.set(nome, u); u.votos += t.notes.length;
            for (const n of t.notes) notas.push(n.displayValue + DESVIO[b.clefOttava]);
          }
          const opcoes = usadas.size ? [...usadas.values()] : [linha.findLast(x => x.onde <= 10)];
          const custo = u => notas.reduce((s, n) => s + linhasFora(n - DESVIO[u.oitava], u.clave) ** 2, 0);
          for (const u of opcoes) u.custo = custo(u);
          let melhor = opcoes.reduce((x, y) => y.custo < x.custo || y.custo === x.custo && y.votos > x.votos ? y : x);
          if (perdidas) {
            if (trocas[i].some(t => t.onde <= 10)) volta = null;
            if (volta && custo(volta) > melhor.custo) volta = null;
            if (!volta && notas.some(n => linhasFora(n - DESVIO[melhor.oitava], melhor.clave) > 4)) volta = todas.find(u => custo(u) * 4 < melhor.custo) || null;
            if (volta) melhor = volta;
            if (trocas[i].length) volta = null; // a troca escrita neste compasso manda daqui em diante
          }
          b.clef = melhor.clave; b.clefOttava = melhor.oitava;
        });
      }
    });
  }

  /* ---------- pauta de tablatura escrita como segunda pauta ---------- */
  function juntarTablatura(faixa) {
    for (let i = faixa.staves.length - 1; i > 0; i--) {
      const tab = faixa.staves[i], normal = faixa.staves[i - 1];
      if (!tab.isStringed || tab.isPercussion || normal.isStringed || normal.isPercussion) continue;
      // Confere se é a mesma música: mesmos inícios e mesma quantidade de notas.
      const notas = p => {
        const m = new Map();
        cadaTempo(p, (t, c) => {
          if (!t.notes.length) return;
          const k = c.index + ":" + t.playbackStart + (t.graceType ? "g" + t.index : "");
          if (!m.has(k)) m.set(k, []);
          m.get(k).push(...t.notes);
        });
        return m;
      };
      const a = notas(normal), b = notas(tab);
      let iguais = 0;
      for (const k of b.keys()) if (a.has(k)) iguais++;
      if (!b.size || iguais / b.size < 0.9) continue;
      // Descobre a afinação certa de cada corda pelas notas da pauta normal.
      const votos = new Map(), pares = [];
      for (const [k, tn] of b) {
        const nn = a.get(k);
        if (!nn || nn.length !== tn.length) continue;
        const x = [...nn].sort((p, q) => p.realValue - q.realValue), y = [...tn].sort((p, q) => p.string - q.string);
        y.forEach((n, j) => {
          pares.push([x[j], n]);
          const v = votos.get(n.string) || votos.set(n.string, new Map()).get(n.string), s = x[j].realValue - n.fret;
          v.set(s, (v.get(s) || 0) + 1);
        });
      }
      const afinacao = new Map([...votos].map(([c, v]) => [c, [...v].sort((p, q) => q[1] - p[1])[0][0]]));
      const total = [...a.values()].reduce((n, l) => n + l.length, 0);
      const certos = pares.filter(([n, t]) => afinacao.get(t.string) + t.fret === n.realValue);
      const doArquivo = [...tab.stringTuning.tunings].reverse(), cordas = Math.max(doArquivo.length, ...afinacao.keys());
      const lista = Array.from({ length: cordas }, (_, j) => afinacao.get(j + 1) ?? doArquivo[j]);
      const crescente = lista.every((v, j) => !j || v > lista[j - 1]);
      // Tablatura do arquivo com posição impossível não ajuda: o cálculo próprio assume.
      const juntas = new Map();
      for (const [n, q] of certos) { const k = n.beat.voice.bar.index + ":" + n.beat.playbackStart; juntas.set(k, (juntas.get(k) || []).concat(q.fret || [])); }
      const tocavel = [...juntas.values()].every(l => !l.length || Math.max(...l) - Math.min(...l) <= 4);
      if (certos.length === total && crescente && tocavel) {
        normal.stringTuning.tunings = lista.reverse(); normal.stringTuning.finish();
        for (const [n, t] of certos) { n.string = t.string; n.fret = t.fret + normal.transpositionPitch; n.beat.noteStringLookup.set(n.string, n); }
      }
      faixa.staves.splice(i, 1);                 // a música soa uma vez só
      faixa.staves.forEach((p, j) => { p.index = j; });
    }
  }

  /* ---------- duração real de cada compasso ---------- */
  // Alguns arquivos trazem uma pausa de duração absurda, que deixaria minutos de silêncio.
  function encurtarPausas(score, mb) {
    const previsto = mb.calculateDuration(false), vozes = score.tracks.flatMap(f => f.staves).flatMap(p => p.bars[mb.index] ? p.bars[mb.index].voices : []);
    if (!vozes.some(v => v.beats.some(t => t.isRest && t.displayDuration >= 2 * previsto))) return;
    const sons = vozes.flatMap(v => v.beats).filter(t => t.notes.length && !t.graceType).map(t => [t.displayStart, t.displayStart + t.displayDuration]).sort((x, y) => x[0] - y[0]);
    let fim = 0, vazio = false;
    for (const [i, f] of sons) { if (i - fim >= previsto) vazio = true; fim = Math.max(fim, f); }
    if (!vazio) return; // outra voz está tocando durante a pausa: é uma cadência de verdade
    for (const v of vozes) {
      const longa = v.beats.find(t => t.isRest && t.displayDuration >= 2 * previsto);
      if (!longa) continue;
      const resto = v.beats.reduce((n, t) => n + (t === longa ? 0 : t.displayDuration), 0), nova = Math.max(0, previsto - resto), menos = longa.displayDuration - nova;
      longa.displayDuration = longa.playbackDuration = nova;
      for (const t of v.beats) if (t.index > longa.index) { t.displayStart -= menos; t.playbackStart -= menos; }
    }
  }
  function acertarCompassos(score) {
    const mbs = score.masterBars, real = [];
    for (const mb of mbs) encurtarPausas(score, mb);
    for (const mb of mbs) {
      const previsto = mb.calculateDuration(false);
      let notas = 0, tudo = 0;
      for (const f of score.tracks) for (const p of f.staves) {
        const c = p.bars[mb.index];
        if (c) for (const v of c.voices) for (const t of v.beats) {
          if (t.isEmpty || t.graceType || t.isFullBarRest) continue;
          const fim = t.displayStart + t.displayDuration; // sem o tempo cedido a enfeites
          tudo = Math.max(tudo, fim); if (t.notes.length) notas = Math.max(notas, fim);
        }
      }
      // Pausa que passa do compasso é sobra do arquivo. Nota que passa conta de verdade.
      let fim = Math.round(tudo > previsto ? Math.max(previsto, notas) : tudo);
      if (!fim || Math.abs(fim - previsto) < 60) fim = previsto; // diferença mínima é arredondamento
      real.push(fim);
    }
    let inicio = 0;
    mbs.forEach((mb, i) => {
      const previsto = mb.calculateDuration(false), r = real[i];
      if (r !== mb.calculateDuration() || mb.isAnacrusis || r !== previsto) {
        const nominal = mb.calculateDuration.bind(mb, false);
        mb.calculateDuration = (comAnacruse = true) => comAnacruse ? r : nominal();
      }
      // Metrônomo: compasso curto no começo ou depois de outro curto é a parte final do compasso.
      const completa = i > 0 && real[i - 1] < mbs[i - 1].calculateDuration(false) && real[i - 1] + r === previsto && !segundaMetade(i - 1);
      mb.anacrusisOffset = r < previsto && (i === 0 || completa) ? previsto - r : 0;
      mb.start = inicio; inicio += r;
      for (const f of score.tracks) for (const p of f.staves) {
        const c = p.bars[i];
        if (c) for (const v of c.voices) if (v.beats.length === 1 && (v.beats[0].isFullBarRest || v.beats[0].isEmpty)) v.beats[0].playbackDuration = r;
      }
    });
    function segundaMetade(i) { return mbs[i].anacrusisOffset > 0; }
  }

  /* ---------- textos ---------- */
  /* Quando as notas de uma voz passam para a outra pauta, sobram pausas vazias marcadas como unidas por barra.
     Se parte delas é de quiáltera, o alphaTab 1.9.0 para com erro e a partitura não aparece.
     Pausas seguidas não precisam de barra: separar uma da outra evita o erro e não muda nota nenhuma. */
  function separarPausas(score) {
    for (const f of score.tracks) for (const st of f.staves) for (const b of st.bars) for (const v of b.voices)
      v.beats.forEach((x, i) => { const y = v.beats[i + 1]; if (x.isRest && y && y.isRest) x.beamingMode = 1; });
  }

  function limparTexto(s) {
    if (!s || !/[<&]/.test(s)) return s;
    return s.replace(/<sym>[^<]*<\/sym>/gi, "").replace(/<\/?[a-z][^<>]*>/gi, "")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  }
  function limparTextos(score) {
    for (const mb of score.masterBars) {
      if (mb.section) { mb.section.text = limparTexto(mb.section.text); mb.section.marker = limparTexto(mb.section.marker); }
      for (const a of mb.tempoAutomations) a.text = limparTexto(a.text);
    }
    for (const f of score.tracks) for (const p of f.staves) {
      cadaTempo(p, t => {
        if (t.text) t.text = limparTexto(t.text) || null;
        if (t.lyrics) t.lyrics = t.lyrics.map(limparTexto);
      });
      if (p.chords) for (const c of p.chords.values()) c.name = limparTexto(c.name);
    }
  }

  /* ---------- andamento ---------- */
  const ANDAMENTOS = [ // do nome mais específico para o mais geral
    [/prestissimo/, 200], [/allegrissimo/, 176], [/allegro (assai|vivace|molto)|molto allegro|vivacissimo/, 152], [/allegro (moderato|ma non)/, 116],
    [/allegretto/, 108], [/andantino|poco andante/, 84], [/larghetto|adagietto/, 66], [/andante (sostenuto|cantabile)/, 68], [/molto adagio|adagio assai/, 46],
    [/presto|schnell|rasch|rapide/, 176], [/vivace|vivo|lebhaft|\bvif\b/, 152], [/allegro|\banime|animato|\bgai\b/, 132],
    [/moderato|moderement|massig|tempo di (minuet|valse|valzer)|menuett?o?\b|minuet/, 112], [/andante|gehend|allant/, 76],
    [/lent|langsam/, 60], [/adagio/, 58], [/largo|\bgrave\b|lento/, 50], [/polonaise|mazurka|chacon|ciacona|passaca/, 96]
  ];
  function lerAndamento(s) {
    const t = simples(s);
    if (!t || t.length > 60 || /rit|rall|accel|tempo i\b|a tempo/.test(t) && !/^(allegr|andant|adagi|lent|larg|prest|viv|moder)/.test(t)) return null;
    const a = ANDAMENTOS.find(([r]) => r.test(t));
    return a ? a[1] : null;
  }
  // Devolve null se o arquivo já diz o andamento, ou { bpm, motivo } com o valor sugerido.
  function acertarAndamento(score, AT, bpmCatalogo) {
    const mbs = score.masterBars, todos = mbs.flatMap(m => m.tempoAutomations);
    const falta = !todos.length || (todos.length === 1 && !todos[0].isVisible && todos[0].value === 120);
    const criar = (mb, r, v) => { const a = AT.model.Automation.buildTempoAutomation(false, r, v, 2, false); mb.tempoAutomations.push(a); };
    let sugerido = null;
    if (falta) {
      const achados = [];
      for (const mb of mbs) {
        let v = mb.section && (lerAndamento(mb.section.text) || lerAndamento(mb.section.marker));
        for (const f of score.tracks) for (const p of f.staves) for (const voz of p.bars[mb.index]?.voices || []) for (const t of voz.beats) v = v || lerAndamento(t.text);
        if (v) achados.push([mb, v]);
      }
      const escrito = achados.length && achados[0][0].index < 4 ? achados[0][1] : 0;
      const valor = +bpmCatalogo > 0 ? +bpmCatalogo : escrito || lerAndamento(score.title) || lerAndamento(score.subTitle) || 100;
      sugerido = { bpm: valor, motivo: +bpmCatalogo > 0 ? "catalogo" : escrito ? "escrito" : "padrao" };
      mbs[0].tempoAutomations = [];
      criar(mbs[0], 0, valor);
      const escala = escrito ? valor / escrito : 1;
      for (const [mb, v] of achados) if (mb.index >= 4) criar(mb, 0, Math.round(v * escala));
    }
    // Vários andamentos no mesmo compasso ficam escritos um sobre o outro: mostra só um.
    for (const mb of mbs) {
      const vistos = mb.tempoAutomations.filter(a => a.isVisible);
      if (vistos.length < 2) continue;
      const noInicio = vistos.filter(a => a.ratioPosition === 0), fica = noInicio.length ? noInicio[noInicio.length - 1] : vistos[0];
      for (const a of vistos) if (a !== fica) a.isVisible = false;
      // Dois valores no mesmo ponto: vale o último, como a reprodução já faz.
    }
    return sugerido;
  }

  /* ---------- nomes das partes ---------- */
  const ehSolo = nome => /\bsolo\b|\bsolista\b/.test(simples(nome));
  function nomeParte(nome, programa) {
    const t = simples(nome).replace(/\s+/g, " ").trim();
    const n = (/(?:^|[\s.])(\d{1,2}|i{1,3}|iv)\.?$/.exec(t) || [])[1];
    const num = n ? " " + ({ i: 1, ii: 2, iii: 3, iv: 4 }[n] || n) : "";
    const pares = [
      [/viola da gamba|gamba/, "Viola da gamba"], [/violonc|\bcello|\bvc\b/, "Violoncelo"], [/contrab|double bass/, "Contrabaixo"],
      [/viol[io]n|violine|geige|violon|housle|バイオリン|ヴァイオリン|^vl?n\b|^vl\b/, "Violino"], [/^violas?\b|bratsche|^vla\b|^alto$/, "Viola"],
      [/pian|klavi|zongora|flugel|vleugel|ハーフシーコート|^pf\b|^pno\b|ヒアノ|ピアノ/, "Piano"], [/harpsi|cembalo|clavec|cravo/, "Cravo"], [/organ|orgel|orgue|orgao/, "Órgão"],
      [/guit|chitarra|gitarre|キター|ギター|violao/, "Violão"], [/flut|flauta/, "Flauta"], [/oboe/, "Oboé"], [/clarin/, "Clarinete"], [/fagot|bassoon/, "Fagote"],
      [/voice|voz|gesang|canto|vocal|soprano|chant/, "Voz"], [/drum|percus|bateria/, "Percussão"], [/bass|baixo/, "Baixo"]
    ];
    const cru = String(nome || "").toLowerCase();
    const p = pares.find(([r]) => r.test(t) || r.test(cru));
    if (p) return p[1] + (ehSolo(nome) ? " solo" : num);
    const porSom = programa < 8 ? "Piano" : programa === 40 ? "Violino" : programa >= 24 && programa < 32 ? "Violão" : "";
    if (!t || /^(track|part|parte|instrument|staff|musicxml)\b/.test(t) || !/[a-z]/.test(t)) return (porSom || "Parte") + num;
    return String(nome).trim();
  }

  raiz.Arrumar = {
    // xml é opcional: o texto dado por lerXml, usado só para as claves.
    estrutura(score, xml) { if (xml) try { acertarClaves(score, xml); } catch (e) { console.warn("Claves:", e.message); } for (const f of score.tracks) juntarTablatura(f); acertarCompassos(score); separarPausas(score); limparTextos(score); },
    lerXml,
    andamento: acertarAndamento, nomeParte, limparTexto, lerAndamento
  };
})(typeof window === "undefined" ? globalThis : window);
