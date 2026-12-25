/* Aviso de direitos autorais, igual em todas as páginas. O destino fica em config.js, na opção "avisos". */
(function () {
  "use strict";
  const destino = String(window.CONFIG && CONFIG.avisos || "").trim();
  const valido = /^(https:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+)$/i.test(destino);
  if (!valido) console.warn("Partitura Livre: falta um endereço válido na opção 'avisos' de config.js. Os links de aviso ficam escondidos.");
  // Sem peça, devolve o endereço geral. Com peça, leva título, compositor e link.
  window.enderecoAviso = function (sobre) {
    if (!valido) return null;
    if (/^mailto:/i.test(destino)) return destino + (destino.includes("?") ? "&" : "?") + "subject=" + encodeURIComponent("Aviso sobre partitura") + (sobre ? "&body=" + encodeURIComponent(sobre) : "");
    if (sobre) return destino.split("{peca}").join(encodeURIComponent(sobre));
    return destino.includes("{peca}") ? destino.split("?")[0] : destino;
  };
  window.ligarAviso = function (a, sobre) {
    const u = window.enderecoAviso(sobre);
    a.hidden = !u;
    if (u) { a.href = u; a.target = "_blank"; a.rel = "noopener noreferrer"; } else a.removeAttribute("href");
  };
  for (const a of document.querySelectorAll("[data-aviso]")) window.ligarAviso(a);
})();
