/* Sons dos instrumentos: baixa só o que a peça usa, guarda para as próximas peças
   e acrescenta um pouco de som de sala. Usa config.js. */
window.Som = (function () {
  "use strict";
  const aqui = new URL(".", document.currentScript.src).href;
  const RESERVA = "lib/alphatab-1.9.0/soundfont/sonivox.sf3";
  const METRONOMO = "sons/metronomo.sf3";
  const guardados = new Map();   // endereço -> bytes
  let volumeFinal = 1, sala = 0.16, ultima = null;

  async function baixar(caminho, aoReceber) {
    const url = new URL(caminho, aqui).href;
    if (guardados.has(url)) return guardados.get(url);
    const r = await fetch(url);
    if (!r.ok) throw new Error("HTTP " + r.status + " em " + caminho);
    const total = r.headers.get("content-encoding") ? 0 : +r.headers.get("content-length") || 0;
    let dados;
    if (r.body && total) {
      const leitor = r.body.getReader(), partes = [];
      let n = 0;
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) break;
        partes.push(value); n += value.length;
        if (aoReceber) aoReceber(caminho, n, total);
      }
      dados = new Uint8Array(n); n = 0;
      for (const p of partes) { dados.set(p, n); n += p.length; }
    } else dados = new Uint8Array(await r.arrayBuffer());
    if (String.fromCharCode(...dados.subarray(0, 4)) !== "RIFF") throw new Error("Som inválido em " + caminho);
    guardados.set(url, dados);
    return dados;
  }

  // programas: números dos instrumentos da peça. Devolve { bancos, reserva }.
  // O último banco da lista tem preferência, por isso a reserva vem primeiro.
  async function preparar(programas, percussao, aoProgredir, escolha) {
    const mapa = escolha || (window.CONFIG && CONFIG.sons) || {};
    const bons = [...new Set(programas.filter(p => mapa[p]))];
    let simples = percussao || programas.some(p => !mapa[p]);
    const andamento = new Map();
    const aviso = (c, n, t) => {
      andamento.set(c, [n, t]);
      let a = 0, b = 0;
      for (const [x, y] of andamento.values()) { a += x; b += y; }
      if (aoProgredir) aoProgredir(a, b);
    };
    const r = await Promise.allSettled(bons.map(p => baixar(mapa[p], aviso)));
    const bancos = [];
    r.forEach(x => { if (x.status === "fulfilled") bancos.push(x.value); else console.warn("Som:", x.reason.message); });
    const falhou = bancos.length < bons.length;
    let base;
    if (!simples && !falhou) base = await baixar(METRONOMO).catch(() => null);
    if (!base) { simples = true; base = await baixar(RESERVA, aviso); }
    ajustarVolume(bancos.length ? programas : []);
    return { bancos: [base, ...bancos], reserva: falhou };
  }

  // Baixa um som escolhido depois que a peça já abriu.
  async function extra(programa, aoProgredir) {
    const mapa = (window.CONFIG && CONFIG.sons) || {};
    if (!mapa[programa]) throw new Error("Sem som para o programa " + programa);
    return baixar(mapa[programa], (c, n, t) => aoProgredir && aoProgredir(n, t));
  }
  // Volume que deixa cada som com a mesma força, medido nos arquivos.
  const FORCA = { 0: 2.8, 40: 2, 110: 2, 24: 2.1 };
  function ajustarVolume(programas) {
    volumeFinal = !programas.length ? 1.55 : programas.includes(40) || programas.includes(110) ? 2 : programas.includes(24) ? 2.1 : programas.includes(0) ? 2.8 : 1;
    if (ultima) ultima.entrada.gain.value = volumeFinal;
  }
  // Dois sons na mesma melodia: cada um toca mais baixo, para a soma ficar no nível normal.
  const volumeDupla = programa => 0.7 * (FORCA[programa] || 2) / volumeFinal;

  // Vozes de um hino com instrumentos diferentes: acerta a força de cada som.
  const volumeMistura = programa => Math.min(1, 0.75 * (FORCA[programa] || 2) / volumeFinal);

  /* A alphaTab liga o som direto na saída. Aqui entra uma mesa simples no meio:
     volume, som de sala e um limitador contra distorção. */
  function mesa(ctx) {
    const entrada = ctx.createGain(), seco = ctx.createGain(), molhado = ctx.createGain(), eco = ctx.createConvolver();
    const limite = ctx.createDynamicsCompressor(), saida = ctx.createGain();
    entrada.gain.value = volumeFinal; molhado.gain.value = sala;
    limite.threshold.value = -4; limite.knee.value = 0; limite.ratio.value = 20; limite.attack.value = 0.002; limite.release.value = 0.15;
    saida.gain.value = 0.75; // desconta o ganho automático do limitador
    const s = ctx.sampleRate, n = Math.floor(s * 1.5), b = ctx.createBuffer(2, n, s);
    let semente = 7;
    const acaso = () => (semente = semente * 16807 % 2147483647) / 1073741824 - 1;
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c), inicio = Math.floor(s * (0.012 + c * 0.003));
      let f = 0;
      for (let i = inicio; i < n; i++) {
        const t = (i - inicio) / s, corte = 0.12 + 0.45 * Math.exp(-t * 3); // os agudos somem antes, como em uma sala
        f += corte * (acaso() - f);
        d[i] = f * Math.exp(-t * 4.6) * Math.min(1, t / 0.008);
      }
    }
    eco.normalize = true; eco.buffer = b;
    entrada.connect(seco); seco.connect(limite);
    entrada.connect(eco); eco.connect(molhado); molhado.connect(limite);
    limite.connect(saida); original.call(saida, ctx.destination);
    return (ultima = { entrada, molhado, saida, ctx });
  }
  const mesas = new WeakMap(), original = window.AudioNode && AudioNode.prototype.connect;
  if (original) AudioNode.prototype.connect = function (destino, ...resto) {
    const doTocador = (window.AudioWorkletNode && this instanceof AudioWorkletNode) || (window.ScriptProcessorNode && this instanceof ScriptProcessorNode);
    if (doTocador && destino instanceof AudioDestinationNode) {
      const ctx = this.context;
      try {
        if (!mesas.has(ctx)) mesas.set(ctx, mesa(ctx));
        return original.call(this, mesas.get(ctx).entrada);
      } catch (e) { console.warn("Mesa de som:", e.message); }
    }
    return original.call(this, destino, ...resto);
  };
  function comSala(ligar) { sala = ligar ? 0.16 : 0; if (ultima) ultima.molhado.gain.value = sala; }

  return { preparar, extra, ajustarVolume, volumeDupla, volumeMistura, comSala, get mesa() { return ultima; }, get metronomo() { return Math.min(1, 1.2 / volumeFinal); } };
})();
