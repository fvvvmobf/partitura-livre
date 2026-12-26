/* Ordem em que os compassos tocam: repetições, casas 1 e 2, D.C., D.S., Fine e Coda.
   O alphaTab 1.9.0 ignora o "al Fine" e o "al Coda" dos arquivos MusicXML e pula algumas casas.
   Aqui a ordem é calculada uma vez, e som, cursor e duração usam a mesma. */
(function (raiz) {
  "use strict";
  const FINE = 0, SEGNO = [1, 2], CODA = [3, 4], DC = [5, 6, 7, 8], DS = [9, 10, 11, 12, 13, 14, 15, 16], ATE_CODA = [17, 18];
  const PESADA = 6; // barra final (fina e grossa)

  /* Peças em que o arquivo escreve o salto de um jeito que só a leitura da partitura resolve.
     movimento: compasso em que começa um movimento sem barra dupla antes. inicio: para onde o D.C. volta.
     salto: D.C. escrito só em texto, [no fim do, volta ao, até o]. fixa: a ordem inteira, em trechos [de, até]. */
  const CASOS = {
    "violao-call-sonata-no-2-op-22": { movimento: 41 },
    "piano-beethoven-sinfonia-no-6-op-68-pastoral-3o-movimento-transcricao-de-liszt": { inicio: 1 }, // "D.C. il tutto"
    "violino-mozart-sonata-em-do-maior-k-14-violino-e-piano": { salto: [288, 249, 272] }, // "Menuetto I da capo"
    "violao-bach-gavota-da-suite-no-6-para-violoncelo-bwv-1012-versao-para-violao": { salto: [104, 1, 56] }, // "D.C. Gavotte I"
    "piano-rameau-les-niais-de-sologne": { fixa: [[1, 9], [1, 8], [10, 25], [1, 8], [26, 39], [1, 9]] }, // rondó com três casas
    "violao-joplin-bethena-valsa-ragtime-arranjo-para-violao": { fixa: [[1, 16], [1, 32], [1, 16]] }, // 33 a 35 são só uma variante sugerida
    "piano-nazareth-carioca-tango-brasileiro": { fixa: [[1, 17], [2, 16], [18, 50], [19, 49], [51, 51], [2, 16], [53, 69], [54, 68], [70, 78], [1, 16], [18, 18]] } // o "D.C. al Fine" do fim está cortado no arquivo
  };

  function calcular(score, id) {
    const mbs = score.masterBars, n = mbs.length, caso = CASOS[id] || {};
    if (caso.fixa) return caso.fixa.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i));
    const tem = (i, l) => { const d = mbs[i].directions; return !!d && (Array.isArray(l) ? l : [l]).some(x => d.has(x)); };
    const textos = i => {
      const t = [mbs[i].section && mbs[i].section.text, mbs[i].section && mbs[i].section.marker];
      for (const f of score.tracks) for (const p of f.staves) if (p.bars[i]) for (const v of p.bars[i].voices) for (const b of v.beats) if (b.text) t.push(b.text);
      return t.filter(Boolean).join(" | ").replace(/\s+/g, " ");
    };
    const casas_ = mbs.map(m => m.alternateEndings), casa = i => casas_[i], volta = i => mbs[i].repeatCount > 1;
    const pesada = i => caso.movimento === i + 2 || score.tracks.some(f => f.staves.some(p => p.bars[i] && p.bars[i].barLineRight === PESADA));

    /* Repetições: onde começa cada uma, onde fecha e quais casas tem. */
    const grupos = [];
    let abre = 0, marcada = false;
    for (let i = 0; i < n; i++) {
      if (mbs[i].isRepeatStart) { abre = i; marcada = true; }
      if (!volta(i)) { if (!marcada && pesada(i)) abre = i + 1; continue; }
      const g = { abre, fecha: i, fim: i, vezes: mbs[i].repeatCount, casas: null };
      // Uma casa aberta vale até a barra de repetição, mesmo que o arquivo só marque o começo.
      for (let k = i; k >= abre && !casa(i); k--) if (casa(k)) for (let x = k + 1; x <= i; x++) casas_[x] = casas_[k];
      if (casa(i)) {
        let a = i;
        while (a > abre && casa(a - 1) === casa(i)) a--;
        const casas = [{ de: a, ate: i, quais: casa(i), volta: true }];
        // Às vezes a barra de repetição está só no fim da segunda casa.
        while (casas[0].de > abre && casa(casas[0].de - 1)) {
          const b = casas[0].de - 1; let x = b;
          while (x > abre && casa(x - 1) === casa(b)) x--;
          casas.unshift({ de: x, ate: b, quais: casa(b), volta: true });
        }
        let j = i + 1;
        // Casas seguintes. A última pode vir sem fim no arquivo: vale o tamanho da primeira.
        while (j < n && casa(j) && !(casa(j) & casas[casas.length - 1].quais) && !mbs[j].isRepeatStart) {
          let b = j;
          while (b + 1 < n && !volta(b) && casa(b + 1) === casa(j) && !mbs[b + 1].isRepeatStart && b - j < i - a) b++;
          casas.push({ de: j, ate: b, quais: casa(j), volta: volta(b) });
          j = b + 1;
        }
        // Casa sem fim no arquivo: o leitor marca todos os compassos seguintes. Eles não são casa.
        for (const m = casas[casas.length - 1].quais; j < n && casa(j) === m; j++) casas_[j] = 0;
        // Casa 2 no mesmo compasso em que começa outra repetição: ele pertence à repetição nova.
        if (j < n && casa(j) && mbs[j].isRepeatStart) for (const m = casa(j); j < n && casa(j) === m; j++) casas_[j] = 0;
        g.casas = casas; g.fim = casas[casas.length - 1].ate; g.vezes = Math.max(g.vezes, ...casas.map(c => c.quais.toString(2).length));
      }
      grupos.push(g);
      i = g.fim; abre = i + 1; marcada = false;
    }

    /* Saltos. */
    const saltos = [];
    let fine = -1;
    for (let i = 0; i < n; i++) {
      const t = tem(i, FINE) || tem(i, DC) || tem(i, DS) || /\b(d\.? ?[cs]\.?\b|da capo|dal segno|fine)/i.test(textos(i)) ? textos(i) : "";
      const dc = tem(i, DC) || /\bd\. ?c\. al fine/i.test(t), ds = tem(i, DS);
      if (tem(i, FINE) || (!dc && /^\W*fine\W*$/i.test(t))) fine = i;
      if (!dc && !ds) continue;
      let alvo = -1;
      if (ds) { for (let k = i; k >= 0 && alvo < 0; k--) if (tem(k, SEGNO)) alvo = k; }
      if (alvo < 0) {
        // D.C. volta ao começo do movimento, e não ao começo de uma suíte inteira.
        const ate = fine >= 0 ? fine : i;
        alvo = 0;
        for (let k = 0; k < ate; k++) if (pesada(k) && !volta(k) && !casa(k) && !tem(k, FINE)) alvo = k + 1;
        if (caso.inicio) alvo = caso.inicio - 1;
      }
      let sai = -1, coda = -1, fim = -1;
      for (let k = alvo; k < i && sai < 0; k++) if (tem(k, ATE_CODA)) sai = k;
      // Há arquivos que marcam o "To Coda" com o mesmo sinal da Coda: um antes do salto e outro depois.
      if (sai < 0 && mbs.some((_, k) => k > i && tem(k, CODA))) for (let k = alvo; k < i && sai < 0; k++) if (tem(k, CODA)) sai = k;
      if (sai >= 0) {
        for (let k = i + 1; k < n && coda < 0; k++) if (tem(k, CODA)) coda = k;
        if (coda < 0) for (let k = i; k > sai && coda < 0; k--) if (tem(k, CODA)) coda = k;
        if (coda < 0 && i + 1 < n) coda = i + 1;
      }
      for (let k = i; k >= alvo; k--) if (k === fine) fim = k;
      const querFine = /al fine/i.test(t) && !/al coda/i.test(t);
      const s = { em: i, alvo };
      if (coda >= 0 && !(querFine && fim >= 0)) { s.sai = sai; s.coda = coda; } else if (fim >= 0) s.fim = fim;
      s.repete = /repeat.*(after|with|in) .*d\.? ?c/i.test(mbs.map((_, k) => textos(k)).join(" | "));
      saltos.push(s);
    }

    if (caso.salto) saltos.push({ em: caso.salto[0] - 1, alvo: caso.salto[1] - 1, fim: caso.salto[2] - 1 });

    /* Caminhada. Depois de um salto, as repetições não se repetem e vale a última casa,
       a não ser que o Fine ou o "To Coda" esteja em outra: então vale a casa que tem a marca. */
    const o = [], feitos = new Set();
    let i = 0, ativo = null, passe = new Map();
    const grupoDe = k => grupos.find(g => k >= g.abre && k <= g.fim);
    while (i < n && o.length < 20000) {
      const g = grupoDe(i), unica = ativo && !ativo.repete;
      const p = g ? (unica ? g.vezes : passe.get(g) || 1) : 1;
      let c = null;
      if (g && g.casas) {
        c = g.casas.find(x => i >= x.de && i <= x.ate);
        if (c) {
          const marca = unica && g.casas.find(x => [ativo.sai, ativo.fim].some(m => m >= x.de && m <= x.ate));
          const certa = marca ? marca : unica ? (g.casas.length > 1 ? g.casas[g.casas.length - 1] : null) : g.casas.find(x => x.quais & (1 << (p - 1))) || (g.casas.length > 1 ? g.casas[g.casas.length - 1] : null);
          if (!certa && p < g.vezes && !unica) { passe.set(g, p + 1); i = g.abre; continue; } // a casa só vale na próxima vez
          if (c !== certa) { i = certa && certa.de > i ? certa.de : c.ate + 1; continue; }
        }
      }
      o.push(i);
      if (ativo && ativo.sai === i) { i = ativo.coda; ativo = null; passe = new Map(); continue; }
      if (ativo && ativo.fim === i && !(ativo.repete && g && g.fecha === i && p < g.vezes)) { i = ativo.em + 1; ativo = null; passe = new Map(); continue; }
      if (g && !unica && p < g.vezes && (c ? c.volta && i === c.ate : i === g.fecha)) { passe.set(g, p + 1); i = g.abre; continue; }
      if (g && i >= g.fecha && !c) passe.delete(g);
      const s = saltos.find(x => x.em === i);
      if (s && !feitos.has(s) && !ativo) { feitos.add(s); ativo = s; passe = new Map(); i = s.alvo; continue; }
      if (ativo && ativo.em === i) { ativo = null; passe = new Map(); }
      i++;
    }
    return o;
  }

  /* Entrega a ordem ao gerador de som do alphaTab, que também monta o mapa do cursor. */
  const ordens = new WeakMap();
  function ligar(AT) {
    const G = AT.midi && AT.midi.MidiFileGenerator;
    if (!G || G.comOrdem) return !!G;
    // O nome interno muda na versão compactada: é o único método estático com 6 argumentos.
    const nomes = Object.getOwnPropertyNames(G).filter(k => typeof G[k] === "function" && G[k].length === 6);
    if (nomes.length !== 1) { console.warn("Ordem: versão diferente do alphaTab. Os saltos seguem a regra da biblioteca."); return false; }
    const original = G[nomes[0]];
    G[nomes[0]] = function (score, pontos, novos, porCompasso, porFaixas, fim) {
      const ordem = ordens.get(score);
      if (!ordem) return original.call(this, score, pontos, novos, porCompasso, porFaixas, fim);
      const reais = score.masterBars, vezes = new Map();
      // Uma fila simples, sem repetições nem saltos, em que cada item empresta os dados do compasso real.
      const fila = ordem.map(k => Object.create(reais[k], {
        repeatGroup: { value: { isClosed: false, closings: [] } }, repeatCount: { value: 0 }, alternateEndings: { value: 0 }, directions: { value: null }
      }));
      let anterior = null;
      return original.call(this, { tempo: score.tempo, masterBars: fila }, pontos, novos,
        (bar, _, tique, andamento) => {
          const real = Object.getPrototypeOf(bar), v = vezes.has(real) ? vezes.get(real) + 1 : 0;
          vezes.set(real, v); porCompasso(real, anterior, tique, andamento, v); anterior = real;
        },
        (indice, ...resto) => porFaixas(ordem[indice], ...resto), fim);
    };
    G.comOrdem = true;
    return true;
  }

  raiz.Ordem = { calcular, ligar, usar(score, id) { const o = calcular(score, id); ordens.set(score, o); return o; }, de: score => ordens.get(score) };
})(typeof window === "undefined" ? globalThis : window);
