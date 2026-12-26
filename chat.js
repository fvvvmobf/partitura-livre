/* Botão do chat. A janela, os avatares e o Firebase só são carregados quando alguém abre. */
(function () {
  "use strict";
  const c = (window.CONFIG && CONFIG.chat) || {}, f = c.firebase || {};
  // No computador de quem monta o site: ?chat=simulado usa um banco de mentira.
  const local = /^(127\.0\.0\.1|localhost)$/.test(location.hostname), simulado = local && new URLSearchParams(location.search).get("chat") === "simulado";
  if (!simulado && !(f.apiKey && /^https:\/\//.test(f.databaseURL || ""))) return;
  const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path"), b = document.createElement("button"), t = document.createElement("span");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "traco"); s.setAttribute("aria-hidden", "true");
  p.setAttribute("d", "M4 4.5h16v11.500h-8.500L7 20v-4H4ZM10.500 12.500a1.400 1.200 0 1 1-2.800 0 1.400 1.200 0 0 1 2.800 0ZM10.500 12.500V7.500l4.500-.8v4.800M15 11.500a1.400 1.200 0 1 1-2.800 0 1.400 1.200 0 0 1 2.800 0Z");
  s.append(p); t.textContent = "Chat"; b.append(s, t);
  b.type = "button"; b.id = "abrir-chat"; b.className = "botao chat-botao"; b.setAttribute("aria-expanded", "false"); b.setAttribute("aria-label", "Abrir o chat");
  let janela = null, aberto = false, onde = "";
  addEventListener("popstate", () => { if (aberto && location.href === onde && !(history.state && history.state.chat)) janela.fechar(); });
  b.onclick = async () => {
    b.disabled = true;
    try {
      const [m, banco] = await Promise.all([import("./chat/janela.js?v=a9a0265c"), import(simulado ? "./teste/chat-simulado.js" : "./chat/conexao.js?v=8624e96d")]);
      janela ||= m.criarJanela({ conectar: a => banco.conectar(f, a), aoFechar: () => { aberto = false; if (history.state && history.state.chat) history.back(); b.hidden = false; b.setAttribute("aria-expanded", "false"); b.focus({ preventScroll: true }); } });
      b.hidden = true; b.setAttribute("aria-expanded", "true"); janela.abrir();
      // O botão Voltar do celular fecha o chat, em vez de sair do site.
      aberto = true; onde = location.href; if (!(history.state && history.state.chat)) history.pushState({ chat: true }, "");
    } catch (e) {
      console.warn("Chat:", e.message); t.textContent = "Chat indisponível"; setTimeout(() => { t.textContent = "Chat"; }, 4000);
    }
    b.disabled = false;
  };
  document.body.append(b);

  // O botão e a janela ficam sempre acima da barra do tocador.
  const barra = document.getElementById("barra"), tela = document.getElementById("tela-peca");
  let marcado = false;
  const medir = () => {
    marcado = false;
    const v = window.visualViewport, teclado = v ? Math.max(0, innerHeight - v.offsetTop - v.height) : 0;
    const topo = barra && !barra.hidden && !tela.hidden ? barra.getBoundingClientRect().top : innerHeight;
    document.documentElement.style.setProperty("--chat-fundo", Math.round(Math.max(teclado, Math.min(innerHeight, innerHeight - topo), 0)) + "px");
    document.documentElement.style.setProperty("--chat-topo", Math.round(v && teclado ? v.offsetTop : 0) + "px");
    b.classList.toggle("na-peca", !!tela && !tela.hidden);
  };
  const logo = () => { if (!marcado) { marcado = true; requestAnimationFrame(medir); } };
  addEventListener("scroll", logo, { passive: true }); addEventListener("resize", logo);
  if (window.visualViewport) { visualViewport.addEventListener("resize", logo); visualViewport.addEventListener("scroll", logo); }
  if (window.ResizeObserver) { const o = new ResizeObserver(logo); o.observe(document.body); if (barra) o.observe(barra); }
  if (tela) new MutationObserver(logo).observe(tela, { attributes: true, attributeFilter: ["hidden"] });
  medir();
})();
