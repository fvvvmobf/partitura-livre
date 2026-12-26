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

  /* ---------- solista à frente das cordas ---------- */
  /* Vale só para peça com uma parte "solo" e o resto de cordas, com ou sem canto. O canto fica como está. Calcula quanto cada parte soa e baixa as cordas
     nos trechos do solista, para o solo ficar uns ALVO decibéis acima da soma delas. Quando todos tocam juntos, a orquestra cresce.
     Usa o controle de volume do próprio MIDI. As notas, a ordem e as durações não mudam. */
  const ALVO = 5, JUNTOS = 0.7, MENOR = 0.13, PASSO = 960;
  // Medidas dos sons do site, por programa: tempo de ataque e de sobra em segundos, e nível em decibéis.
  const SOM = { 0: [0.01, 0.1, -24], 24: [0.01, 0.1, -21], 40: [0.15, 0.1, -18.7], 110: [0.07, 0.1, -19.6], 41: [0.1, 0.4, -22.6], 42: [0.1, 0.4, -21.2], 43: [0.1, 0.4, -21.2], 48: [0.1, 0.4, -21.2] };
  const ehCorda = n => /^(Violino|Viola|Violoncelo|Contrabaixo)( |$)/.test(n), ehVoz = n => /^(Voz|Soprano|Contralto|Tenor)( |$)/.test(n);
  function temSolista(nomes) {
    return nomes.length > 2 && nomes.filter(n => / solo$/.test(n)).length === 1 && nomes.every(n => ehCorda(n) || ehVoz(n)) && nomes.filter(ehCorda).length > 2;
  }
  function equilibrar(midi, score, nomes, AT) {
    if (!temSolista(nomes)) return false;
    const trilha = midi.tracks.find(t => t.events.some(ehNota));
    if (!trilha) return false;
    const solo = nomes.findIndex(n => / solo$/.test(n)), peso = nomes.map(n => /^Violino/.test(n) ? 1 : 0.6);
    // Tempo em segundos de cada momento.
    const ritmo = trilha.events.concat(...midi.tracks.filter(t => t !== trilha).map(t => t.events)).filter(e => e.beatsPerMinute).sort((a, b) => a.tick - b.tick);
    const marcas = []; let s = 0, antes = 0, bpm = ritmo.length ? ritmo[0].beatsPerMinute : 120;
    for (const e of ritmo) { s += (e.tick - antes) / 16 / bpm; antes = e.tick; bpm = e.beatsPerMinute; marcas.push([antes, s, bpm]); }
    const hora = t => { const m = marcas.findLast(x => x[0] <= t) || [0, 0, bpm]; return m[1] + (t - m[0]) / 16 / m[2]; };
    const programa = new Map(), base = new Map(), dono = new Map(), abertas = new Map(), notas = [];
    for (const e of trilha.events) {
      if (e.program !== undefined) programa.set(e.channel, e.program);
      else if (e.controller === 7 && !base.has(e.channel)) base.set(e.channel, e.value);
      if (!ehNota(e) || !(e.track >= 0 && e.track < nomes.length)) continue;
      if (ehVoz(nomes[e.track])) continue;
      dono.set(e.channel, e.track);
      const k = e.channel * 1000 + e.noteKey, fila = abertas.get(k) || abertas.set(k, []).get(k);
      if (e instanceof AT.midi.NoteOnEvent) { const n = { parte: e.track, em: e.tick, fim: e.tick, tecla: e.noteKey, forca: e.noteVelocity / 127, som: programa.get(e.channel) }; fila.push(n); notas.push(n); }
      else if (fila.length) fila.shift().fim = e.tick;
    }
    // Cada tempo é do solista, ou de todos juntos quando o solo e outra parte tocam a mesma linha, ou quando o solo descansa.
    const doSolista = new Set(notas.filter(n => n.parte === solo).map(n => n.em * 200 + n.tecla)), tempos = [];
    const novoTempo = () => ({ solo: 0, cordas: 0, soa: false, notas: nomes.map(() => 0), iguais: nomes.map(() => 0) });
    for (const n of notas) {
      const primeiro = Math.floor(n.em / PASSO), t = tempos[primeiro] ||= novoTempo();
      t.notas[n.parte]++;
      if (n.parte !== solo && doSolista.has(n.em * 200 + n.tecla)) t.iguais[n.parte]++;
      // Energia da nota, repartida pelos tempos em que ela soa.
      const [ataque, sobra, nivel] = SOM[n.som] || SOM[42], inicio = hora(n.em);
      const ate = d => { const x = Math.exp(-d / ataque); return d - 2 * ataque * (1 - x) + ataque / 2 * (1 - x * x) + sobra * (1 - x) ** 2; };
      let antes = 0;
      for (let i = primeiro; i === primeiro || i * PASSO < n.fim; i++) {
        const u = tempos[i] ||= novoTempo(), total = ate(hora(Math.min(n.fim, (i + 1) * PASSO)) - inicio), e = 10 ** (nivel / 10) * n.forca ** 2 * (total - antes);
        antes = total;
        if (n.parte === solo) { u.solo += e; if (i > primeiro) u.soa = true; } else u.cordas += e * peso[n.parte] ** 2;
      }
    }
    const doSolo = []; let agora = false, vazio = 0;
    for (let i = 0; i < tempos.length; i++) {
      const t = tempos[i];
      if (t && t.notas[solo]) {
        // Olha também os tempos vizinhos, para uma nota igual por acaso não contar.
        const perto = [tempos[i - 1], t, tempos[i + 1]].filter(Boolean), soma = (c, p) => perto.reduce((x, y) => x + y[c][p], 0), n = soma("notas", solo);
        agora = !nomes.some((_, p) => p !== solo && soma("iguais", p) > 0.6 * Math.max(n, soma("notas", p))); vazio = 0;
      }
      else if (!t || !t.soa) { if (++vazio > 1) agora = false; }
      doSolo[i] = agora;
    }
    // Trechos do solista, divididos em pedaços de até 8 tempos para acompanhar a música sem sobe e desce.
    const mudancas = [[0, JUNTOS]];
    for (let i = 0; i < doSolo.length;) {
      if (!doSolo[i]) { i++; continue; }
      let f = i; while (doSolo[f]) f++;
      const n = Math.max(1, Math.round((f - i) / 8)), pedacos = Array.from({ length: n }, (_, k) => {
        const de = i + Math.round((f - i) * k / n), ate = i + Math.round((f - i) * (k + 1) / n), l = tempos.slice(de, ate).filter(Boolean);
        return { de, solo: l.reduce((x, t) => x + t.solo, 0), cordas: l.reduce((x, t) => x + t.cordas, 0) };
      });
      pedacos.forEach((p, k) => {
        const v = p.solo && p.cordas ? Math.sqrt(p.solo / p.cordas) * 10 ** (-ALVO / 20) : 1, em = p.de * PASSO;
        mudancas.push([em, Math.min(JUNTOS, Math.max(MENOR, v))]);
      });
      // Volta para todos na primeira nota depois do trecho.
      if (f < doSolo.length) mudancas.push([f * PASSO, JUNTOS]);
      i = f;
    }
    const novos = [];
    for (const [canal, parte] of dono) if (parte !== solo) {
      let ultimo = -1;
      for (const [em, v] of mudancas) {
        const valor = Math.max(1, Math.round((base.get(canal) ?? 127) * Math.cbrt(v * peso[parte]))); // o MIDI eleva o volume ao cubo
        if (valor !== ultimo) novos.push(new AT.midi.ControlChangeEvent(parte, em, canal, 7, ultimo = valor));
      }
    }
    const ordem = [...trilha.events, ...novos].map((e, k) => [e, k, ehNota(e) ? 1 : e.type === AT.midi.MidiEventType?.EndOfTrack ? 2 : 0]);
    ordem.sort((a, b) => a[0].tick - b[0].tick || a[2] - b[2] || a[1] - b[1]);
    trilha.events.splice(0, trilha.events.length);
    for (const [e] of ordem) trilha.events.push(e);
    return true;
  }

  // Só dá para trocar quando cada parte tem seu próprio canal.
  function podeTrocar(score) {
    const vistos = new Set();
    for (const t of score.tracks) {
      if (t.staves.some(p => p.isPercussion)) return false;
      const c = new Set([t.playbackInfo.primaryChannel, t.playbackInfo.secondaryChannel]);
      for (const x of c) { if (vistos.has(x)) return false; vistos.add(x); }
    }
    return score.tracks.length <= 6;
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
  raiz.Instrumentos = { OPCOES, doPrograma, podeTrocar, temSolista, equilibrar, situacao, aplicar };
})(typeof window === "undefined" ? globalThis : window);
