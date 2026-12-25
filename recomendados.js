/* "Você também pode gostar". Os cartões ficam em config.js, na opção "recomendados". Sem nenhum, o bloco não aparece. */
(function () {
  "use strict";
  const lugar = document.getElementById("recomendados"), texto = v => typeof v === "string" ? v.trim() : "";
  if (!lugar || !window.CONFIG || !Array.isArray(CONFIG.recomendados)) return;
  const criar = (nome, conteudo) => { const e = document.createElement(nome); e.textContent = conteudo; return e; };
  const ul = document.createElement("ul");
  for (const r of CONFIG.recomendados) {
    let u = null; try { u = new URL(texto(r.endereco)); } catch { /* sem endereço */ }
    if (!u || u.protocol !== "https:" || !texto(r.titulo)) { console.warn("Partitura Livre: um cartão de 'recomendados' foi ignorado. Ele precisa de título e de endereço https."); continue; }
    const li = document.createElement("li"), a = criar("a", texto(r.botao) || "Abrir");
    a.className = "botao principal"; a.href = u.href; a.target = "_blank"; a.rel = "noopener noreferrer";
    a.setAttribute("aria-label", a.textContent + ", " + texto(r.titulo));
    const lado = document.createElement("div"); lado.append(criar("h3", texto(r.titulo)));
    if (texto(r.texto)) lado.append(criar("p", texto(r.texto)));
    li.append(lado, a); ul.append(li);
  }
  if (ul.childElementCount) { lugar.append(ul); lugar.hidden = false; }
})();
