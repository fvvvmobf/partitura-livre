/* Janela do chat. Tudo o que vem de outras pessoas entra como texto, nunca como HTML. */
import { filtrar, limpar, reservado } from "./filtro.js?v=e30174e0";
import { AVATARES, avatar } from "./avatares.js?v=f53bb6ce";

const CHAVE = "partitura-chat", DIA = 86400000, MAXIMO = 100, ESPERA = 2300;
const EMOJIS = "😀 😂 🙂 😊 😍 😎 🤩 😅 😢 😭 😮 🤔 😴 🙏 👏 👍 👎 👋 💪 🙌 ❤️ 💛 ✨ ⭐ 🔥 🎉 🎂 🎵 🎶 🎼 🎹 🎻 🎸 🎺 🥁 🎷 🎤 🎧 ☕ 🌹".split(" ");
const criar = (nome, texto, classe) => { const e = document.createElement(nome); if (texto) e.textContent = texto; if (classe) e.className = classe; return e; };
const botao = (texto, aoTocar, classe = "botao") => { const b = criar("button", texto, classe); b.type = "button"; b.onclick = () => aoTocar(b); return b; };
const nomeLimpo = t => filtrar(limpar(t, 20)).slice(0, 20);
const simples = t => t.normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

function lembrar() { try { const v = JSON.parse(localStorage.getItem(CHAVE)); return v && typeof v === "object" ? v : {}; } catch { return {}; } }
export function criarJanela({ conectar, aoFechar, pagina }) {
  const m = lembrar(), eu = { apelido: typeof m.apelido === "string" ? nomeLimpo(m.apelido) : "", avatar: Object.hasOwn(AVATARES, m.avatar) ? m.avatar : "" };
  const ocultos = new Set(Array.isArray(m.ocultos) ? m.ocultos.filter(x => typeof x === "string") : []);
  let som = m.som !== false, chat = null, vez = 0, msgs = new Map(), presentes = [], situacao = {}, ultimo = 0, denunciadas = new Map(), bloqueados = [], sono = null, dormindo = false, prontas = false;
  const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify({ ...eu, som, ocultos: [...ocultos].slice(-200) })); } catch { /* vale só nesta visita */ } };

  /* ---------- peças da janela ---------- */
  const j = criar("section", "", "chat" + (pagina ? " chat-pagina" : "")); j.setAttribute("role", pagina ? "region" : "dialog"); j.setAttribute("aria-label", "Chat");
  const cabeca = criar("div", "", "chat-cabeca"), titulo = criar("h2", "Chat"), corpo = criar("div", "", "chat-corpo");
  const bOnline = botao("0 online", () => trocarPainel(lista)), bSom = botao("", () => { som = !som; guardar(); pintarSom(); if (som) apito(); }), bFechar = botao("Fechar", () => fechar(), "botao principal");
  bOnline.setAttribute("aria-expanded", "false"); bOnline.hidden = true;
  // Recarrega o site inteiro na lista. Serve também para sair se algo travar.
  const casa = criar("a", "", "botao chat-casa"), NS = "http://www.w3.org/2000/svg", ic = document.createElementNS(NS, "svg"), tr = document.createElementNS(NS, "path");
  casa.href = "index.html"; casa.setAttribute("aria-label", "Início"); casa.title = "Início"; ic.setAttribute("viewBox", "0 0 24 24"); ic.setAttribute("class", "traco"); ic.setAttribute("aria-hidden", "true"); tr.setAttribute("d", "M4 11 12 4l8 7M6 9.500V20h4.500v-5.500h3V20H18V9.500"); ic.append(tr); casa.append(ic);
  cabeca.append(casa, titulo, bOnline, bSom); if (!pagina) cabeca.append(bFechar);
  const pintarSom = () => { bSom.textContent = som ? "Som ligado" : "Som desligado"; bSom.setAttribute("aria-pressed", String(som)); };
  pintarSom();
  const aviso = criar("p", "", "chat-aviso"); aviso.setAttribute("role", "status"); aviso.hidden = true;
  const dizer = t => { aviso.textContent = t; aviso.hidden = !t; };
  j.append(cabeca, aviso, corpo);

  const lista = criar("div", "", "chat-painel"), log = criar("ol", "", "chat-mensagens"), novas = botao("Mensagens novas", () => descer(true), "botao principal chat-novas");
  log.setAttribute("role", "log"); log.setAttribute("aria-label", "Mensagens"); log.tabIndex = 0; novas.hidden = true;
  const vazio = criar("p", "Ninguém escreveu nas últimas 24 horas. Diga oi.", "chat-vazio"); vazio.hidden = true;
  const meio = criar("div", "", "chat-meio"); meio.append(vazio, log, novas);
  const forma = criar("form", "", "chat-escrever"), campo = criar("textarea"), bEmoji = botao("🙂", () => trocarPainel(emojis)), bEnviar = criar("button", "Enviar", "botao principal"), bPeca = botao("Mandar esta partitura", () => enviar("", pecaAberta()));
  campo.rows = 1; campo.maxLength = 300; campo.placeholder = "Escreva aqui"; campo.setAttribute("aria-label", "Mensagem"); campo.enterKeyHint = "send";
  bEmoji.setAttribute("aria-label", "Escolher um emoji"); bEmoji.setAttribute("aria-expanded", "false"); bEnviar.type = "submit"; bPeca.classList.add("chat-peca-botao");
  const emojis = criar("div", "", "chat-painel chat-emojis"); emojis.setAttribute("aria-label", "Emojis"); emojis.setAttribute("role", "group");
  for (const e of EMOJIS) emojis.append(botao(e, () => { const i = campo.selectionStart ?? campo.value.length; if (campo.value.length + e.length <= 300) campo.setRangeText(e, i, campo.selectionEnd ?? i, "end"); trocarPainel(null); campo.focus(); }, "chat-emoji"));
  forma.append(bPeca, bEmoji, campo, bEnviar);
  forma.onsubmit = e => { e.preventDefault(); enviar(campo.value); };
  campo.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); enviar(campo.value); } };
  const mando = criar("div", "", "chat-dono");

  function trocarPainel(qual) {
    for (const [p, b] of [[lista, bOnline], [emojis, bEmoji]]) { const abre = p === qual && p.hidden; p.hidden = !abre; b.setAttribute("aria-expanded", String(abre)); }
  }
  const pecaAberta = () => { const id = (/^#peca=([a-z0-9-]+)$/.exec(location.hash) || [])[1]; return id && window.Partituras && Partituras.achar(id) ? id : null; };
  const olharPeca = () => { bPeca.hidden = !pecaAberta(); };
  addEventListener("hashchange", olharPeca);

  /* ---------- entrada ---------- */
  function telaEntrada() {
    const f = criar("form", "", "chat-entrada"), rotulo = criar("label", "Seu apelido"), c = criar("input"), grade = criar("fieldset", "", "chat-avatares"), erro = criar("p", "", "chat-erro");
    c.type = "text"; c.maxLength = 20; c.id = "chat-apelido"; c.autocomplete = "off"; c.value = eu.apelido; rotulo.htmlFor = c.id; erro.setAttribute("role", "alert"); erro.hidden = true;
    grade.append(criar("legend", "Escolha uma figura"));
    const sorte = Object.keys(AVATARES), marcado = eu.avatar || sorte[Math.floor(Math.random() * sorte.length)];
    for (const [id, [nome]] of Object.entries(AVATARES)) {
      const l = criar("label"), r = criar("input"); r.type = "radio"; r.name = "chat-avatar"; r.value = id; r.checked = id === marcado; r.setAttribute("aria-label", nome); l.title = nome; l.append(r, avatar(id)); grade.append(l);
    }
    const b = criar("button", "Entrar no chat", "botao principal"); b.type = "submit";
    f.append(criar("p", "Chat público. Não passe telefone, endereço nem senha.", "chat-cuidado"), rotulo, c, erro, grade, b, criar("p", "As mensagens aparecem por até 24 horas. O banco fica no Google Firebase, que dá um código a cada navegador e pode registrar acessos.", "chat-miudo"));
    f.onsubmit = e => {
      e.preventDefault();
      const n = nomeLimpo(c.value), falta = n.length < 2 ? "Escreva um apelido com 2 letras ou mais." : /\*\*\*/.test(n) ? "Escolha outro apelido." : reservado(n) && !pagina && !(chat && chat.dono) ? "Esse apelido é reservado. Escolha outro." : "";
      erro.textContent = falta; erro.hidden = !falta; if (falta) { c.focus(); return; }
      eu.apelido = n; eu.avatar = new FormData(f).get("chat-avatar"); guardar(); telaConversa();
    };
    corpo.replaceChildren(f); bOnline.hidden = true; if (matchMedia("(min-width:34.01rem)").matches) c.focus({ preventScroll: true });
  }
  function telaConversa() {
    trocarPainel(null); olharPeca(); corpo.replaceChildren(mando, lista, meio, emojis, forma); bOnline.hidden = false; atualizar();
    if (chat) { chat.entrar(eu); descer(true); } else ligar();
    if (matchMedia("(min-width:34.01rem)").matches) campo.focus({ preventScroll: true });
  }

  /* ---------- mensagens ---------- */
  const hora = t => { const d = new Date(t), h = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); return d.toDateString() === new Date().toDateString() ? h : "ontem, " + h; };
  const noFim = () => log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  function descer(forcar) { if (forcar || noFim()) { log.scrollTop = log.scrollHeight; novas.hidden = true; } }
  log.addEventListener("scroll", () => { if (noFim()) novas.hidden = true; }, { passive: true });
  function comLinks(texto) {
    const p = criar("p"); let fim = 0;
    for (const a of texto.matchAll(/(?:https?:\/\/|www\.)[^\s<>"]+/gi)) {
      const cru = a[0].replace(/[.,;:!?)\]}'"]+$/, ""); let u = null;
      try { u = new URL(/^www/i.test(cru) ? "https://" + cru : cru); } catch { /* fica como texto */ }
      if (!u || !/^https?:$/.test(u.protocol) || u.username || u.password || filtrar(decodificar(cru)) !== decodificar(cru)) continue;
      p.append(filtrar(texto.slice(fim, a.index)));
      const l = criar("a", cru); l.href = u.href; l.target = "_blank"; l.rel = "noopener noreferrer nofollow ugc"; p.append(l); fim = a.index + cru.length;
    }
    p.append(filtrar(texto.slice(fim))); return p;
  }
  const decodificar = t => { try { return decodeURIComponent(t); } catch { return t; } };
  // Apelidos iguais ganham um código, para dar para distinguir as pessoas.
  function marca(uid, apelido) { const n = simples(apelido), outros = [...[...msgs.values()].map(x => x.m), ...presentes].some(x => x.uid !== uid && simples(nomeLimpo(x.apelido)) === n); return outros ? " #" + String(uid).replace(/[^a-z0-9]/gi, "").slice(-4) : ""; }
  function nomeDe(x) {
    const s = criar("span", "", "chat-nome"), b = criar("bdi", x.dono !== true && reservado(limpar(x.apelido, 20)) ? "Visitante" : nomeLimpo(x.apelido) || "Sem nome"); s.append(b, marca(x.uid, x.apelido));
    if (x.dono === true) s.append(" ", criar("span", "Dono", "chat-selo")); return s;
  }
  function cartao(id) {
    const p = window.Partituras && Partituras.achar(id), a = criar("a", "", "chat-cartao");
    a.append(criar("strong", p ? p.titulo : "Partitura"), criar("span", p ? p.compositor : "Ver no site")); a.href = (pagina ? "index.html" : "") + "#peca=" + encodeURIComponent(id);
    if (pagina) { a.target = "_blank"; a.rel = "noopener"; } return a;
  }
  const some = m => ocultos.has(m.uid) && m.uid !== (chat && chat.uid) || m.t < (chat ? chat.agora() : Date.now()) - DIA;
  function desenhar(id, m) {
    const li = criar("li"), minha = chat && m.uid === chat.uid, dono = chat && chat.dono; li.dataset.id = id;
    if (minha) li.className = "minha";
    const topo = criar("div", "", "chat-linha"), t = criar("time", hora(m.t)); t.dateTime = new Date(m.t).toISOString();
    const caixa = criar("div", "", "chat-balao"); topo.append(nomeDe(m), t);
    if (m.escondida === true && !dono) caixa.append(topo, criar("p", "Mensagem escondida depois de denúncias.", "chat-sumida"));
    else {
      caixa.append(topo); if (m.escondida === true) caixa.append(criar("p", "Escondida depois de denúncias. Só você vê.", "chat-sumida"));
      const texto = limpar(m.texto, 300); if (texto) caixa.append(comLinks(texto)); if (typeof m.peca === "string" && /^[a-z0-9-]{1,120}$/.test(m.peca)) caixa.append(cartao(m.peca));
    }
    if (dono && denunciadas.has(id)) caixa.append(criar("p", "Denúncias: " + denunciadas.get(id), "chat-sumida"));
    const mais = botao("⋯", () => opcoes(li, id, m, mais), "chat-mais"); mais.setAttribute("aria-label", "Opções da mensagem de " + nomeLimpo(m.apelido)); mais.setAttribute("aria-expanded", "false");
    li.append(avatar(m.avatar), caixa, mais); return li;
  }
  function opcoes(li, id, m, mais) {
    const aberta = li.querySelector(".chat-opcoes"); if (aberta) { aberta.remove(); mais.setAttribute("aria-expanded", "false"); return; }
    log.querySelectorAll(".chat-opcoes").forEach(x => x.remove()); log.querySelectorAll(".chat-mais").forEach(x => x.setAttribute("aria-expanded", "false"));
    const d = criar("div", "", "chat-opcoes"), minha = m.uid === chat.uid, tentar = async (f, bom) => { try { const r = await f(); dizer(r === false ? "Não foi possível. Talvez você já tenha denunciado esta mensagem." : bom || ""); } catch { dizer("Não foi possível agora. Tente de novo em alguns segundos."); } };
    const certeza = (nome, f) => botao(nome, b => { if (b.dataset.certeza) f(); else { b.dataset.certeza = 1; b.textContent = "Toque de novo para confirmar"; } });
    if (!minha) d.append(botao("Ocultar esta pessoa para mim", () => { ocultos.add(m.uid); guardar(); redesenhar(); dizer("Você não verá mais as mensagens dessa pessoa. Para desfazer, toque em online."); }));
    if (!minha && m.dono !== true) d.append(certeza("Denunciar", () => { d.remove(); tentar(() => chat.denunciar(id), "Denúncia enviada."); }));
    if (minha || chat.dono) d.append(certeza("Apagar mensagem", () => tentar(() => chat.apagar(id))));
    if (chat.dono && !minha) {
      if (m.escondida === true || denunciadas.has(id)) d.append(botao("Está tudo bem, mostrar", () => tentar(() => chat.liberar(id))));
      d.append(certeza("Bloquear pessoa", () => tentar(() => chat.bloquear(m.uid, nomeLimpo(m.apelido), [...msgs].filter(([, x]) => x.m.uid === m.uid).map(([i]) => i)), "Pessoa bloqueada. As mensagens dela foram apagadas.")));
    }
    li.append(d); mais.setAttribute("aria-expanded", "true"); d.scrollIntoView({ block: "nearest" });
  }
  function por(id, m) {
    if (!m || typeof m.uid !== "string" || !Number.isFinite(m.t)) return;
    const velha = msgs.get(id); if (velha && velha.li) velha.li.remove();
    const x = { m, li: null }; msgs.set(id, x); if (some(m)) return;
    x.li = desenhar(id, m);
    let antes = null; for (let e = log.lastElementChild; e; e = e.previousElementSibling) { const o = msgs.get(e.dataset.id); if (o && (o.m.t < m.t || o.m.t === m.t && e.dataset.id < id)) break; antes = e; }
    log.insertBefore(x.li, antes);
    while (log.childElementCount > MAXIMO) log.firstElementChild.remove();
  }
  function redesenhar() { const fim = noFim(); log.replaceChildren(); for (const [id, x] of [...msgs]) por(id, x.m); if (fim) descer(true); atualizar(); }

  let audio = null;
  function apito() {
    try {
      audio ||= new AudioContext(); audio.resume(); const t = audio.currentTime + .02;
      for (const [hz, d] of [[659.3, 0], [880, .11]]) { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.09, t + d + .01); g.gain.exponentialRampToValueAtTime(.0005, t + d + .3); o.connect(g).connect(audio.destination); o.start(t + d); o.stop(t + d + .32); }
    } catch { /* sem som */ }
  }
  const musica = () => window.tocador && window.tocador.playerState === 1;

  /* ---------- quem está online ---------- */
  function pintarOnline() {
    const v = presentes.filter(x => typeof x.uid === "string"), n = v.length; bOnline.textContent = (n >= MAXIMO ? "100 ou mais" : n) + " online";
    const ul = criar("ul", "", "chat-online");
    for (const x of v) { const li = criar("li"); li.append(avatar(x.avatar), nomeDe(x)); if (chat && x.uid === chat.uid) li.append(" (você)"); ul.append(li); }
    const b = botao("Trocar apelido ou figura", () => telaEntrada()); lista.replaceChildren(ul, b);
    if (ocultos.size) lista.append(botao("Mostrar de novo quem ocultei (" + ocultos.size + ")", () => { ocultos.clear(); guardar(); redesenhar(); pintarOnline(); }));
  }
  function pintarMando() {
    if (!chat || !chat.dono) { mando.replaceChildren(); return; }
    const certeza = (nome, f) => botao(nome, b => { if (b.dataset.certeza) f().catch(() => dizer("Não foi possível agora.")); else { b.dataset.certeza = 1; b.textContent = "Toque de novo para confirmar"; } });
    const abrir = botao(situacao.aberto ? "Fechar o chat para todos" : "Abrir o chat para todos", () => chat.abrir(!situacao.aberto).catch(() => dizer("Não foi possível agora.")));
    mando.replaceChildren(criar("span", "Dono", "chat-selo"), abrir, certeza("Apagar todas as mensagens", () => chat.limpar()));
    if (bloqueados.length) {
      const d = criar("details"), l = criar("ul"); d.append(criar("summary", "Bloqueados (" + bloqueados.length + ")"), l);
      for (const x of bloqueados) { const li = criar("li"); li.append(criar("bdi", nomeLimpo(x.apelido)), " ", botao("Desbloquear", () => chat.desbloquear(x.uid).catch(() => dizer("Não foi possível agora.")))); l.append(li); }
      mando.append(d);
    }
  }

  /* ---------- conexão ---------- */
  function atualizar() {
    const pode = chat && situacao.ligado && !situacao.bloqueado && (situacao.aberto || chat.dono), esperar = Date.now() - ultimo < ESPERA;
    campo.disabled = !pode; bEnviar.disabled = bPeca.disabled = !pode || esperar; bEmoji.disabled = !pode;
    if (situacao.bloqueado) dizer("Você foi bloqueado neste chat.");
    else if (chat && situacao.aberto === false) dizer(chat.dono ? "O chat está fechado para os visitantes." : "Chat fechado no momento.");
    else if (/fechado|bloqueado neste|Conectando/.test(aviso.textContent) && situacao.ligado) dizer("");
    if (situacao.bloqueado) { log.replaceChildren(); msgs.clear(); }
    vazio.hidden = !prontas || !!log.childElementCount || situacao.bloqueado;
    pintarMando();
  }
  async function ligar() {
    const minha = ++vez, vale = f => (...a) => { if (minha === vez) f(...a); };
    dizer("Conectando..."); msgs = new Map(); log.replaceChildren(); prontas = false; situacao = {};
    const demora = setTimeout(vale(() => { if (!situacao.ligado) dizer("Não foi possível conectar. Confira a internet. Se muita gente estiver no chat, espere um pouco e tente de novo."); }), 20000);
    try {
      const c = await conectar({
        mensagem: vale((id, m, inicial) => {
          const nova = !msgs.has(id), fim = noFim(); por(id, m); atualizar();
          const x = msgs.get(id); if (!x || !x.li) return;
          if (fim || chat && m.uid === chat.uid) descer(true); else if (nova && !inicial) novas.hidden = false;
          if (nova && !inicial && chat && m.uid !== chat.uid && m.escondida !== true && som && !musica()) apito();
        }),
        sumiu: vale(id => { const x = msgs.get(id); if (x && x.li) x.li.remove(); msgs.delete(id); atualizar(); }),
        pronto: vale(() => { prontas = true; atualizar(); descer(true); }),
        online: vale(l => { presentes = l; pintarOnline(); }),
        estado: vale(s => { const caiu = situacao.ligado && !s.ligado; situacao = s; if (s.ligado) clearTimeout(demora); if (caiu) dizer("Conectando de novo..."); atualizar(); }),
        denuncias: vale(l => { denunciadas = new Map(l.map(x => [x.id, x.vezes])); redesenhar(); }),
        bloqueados: vale(l => { bloqueados = l; pintarMando(); })
      });
      if (minha !== vez) { c.sair(); return; }
      chat = c; window.chatLigado = window.chatUsado = true; c.entrar(eu); redesenhar(); pintarOnline();
    } catch (e) { if (minha !== vez) return; clearTimeout(demora); console.warn("Chat:", e.message); dizer("Não foi possível conectar ao chat. Tente de novo mais tarde."); }
  }
  function desligar() { vez++; if (chat) chat.sair(); chat = null; window.chatLigado = false; situacao = {}; presentes = []; denunciadas = new Map(); bloqueados = []; }
  async function enviar(cru, peca) {
    const texto = filtrar(limpar(cru, 300)).slice(0, 300); if (!chat || !texto && !peca || Date.now() - ultimo < ESPERA) return;
    ultimo = Date.now(); trocarPainel(null); atualizar(); setTimeout(atualizar, ESPERA + 50); if (!peca) campo.value = "";
    try { await chat.enviar({ texto, peca }); if (situacao.aberto) dizer(""); }
    catch { if (!peca && !campo.value) campo.value = cru; if (!situacao.bloqueado) dizer("A mensagem não foi enviada. Espere alguns segundos e tente de novo."); }
  }
  // Aba esquecida solta a conexão depois de 5 minutos.
  document.addEventListener("visibilitychange", () => {
    clearTimeout(sono);
    if (document.hidden && chat) sono = setTimeout(() => { dormindo = true; desligar(); atualizar(); }, 300000);
    else if (!document.hidden && dormindo) { dormindo = false; if (j.isConnected) ligar(); }
  });
  setInterval(() => { if (chat && !document.hidden && [...msgs.values()].some(x => x.li && some(x.m))) redesenhar(); }, 60000);

  function fechar() { desligar(); dormindo = false; trocarPainel(null); j.remove(); if (aoFechar) aoFechar(); }
  j.addEventListener("keydown", e => { if (e.key !== "Escape" || pagina) return; e.stopPropagation(); if (!lista.hidden || !emojis.hidden) trocarPainel(null); else fechar(); });
  lista.hidden = emojis.hidden = true;
  return {
    abrir(lugar) {
      (lugar || document.body).append(j); dizer("");
      if (eu.apelido.length >= 2 && eu.avatar) telaConversa(); else telaEntrada();
      if (!pagina && !j.contains(document.activeElement)) bFechar.focus({ preventScroll: true });
    }, fechar
  };
}
