/* Avisa que chegou mensagem com o chat fechado: o botão balança, fica com um ponto e toca um som curto.
   Olha só a hora da última mensagem (/sinal), por chamadas simples, sem conexão aberta e sem entrar no chat. */
(function () {
  "use strict";
  const f = ((window.CONFIG && CONFIG.chat) || {}).firebase || {}, b = document.getElementById("abrir-chat");
  let url; try { url = new URL("sinal.json", f.databaseURL); } catch { return; }
  if (url.protocol !== "https:") return;
  let visto = null, audio = null, mexeu = false;
  // O navegador só deixa tocar som depois que a pessoa mexe na página.
  const acordar = () => { mexeu = true; try { audio ||= new AudioContext(); if (audio.state !== "running") audio.resume(); } catch { /* sem som */ } };
  for (const e of ["pointerup", "touchend", "click", "keydown"]) addEventListener(e, acordar, { passive: true });
  const comSom = () => { try { return (JSON.parse(localStorage.getItem("partitura-chat")) || {}).som !== false; } catch { return true; } };
  const musica = () => window.tocador && window.tocador.playerState === 1;
  function apito() {
    if (!audio || audio.state !== "running" || !comSom() || musica()) return;
    const t = audio.currentTime + .02;
    for (const [hz, d] of [[659.3, 0], [880, .11]]) { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.12, t + d + .01); g.gain.exponentialRampToValueAtTime(.0005, t + d + .3); o.connect(g).connect(audio.destination); o.start(t + d); o.stop(t + d + .32); }
  }
  function limpar() { if (b) { b.classList.remove("tem-nova", "balanca"); b.setAttribute("aria-label", "Abrir o chat"); } }
  function avisar() {
    apito();
    if (!b) return;
    b.classList.remove("balanca"); void b.offsetWidth; b.classList.add("tem-nova", "balanca"); b.setAttribute("aria-label", "Abrir o chat. Há mensagem nova");
    // Vibra mesmo com o som desligado ou com música tocando.
    try { if (mexeu && navigator.vibrate) navigator.vibrate([300, 120, 300]); } catch { /* aparelho sem vibração */ }
  }
  if (b) b.addEventListener("click", limpar);
  async function olhar() {
    let espera = document.hidden ? 30000 : 10000;
    try {
      const r = await fetch(url, { credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" }), t = r.ok ? await r.json() : null;
      if (!r.ok) espera = 120000;
      const n = Number.isFinite(t) ? t : 0;
      // Com o chat aberto, quem avisa é a própria janela. Logo depois de fechar, o que já foi lido não conta como novo.
      if (visto === null || window.chatLigado || window.chatUsado) { visto = Math.max(visto || 0, n); window.chatUsado = !!window.chatLigado; }
      else if (n > visto) { visto = n; avisar(); }
    } catch { espera = 60000; }
    setTimeout(olhar, espera);
  }
  olhar();
})();
