/* Página do dono do chat. Quem manda é o banco: as regras só obedecem ao código que está em /donos. */
(async function () {
  "use strict";
  const $ = id => document.getElementById(id), c = (window.CONFIG && CONFIG.chat) || {}, dizer = t => { $("dono-aviso").textContent = t; $("dono-aviso").hidden = !t; };
  if (!c.loginDono || !c.firebase || !c.firebase.apiKey) { dizer("A entrada do dono ainda não está ligada."); return; }
  try {
    const l = await (await fetch(CONFIG.lista)).json(), mapa = new Map(l.map(p => [p.id, p]));
    window.Partituras = { achar: id => mapa.has(id) ? { titulo: String(mapa.get(id).titulo), compositor: String(mapa.get(id).compositor || "") } : null };
  } catch { /* os cartões aparecem sem o título */ }
  const banco = await import("./chat/conexao.js?v=8624e96d"), { criarJanela } = await import("./chat/janela.js?v=a9a0265c");
  banco.preparar(c.firebase); // antes do toque, para o navegador não barrar a janela do Google
  $("dono-entrar").hidden = false; dizer("Entre com a conta Google do dono do site.");
  $("dono-entrar").onclick = async () => {
    try {
      const uid = await banco.entrarComGoogle(c.firebase);
      $("dono-entrar").hidden = true; $("dono-sair").hidden = false; dizer("Conferindo a conta...");
      const janela = criarJanela({ pagina: true, conectar: async a => { const chat = await banco.conectar(c.firebase, a); dizer(chat.dono ? "" : "Esta conta ainda não é a do dono. Código dela no banco: " + uid); return chat; } });
      janela.abrir($("dono-chat"));
    } catch (e) { console.warn("Dono:", e.code || e.message); dizer("Não foi possível entrar. " + (e.code === "auth/popup-blocked" ? "Libere a janela do Google neste navegador e tente de novo." : "Tente de novo.")); }
  };
  $("dono-sair").onclick = async () => { await banco.sairDaConta(c.firebase); location.reload(); };
})();
