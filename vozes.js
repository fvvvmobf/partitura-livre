/* Hinos a quatro vozes: descobre onde está cada voz e toca cada uma em um canal próprio.
   Assim dá para ouvir só uma, ou destacar uma, mudando apenas o volume dos canais. */
(function (raiz) {
  "use strict";
  const NOMES = { soprano: "Soprano", contralto: "Contralto", tenor: "Tenor", baixo: "Baixo" };
  const ehNota = e => e.noteKey !== undefined;
  const inteiro = v => (typeof v === "number" || typeof v === "string") && /^\d{1,3}$/.test(String(v)) ? Number(v) : NaN;

  /* mapa: { soprano: { parte, pauta, voz }, contralto, tenor, baixo }.
     "voz" é o número da voz no MusicXML. Parte e pauta contam a partir de 1 (ou de 0, se algum valor for 0).
     Devolve null quando alguma voz não está separada em todos os compassos. Nesse caso o controle não aparece. */
  function ler(score, mapa) {
    const nao = m => { console.warn("Vozes:", m); return null; };
    if (!mapa || typeof mapa !== "object" || Array.isArray(mapa)) return null;
    const l = Object.keys(NOMES).map(id => { const m = mapa[id] || {}; return { id, nome: NOMES[id], parte: inteiro(m.parte), pauta: inteiro(m.pauta), voz: inteiro(m.voz) }; });
    if (l.some(v => Number.isNaN(v.parte + v.pauta + v.voz))) return nao("mapa incompleto");
    for (const c of ["parte", "pauta"]) { const base = l.some(v => v[c] === 0) ? 0 : 1; for (const v of l) v[c] -= base; }
    for (const v of l) {
      v.staff = score.tracks[v.parte] && score.tracks[v.parte].staves[v.pauta];
      if (!v.staff || v.staff.isPercussion) return nao("não achei a pauta de " + v.id);
    }
    // O tocador numera as vozes de cada pauta pela ordem dos números do arquivo.
    const chave = v => v.parte + "." + v.pauta;
    for (const v of l) {
      v.indice = l.filter(o => chave(o) === chave(v) && o.voz < v.voz).length;
      if (l.some(o => o !== v && chave(o) === chave(v) && o.voz === v.voz)) return nao("duas vozes no mesmo lugar");
    }
    const mapeadas = new Set(l.map(v => chave(v) + "." + v.indice));
    for (const p of new Set(l.map(v => v.parte))) for (const [i, st] of score.tracks[p].staves.entries()) for (const b of st.bars) for (const z of b.voices)
      if (!mapeadas.has(p + "." + i + "." + z.index) && z.beats.some(t => t.notes.length)) return nao("há notas fora das quatro vozes no compasso " + (b.index + 1));
    const soma = l.map(() => [0, 0]);
    for (let c = 0; c < score.masterBars.length; c++) {
      const dados = l.map(v => {
        const z = v.staff.bars[c] && v.staff.bars[c].voices[v.indice], t = z ? z.beats.filter(x => !x.graceType && !x.isEmpty) : [];
        return { t, cheio: t.some(x => x.isFullBarRest), dura: t.reduce((n, x) => n + x.displayDuration, 0) };
      });
      if (!dados.some(d => d.t.some(x => x.notes.length))) continue;
      const maior = Math.max(...dados.map(d => d.cheio ? 0 : d.dura));
      for (const [i, d] of dados.entries()) {
        // Voz que some no meio do compasso costuma ser uníssono ou acorde escrito em uma haste só.
        if (!d.cheio && d.dura < maior - 30) return nao(l[i].id + " não está escrito inteiro no compasso " + (c + 1));
        for (const x of d.t) {
          for (const n of x.notes) { soma[i][0] += n.realValue; soma[i][1]++; }
          if (x.notes.length < 2) continue;
          const par = dados.filter((o, j) => j !== i && chave(l[j]) === chave(l[i]));
          for (const o of par) if (o.cheio || o.t.some(y => y.isRest && y.displayStart < x.displayStart + x.displayDuration && x.displayStart < y.displayStart + y.displayDuration)) return nao("duas vozes em uma haste só no compasso " + (c + 1));
        }
      }
    }
    if (soma.some(s => !s[1])) return nao("há voz sem notas");
    const media = soma.map(([a, b]) => a / b);
    if (media.some((m, i) => i && m > media[i - 1] + 1)) return nao("as vozes parecem trocadas");
    return l;
  }

  const notasDa = v => v.staff.bars.flatMap(b => b.voices[v.indice] ? b.voices[v.indice].beats : []).flatMap(t => t.notes).filter(n => !n.isTieDestination).map(n => n.realValue);
  // Notas que o instrumento não alcança e, se existir, a oitava em que a voz inteira cabe.
  function situacao(v, opcao, oitava) {
    const l = notasDa(v), d = 12 * (oitava || 0), fora = l.filter(n => n + d < opcao.de || n + d > opcao.ate).length;
    const cabe = x => l.every(n => n + 12 * x >= opcao.de && n + 12 * x <= opcao.ate);
    return { fora, oitava: cabe(0) ? 0 : [1, -1, 2, -2].find(cabe) || 0 };
  }

  // Gera as notas de uma voz só, com a mesma ordem de compassos.
  function eventosDa(score, v, AT, settings) {
    const faixas = score.tracks.map(t => t.staves), vozes = v.staff.bars.map(b => b.voices);
    try {
      score.tracks.forEach((t, i) => { t.staves = i === v.parte ? [v.staff] : [t.staves[0]]; });
      v.staff.bars.forEach(b => { b.voices = b.voices[v.indice] ? [b.voices[v.indice]] : b.voices.slice(0, 1); });
      const arq = new AT.midi.MidiFile(), g = new AT.midi.MidiFileGenerator(score, settings, new AT.midi.AlphaSynthMidiFileHandler(arq));
      g.applyTranspositionPitches = false; g.generate();
      return arq;
    } finally { v.staff.bars.forEach((b, i) => { b.voices = vozes[i]; }); score.tracks.forEach((t, i) => { t.staves = faixas[i]; }); }
  }
  /* escolhas[i] = { som, oitava } de cada voz. Devolve o canal de cada voz. */
  function aplicar(midi, score, lista, escolhas, AT, settings, OPCOES) {
    const trilha = midi.tracks.find(t => t.events.some(ehNota)) || midi.tracks[0];
    if (!trilha) return [];
    const usados = new Set([9]), partes = new Set(lista.map(v => v.parte)), canais = [], novas = [];
    for (const t of score.tracks) { usados.add(t.playbackInfo.primaryChannel); usados.add(t.playbackInfo.secondaryChannel); }
    const alturas = AT.midi.MidiFileGenerator.buildTranspositionPitches(score, settings);
    lista.forEach((v, i) => {
      const e = escolhas[i], o = OPCOES[e.som], info = score.tracks[v.parte].playbackInfo;
      let canal = 0; while (usados.has(canal)) canal++;
      usados.add(canal);
      const soma = 12 * (e.oitava || 0) + (alturas.get(info.primaryChannel) || 0);
      const copia = x => { const n = Object.assign(Object.create(Object.getPrototypeOf(x)), x); n.channel = canal; return n; };
      for (const x of trilha.events) if (!ehNota(x) && x.channel === info.primaryChannel) { const n = copia(x); if (n.program !== undefined && o) n.program = o.programa; novas.push(n); }
      const arq = eventosDa(score, v, AT, settings), salto = midi.tickShift - arq.tickShift;
      for (const x of arq.tracks.flatMap(t => t.events)) if (ehNota(x) && x.track === v.parte) {
        const n = copia(x); n.tick += salto; n.noteKey += soma;
        if (!o || n.noteKey >= o.de && n.noteKey <= o.ate) novas.push(n);
      }
      canais.push({ canal, voz: i, som: e.som });
    });
    const saida = trilha.events.filter(x => !(ehNota(x) && partes.has(x.track))).concat(novas);
    const ordem = saida.map((e, k) => [e, k, ehNota(e) ? 1 : e.type === AT.midi.MidiEventType?.EndOfTrack ? 2 : 0]);
    ordem.sort((a, b) => a[0].tick - b[0].tick || a[2] - b[2] || a[1] - b[1]);
    trilha.events.splice(0, trilha.events.length);
    for (const [e] of ordem) trilha.events.push(e);
    return canais;
  }

  // Pinta a voz escolhida na partitura. As outras continuam pretas.
  function pintar(lista, escolhida, AT) {
    const M = AT.model, cor = M.Color.fromJson("#0B5FC4"), N = M.NoteSubElement, B = M.BeatSubElement;
    for (const v of lista) for (const b of v.staff.bars) for (const t of b.voices[v.indice] ? b.voices[v.indice].beats : []) {
      t.style = undefined; for (const n of t.notes) n.style = undefined;
      if (v.id !== escolhida) continue;
      t.style = new M.BeatStyle();
      for (const k of [B.StandardNotationStem, B.StandardNotationFlags, B.StandardNotationBeams, B.StandardNotationRests]) t.style.colors.set(k, cor);
      for (const n of t.notes) { n.style = new M.NoteStyle(); for (const k of [N.StandardNotationNoteHead, N.StandardNotationAccidentals]) n.style.colors.set(k, cor); }
    }
  }
  raiz.Vozes = { NOMES, ler, aplicar, situacao, pintar };
})(typeof window === "undefined" ? globalThis : window);
