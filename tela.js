/* Mantém a tela do aparelho acesa enquanto a música toca. O navegador solta sozinho quando a pessoa troca de aba ou de aplicativo, por isso o pedido é refeito na volta. */
window.TelaAcesa = (() => {
  "use strict";
  let tocando = false, trava = null, pedindo = false;
  async function acertar() {
    if (!navigator.wakeLock || pedindo) return;
    if (tocando && !trava && document.visibilityState === "visible") {
      pedindo = true;
      try {
        const t = await navigator.wakeLock.request("screen");
        trava = t; t.addEventListener("release", () => { if (trava === t) trava = null; });
      } catch { /* sem permissão ou bateria fraca: a tela segue o tempo normal do aparelho */ }
      pedindo = false;
      if (!tocando) acertar();
    } else if (!tocando && trava) { const t = trava; trava = null; t.release().catch(() => {}); }
  }
  document.addEventListener("visibilitychange", acertar);
  return { mudar(sim) { tocando = !!sim; acertar(); }, get acesa() { return !!trava; } };
})();
