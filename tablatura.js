/* Calcula corda e casa quando a peça de violão não traz tablatura.
   É uma sugestão automática: a página avisa isso para quem está lendo.
   Procura o melhor caminho para a mão na peça inteira, contando as notas que ainda
   estão presas. Onde não existe posição tocável, deixa a tablatura em branco. */
(function (raiz) {
  "use strict";
  const PADRAO = [64, 59, 55, 50, 45, 40];   // da corda mais aguda para a mais grave
  const RE_GRAVE = [64, 59, 55, 50, 45, 38]; // sexta corda em ré
  const LARGURA = 40;                        // caminhos mantidos a cada passo
  const abertura = casas => { let a = 99, b = 0; for (const c of casas) if (c > 0) { a = Math.min(a, c); b = Math.max(b, c); } return b ? [b - a, a] : [0, 0]; };
  const LIMITE = 4; // casas de abertura da mão
  const limite = () => LIMITE;

  // Todas as formas de tocar as alturas juntas, respeitando a abertura da mão.
  function formas(alturas, afinacao) {
    const lista = [];
    (function tentar(i, usadas, atual, a, b) {
      if (i === alturas.length) { lista.push(atual.slice()); return; }
      for (let c = 0; c < afinacao.length; c++) {
        const casa = alturas[i] - afinacao[c];
        if (casa < 0 || casa > 19 || usadas & (1 << c)) continue;
        const na = casa ? Math.min(a, casa) : a, nb = casa ? Math.max(b, casa) : b;
        if (nb && nb - na > limite(na)) continue;
        atual.push({ c, casa });
        tentar(i + 1, usadas | (1 << c), atual, na, nb);
        atual.pop();
      }
    })(0, 0, [], 99, 0);
    return lista;
  }

  function calcular(pauta) {
    const grupos = [];
    let grave = 200, aguda = 0;
    for (const compasso of pauta.bars) {
      const porInicio = new Map();
      for (const voz of compasso.voices) for (const tempo of voz.beats) for (const nota of tempo.notes) {
        if (nota.isPercussion || nota.isStringed) return null;
        const altura = nota.realValue, inicio = compasso.masterBar.start + tempo.playbackStart;
        grave = Math.min(grave, altura); aguda = Math.max(aguda, altura);
        const chave = inicio + (tempo.graceType ? "g" + tempo.index : "");
        if (!porInicio.has(chave)) porInicio.set(chave, { inicio, ordem: tempo.graceType ? 0 : 1, compasso: compasso.index, notas: [] });
        porInicio.get(chave).notas.push({ nota, tempo, altura, fim: inicio + (tempo.graceType ? 0 : tempo.playbackDuration) });
      }
      grupos.push(...[...porInicio.values()].sort((a, b) => a.inicio - b.inicio || a.ordem - b.ordem));
    }
    const afinacao = grave >= 40 ? PADRAO : RE_GRAVE;
    if (!grupos.length || grave < afinacao[5] || aguda > 83) return null;

    const memoria = new Map(), soltas = new Set();
    // caminho: { custo, mao, presas:[{c,casa,fim}], anterior, itens }
    let caminhos = [{ custo: 0, mao: 1, presas: [], anterior: null, itens: null, notaPara: null }];
    for (const g of grupos) {
      const ligadas = g.notas.filter(n => n.nota.isTieDestination && n.nota.tieOrigin);
      const livres = g.notas.filter(n => !ligadas.includes(n));
      const alturas = [...new Set(livres.map(n => n.altura))].sort((a, b) => b - a), chave = alturas.join();
      if (!memoria.has(chave)) memoria.set(chave, alturas.length > 6 ? [] : formas(alturas, afinacao));
      const opcoes = memoria.get(chave), novos = [];
      if (alturas.length && !opcoes.length) g.impossivel = true;
      for (const cam of caminhos) {
        const vivas = cam.presas.filter(p => p.fim > g.inicio + 2);
        // Notas ligadas continuam na mesma corda.
        for (const n of ligadas) { const p = cam.presas.find(q => q.altura === n.altura && q.fim >= g.inicio - 2); if (p) { const i = vivas.indexOf(p); const nova = { ...p, fim: n.fim }; if (i >= 0) vivas[i] = nova; else vivas.push(nova); } }
        const andar = (itens, base) => {
          let presas = vivas, custo = cam.custo + base, corta = 0;
          if (itens.length) {
            const usadas = new Set(itens.map(i => i.c));
            corta = presas.filter(p => usadas.has(p.c)).length;
            presas = presas.filter(p => !usadas.has(p.c));
            // Se a mão não alcança as notas presas, elas são soltas antes. Isso custa caro.
            let [ab, menor] = abertura([...itens.map(i => i.casa), ...presas.map(p => p.casa)]);
            while (ab > limite(menor) && presas.some(p => p.casa > 0)) {
              const meio = itens.filter(i => i.casa > 0).reduce((s, i, _, l) => s + i.casa / l.length, 0) || cam.mao;
              const longe = presas.filter(p => p.casa > 0).sort((a, b) => Math.abs(b.casa - meio) - Math.abs(a.casa - meio))[0];
              presas = presas.filter(p => p !== longe); corta++;
              [ab, menor] = abertura([...itens.map(i => i.casa), ...presas.map(p => p.casa)]);
            }
            const mao = menor || cam.mao, dedos = itens.filter(i => i.casa > 0);
            const distintas = new Set([...dedos.map(i => i.casa), ...presas.filter(p => p.casa > 0).map(p => p.casa)]).size;
            custo += corta * 30 + Math.abs(mao - cam.mao) * 1.6 + ab * 1.2 + distintas * 0.4 + dedos.reduce((s, i) => s + i.casa * 0.35, 0) + (menor > 12 ? (menor - 12) * 3 : 0);
            novos.push({ custo, mao, corta: corta > 0, anterior: cam, itens, presas: presas.concat(itens.map(i => ({ ...i, altura: i.altura, fim: i.fim }))) });
          } else novos.push({ custo, mao: cam.mao, anterior: cam, itens, presas });
        };
        if (!opcoes.length || !alturas.length) andar([], 0);
        else for (const o of opcoes) andar(o.map((x, i) => ({ ...x, altura: alturas[i], fim: Math.max(...livres.filter(n => n.altura === alturas[i]).map(n => n.fim)) })), 0);
      }
      novos.sort((a, b) => a.custo - b.custo);
      caminhos = []; const vistos = new Set();
      for (const n of novos) {
        const k = n.mao + "|" + n.presas.map(p => p.c + ":" + p.casa + ":" + p.fim).sort().join();
        if (vistos.has(k)) continue;
        vistos.add(k); caminhos.push(n);
        if (caminhos.length >= LARGURA) break;
      }
      g.livres = livres; g.ligadas = ligadas;
    }
    const passos = [];
    for (let c = caminhos[0]; c.anterior; c = c.anterior) passos.push(c);
    passos.reverse();

    pauta.stringTuning.tunings = afinacao.slice();
    pauta.stringTuning.finish();
    const feitas = new Map(), semPosicao = new Set(), encurtadas = new Set();
    const marcar = (n, item) => {
      n.nota.string = 6 - item.c; // na alphaTab a corda 1 é a mais grave
      n.nota.fret = item.casa + pauta.transpositionPitch;
      n.tempo.noteStringLookup.set(n.nota.string, n.nota);
      feitas.set(n.nota, item);
    };
    grupos.forEach((g, i) => {
      if (g.impossivel) semPosicao.add(g.compasso);
      if (passos[i].corta) encurtadas.add(g.compasso);
      for (const n of g.livres) { const item = passos[i].itens.find(x => x.altura === n.altura); if (item) marcar(n, item); }
      // Nota ligada que a mão já soltou, por corda ocupada ou distância, fica sem número.
      const juntas = g.livres.map(n => feitas.get(n.nota)).filter(Boolean);
      for (const n of g.ligadas) {
        const item = feitas.get(n.nota.tieOrigin);
        if (!item) continue;
        const cabe = !juntas.some(x => x.c === item.c && x.casa !== item.casa) && abertura([...juntas, item].map(x => x.casa))[0] <= LIMITE;
        if (cabe) { marcar(n, item); juntas.push(item); } else encurtadas.add(g.compasso);
      }
    });
    if (!feitas.size) { pauta.stringTuning.tunings = []; pauta.stringTuning.finish(); return null; }
    return { semPosicao: [...semPosicao], encurtadas: [...encurtadas] };
  }
  raiz.calcularTablatura = calcular;
})(typeof window === "undefined" ? globalThis : window);
