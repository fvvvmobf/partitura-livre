/* Apoiar o site. Tudo vem de config.js, na opção "apoio". Com tudo vazio, o botão não aparece.
   O painel abre só por toque, no próprio lugar do botão, sem cobrir a partitura nem parar a música. */
(function () {
  "use strict";
  const a = (window.CONFIG && CONFIG.apoio) || {}, texto = v => typeof v === "string" ? v.trim() : "";
  const pix = /^000201[\x20-\x7e]{40,500}$/.test(texto(a.pixCopiaECola)) ? texto(a.pixCopiaECola) : "";
  if (texto(a.pixCopiaECola) && !pix) console.warn("Partitura Livre: o código Pix de config.js não parece válido e não será mostrado.");
  let link = ""; try { const u = new URL(texto(a.link)); if (u.protocol === "https:") link = u.href; } catch { /* sem link */ }
  if (!pix && !link) return;

  const CORACAO = "M12 20.5C5.5 15.5 3 12.3 3 8.800 3 6 5 4 7.600 4c1.900 0 3.500 1 4.400 2.800C12.900 5 14.500 4 16.400 4 19 4 21 6 21 8.800c0 3.500-2.500 6.700-9 11.700Z";
  const NS = "http://www.w3.org/2000/svg";
  const svg = (caminho, caixa, classe) => {
    const s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
    s.setAttribute("viewBox", caixa); s.setAttribute("class", classe); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", caminho); s.append(p); return s;
  };
  const criar = (nome, conteudo, classe) => { const e = document.createElement(nome); if (conteudo) e.textContent = conteudo; if (classe) e.className = classe; return e; };
  const botao = (nome, aoTocar) => { const b = criar("button", nome, "botao"); b.type = "button"; b.onclick = () => aoTocar(b); return b; };

  async function copiar(valor, b, campo, deuCerto) {
    const antes = b.dataset.nome || (b.dataset.nome = b.textContent);
    let deu = false;
    try { await navigator.clipboard.writeText(valor); deu = true; } catch { /* tenta de outro jeito */ }
    if (!deu) {
      campo.hidden = false; campo.value = valor; campo.focus(); campo.select();
      try { deu = document.execCommand("copy"); } catch { /* fica o campo para copiar */ }
      if (deu) { campo.hidden = true; b.focus(); }
    }
    b.textContent = deu ? deuCerto : "Copie o texto ao lado";
    setTimeout(() => { b.textContent = antes; }, 4000);
  }
  const campoManual = nome => { const c = criar("input"); c.type = "text"; c.readOnly = true; c.hidden = true; c.setAttribute("aria-label", nome); return c; };

  let biblioteca = null;
  const pegarQr = () => biblioteca || (biblioteca = new Promise((ok, falha) => {
    const e = document.createElement("script"); e.src = "lib/qrcode-generator-1.4.4/qrcode.js";
    e.onload = () => ok(window.qrcode); e.onerror = () => { biblioteca = null; e.remove(); falha(new Error("QR")); };
    document.head.append(e);
  }));
  async function desenharQr(lugar) {
    try {
      const q = (await pegarQr())(0, "M"); q.addData(pix, "Byte"); q.make();
      const n = q.getModuleCount(); let d = "";
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += "M" + (x + 4) + " " + (y + 4) + "h1v1h-1z";
      const s = svg(d, "0 0 " + (n + 8) + " " + (n + 8), "");
      s.setAttribute("shape-rendering", "crispEdges"); s.removeAttribute("aria-hidden");
      s.setAttribute("role", "img"); s.setAttribute("aria-label", "QR Code do Pix"); lugar.replaceChildren(s);
    } catch { lugar.hidden = true; } // o código para copiar continua ali
  }

  let painel = null, aberto = null, voltarA = null;
  function montar() {
    painel = criar("section", "", "apoio"); painel.id = "painel-apoio"; painel.setAttribute("aria-label", "Apoiar este site");
    painel.append(criar("p", "O Partitura Livre é gratuito e sem anúncios. Se ele ajudou você, pode apoiar com qualquer valor. É opcional, e tudo continua aberto para todos."));
    if (pix) {
      const caixa = criar("div", "", "apoio-pix"), qr = criar("div", "", "qr"), lado = criar("div"), manual = campoManual("Código Pix");
      lado.append(criar("p", "No aplicativo do seu banco, leia o QR Code ou use o código do Pix. Você escolhe o valor."));
      if (texto(a.nomeRecebedor)) {
        const p = criar("p", "Quem recebe é "); p.append(criar("strong", texto(a.nomeRecebedor)), ". Confira esse nome no banco antes de confirmar."); lado.append(p);
      } else lado.append(criar("p", "Confira o nome de quem recebe antes de confirmar."));
      lado.append(botao("Copiar código Pix", b => copiar(pix, b, manual, "Código copiado")), manual);
      caixa.append(qr, lado); painel.append(caixa); desenharQr(qr);
    }
    const fim = criar("div", "", "apoio-fim");
    if (link) { const l = criar("a", "Apoiar por outro caminho", "botao"); l.href = link; l.target = "_blank"; l.rel = "noopener noreferrer"; fim.append(l); }
    const manual = campoManual("Endereço do site"), site = /^https:/.test(texto(CONFIG.enderecoPublico)) ? texto(CONFIG.enderecoPublico) : location.href.split("#")[0];
    fim.append(botao("Compartilhar o site", async b => {
      if (navigator.share) try { await navigator.share({ title: "Partitura Livre", text: "Partituras livres para ver e ouvir", url: site }); return; } catch (e) { if (e.name === "AbortError") return; }
      copiar(site, b, manual, "Endereço copiado");
    }), manual, botao("Fechar", fechar));
    painel.append(criar("p", "Compartilhar também ajuda muito, e não custa nada."), fim);
  }
  function fechar() {
    if (!aberto) return;
    const b = aberto; aberto = null; b.setAttribute("aria-expanded", "false"); painel.remove(); b.focus({ preventScroll: true });
    if (voltarA !== null) { scrollTo(0, voltarA); voltarA = null; } // volta ao ponto da lista em que a pessoa estava
  }
  for (const b of document.querySelectorAll("[data-apoio]")) {
    b.replaceChildren(svg(CORACAO, "0 0 24 24", "traco"), "Apoiar este site");
    b.setAttribute("aria-expanded", "false"); b.hidden = false;
    b.onclick = () => {
      if (aberto === b) return fechar();
      if (aberto) aberto.setAttribute("aria-expanded", "false");
      if (!painel) montar();
      voltarA = b.closest(".topo") && scrollY > 200 ? scrollY : null;
      aberto = b; b.setAttribute("aria-expanded", "true"); b.closest("[data-apoio-lugar]").append(painel);
      painel.scrollIntoView({ block: b.closest(".topo") && (voltarA !== null || innerWidth < 1280) ? "start" : "nearest" });
    };
  }
  addEventListener("keydown", e => { if (e.key === "Escape" && aberto && (painel.contains(document.activeElement) || document.activeElement === aberto)) fechar(); });
})();
