/* Contador de visitas, logo abaixo do botão do chat. Soma uma visita por navegador por dia e não guarda nada sobre quem visita.
   Usa chamadas simples, sem conexão aberta. Se o banco falhar, o contador não aparece. */
(function () {
  "use strict";
  const lugar = document.getElementById("visitas");
  let base; try { base = new URL(String(window.CONFIG && CONFIG.contador || "")); } catch { return; }
  // No computador de quem monta o site, nada é lido nem somado.
  if (!lugar || base.protocol !== "https:" || location.protocol !== "https:") return;
  const CHAVE = "partitura-visita", d = new Date(), hoje = [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
  const pedir = async (caminho, opcoes) => {
    const r = await fetch(new URL(caminho, base), { credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", ...opcoes });
    return r.ok ? r.json() : null;
  };
  const somar = () => pedir("visitas.json", { method: "PATCH", body: '{"total":{".sv":{"increment":1}},"t":{".sv":"timestamp"}}' });
  async function contar() {
    let nova = false;
    // Sem lugar para anotar o dia, a visita não é somada, para não contar a mesma pessoa várias vezes.
    try { nova = localStorage.getItem(CHAVE) !== hoje && !navigator.webdriver; if (nova) { localStorage.setItem(CHAVE, hoje); nova = localStorage.getItem(CHAVE) === hoje; } } catch { nova = false; }
    if (nova) {
      let r = await somar();
      // O banco aceita uma soma por segundo. Se outra pessoa entrou junto, tenta mais uma vez.
      if (!r) { await new Promise(ok => setTimeout(ok, 1200 + Math.random() * 3000)); r = await somar(); }
      if (!r) try { localStorage.removeItem(CHAVE); } catch { /* fica para amanhã */ }
    }
    const n = await pedir("visitas/total.json");
    if (!Number.isSafeInteger(n) || n < 1) return;
    lugar.querySelector("span").textContent = n.toLocaleString("pt-BR") + (n === 1 ? " visita" : " visitas"); lugar.hidden = false;
  }
  contar().catch(() => { /* sem contador */ });
})();
