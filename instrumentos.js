/* Troca dos instrumentos que tocam a peça. A partitura na tela não muda:
   a troca é feita só na lista de notas enviada ao sintetizador. */
(function (raiz) {
  "use strict";
  const OPCOES = {
    piano: { nome: "Piano", programa: 0, de: 21, ate: 108, no: "no piano" },
    violino1: { nome: "Violino 1", programa: 40, de: 55, ate: 105, no: "no violino" },
    violino2: { nome: "Violino 2", programa: 110, de: 55, ate: 105, no: "no violino" },
    violao: { nome: "Violão", programa: 24, de: 40, ate: 84, no: "no violão" }
  };
  const doPrograma = p => Object.keys(OPCOES).find(k => OPCOES[k].programa === p) || null;
  const ehNota = e => e.noteKey !== undefined;

  // Só dá para trocar quando cada parte tem seu próprio canal.
  function podeTrocar(score) {
    const vistos = new Set();
    for (const t of score.tracks) {
      if (t.staves.some(p => p.isPercussion)) return false;
      const c = new Set([t.playbackInfo.primaryChannel, t.playbackInfo.secondaryChannel]);
      for (const x of c) { if (vistos.has(x)) return false; vistos.add(x); }
    }
    return score.tracks.length <= 4;
  }
  function eventosDaDireita(score, AT, settings) {
    const guarda = score.tracks.map(t => t.staves);
    try {
      for (const t of score.tracks) t.staves = [t.staves[0]];
      const arq = new AT.midi.MidiFile(), g = new AT.midi.MidiFileGenerator(score, settings, new AT.midi.AlphaSynthMidiFileHandler(arq));
      g.applyTranspositionPitches = false; g.generate();
      return arq;
    } finally { score.tracks.forEach((t, i) => { t.staves = guarda[i]; }); }
  }
  // Alcance das notas de cada parte, como soam. direita: conta só a primeira pauta.
  function alcance(score, parte, direita) {
    let de = 999, ate = 0; const notas = [];
    const pautas = score.tracks[parte].staves;
    for (const p of direita ? pautas.slice(0, 1) : pautas) for (const c of p.bars) for (const v of c.voices) for (const t of v.beats) for (const n of t.notes) {
      if (n.isTieDestination || n.isPercussion) continue;
      de = Math.min(de, n.realValue); ate = Math.max(ate, n.realValue); notas.push(n.realValue);
    }
    return { de, ate, notas };
  }
  // Situação de um instrumento para uma parte: notas fora do alcance e oitava que resolve.
  function situacao(score, parte, id, oitava) {
    const o = OPCOES[id], direita = id !== "piano" && score.tracks[parte].staves.length > 1;
    if (!o) return { direita: false, fora: 0, oitava: 0 };
    const a = alcance(score, parte, direita), d = 12 * (oitava || 0);
    const fora = a.notas.filter(n => n + d < o.de || n + d > o.ate).length;
    const cabe = [1, -1, 2, -2].find(x => a.de + 12 * x >= o.de && a.ate + 12 * x <= o.ate);
    return { direita, fora, total: a.notas.length, oitava: a.notas.some(n => n < o.de || n > o.ate) && cabe || 0 };
  }
  /* Reescreve as notas que serão tocadas.
     escolhas[i] = { som, junto, oitava } em que som e junto são nomes de OPCOES ou null.
     Devolve os canais usados, para acertar os volumes. */
  function aplicar(midi, score, escolhas, AT, settings) {
    const canais = [];
    if (!podeTrocar(score)) return canais;
    const trilha = midi.tracks.find(t => t.events.some(ehNota)) || midi.tracks[0];
    if (!trilha) return canais;
    const usados = new Set([9]);
    for (const t of score.tracks) { usados.add(t.playbackInfo.primaryChannel); usados.add(t.playbackInfo.secondaryChannel); }
    const alturas = AT.midi.MidiFileGenerator.buildTranspositionPitches(score, settings);
    let direita = null;
    const saida = [];
    const doParte = e => e.track >= 0 && e.track < score.tracks.length;
    const notasPorParte = score.tracks.map(() => ({ inteira: [], direita: null }));
    for (const e of trilha.events) if (ehNota(e) && doParte(e)) notasPorParte[e.track].inteira.push(e); else saida.push(e);
    const pegar = (i, soDireita) => {
      if (!soDireita) return notasPorParte[i].inteira;
      if (!direita) direita = eventosDaDireita(score, AT, settings);
      const salto = midi.tickShift - direita.tickShift;
      return notasPorParte[i].direita || (notasPorParte[i].direita = direita.tracks.flatMap(t => t.events).filter(e => ehNota(e) && e.track === i).map(e => { e.tick += salto; return e; }));
    };
    const copiar = (e, canal, soma) => {
      const n = Object.assign(Object.create(Object.getPrototypeOf(e)), e);
      n.channel = canal; n.noteKey = e.noteKey + soma; return n;
    };
    score.tracks.forEach((t, i) => {
      const esc = escolhas[i] || {}, info = t.playbackInfo, soma = 12 * (esc.oitava || 0), transp = alturas.get(info.primaryChannel) || 0;
      const cabe = (id, tecla) => !OPCOES[id] || (tecla + transp + soma >= OPCOES[id].de && tecla + transp + soma <= OPCOES[id].ate);
      const varias = t.staves.length > 1, trocado = esc.som && esc.som !== esc.original;
      const base = pegar(i, trocado && varias && esc.som !== "piano");
      for (const e of base) if (!trocado && !soma || cabe(esc.som, e.noteKey)) saida.push(soma ? copiar(e, e.channel, soma) : e);
      if (esc.som) for (const e of saida) if (e.program !== undefined && (e.channel === info.primaryChannel || e.channel === info.secondaryChannel)) e.program = OPCOES[esc.som].programa;
      canais.push({ canal: info.primaryChannel, parte: i, som: esc.som, dupla: !!esc.junto });
      if (info.secondaryChannel !== info.primaryChannel) canais.push({ canal: info.secondaryChannel, parte: i, som: esc.som, dupla: !!esc.junto });
      if (!esc.junto || esc.junto === esc.som) return;
      let livre = 0; while (usados.has(livre)) livre++;
      if (livre > 15) return;
      usados.add(livre);
      // O segundo som recebe os mesmos ajustes do canal original e as mesmas notas.
      for (const e of trilha.events) if (!ehNota(e) && e.channel === info.primaryChannel) {
        const c = Object.assign(Object.create(Object.getPrototypeOf(e)), e); c.channel = livre;
        if (c.program !== undefined) c.program = OPCOES[esc.junto].programa;
        saida.push(c);
      }
      for (const e of pegar(i, varias && esc.junto !== "piano")) if (cabe(esc.junto, e.noteKey)) saida.push(copiar(e, livre, soma + transp));
      canais.push({ canal: livre, parte: i, som: esc.junto, dupla: true });
    });
    // Ordena por tempo. No mesmo instante, o que não é nota vem antes e a ordem original é mantida.
    const ordem = saida.map((e, k) => [e, k, ehNota(e) ? 1 : e.type === AT.midi.MidiEventType?.EndOfTrack ? 2 : 0]);
    ordem.sort((a, b) => a[0].tick - b[0].tick || a[2] - b[2] || a[1] - b[1]);
    trilha.events.splice(0, trilha.events.length);
    for (const [e] of ordem) trilha.events.push(e);
    return canais;
  }
  raiz.Instrumentos = { OPCOES, doPrograma, podeTrocar, situacao, aplicar };
})(typeof window === "undefined" ? globalThis : window);
