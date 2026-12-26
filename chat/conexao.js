/* Conversa com o Firebase. Só este arquivo conhece o banco. A cópia de teste, com a mesma forma, fica em teste/chat-simulado.js.

   conectar(cfg, avisar) devolve as ações do chat. "avisar" recebe:
     mensagem(id, m, inicial)  mensagem nova ou mudada     sumiu(id)       mensagem apagada
     pronto()                  as antigas já chegaram       online(lista)   [{ uid, apelido, avatar, dono }]
     estado({ ligado, aberto, bloqueado })                  denuncias(lista)  bloqueados(lista)   só para o dono */
import * as F from "../lib/firebase-13.5.1/firebase-chat.js?v=b84100cf";

const LIMITE = 100, DIA = 86400000, pausa = ms => new Promise(ok => setTimeout(ok, ms));
let base = null;
export function preparar(cfg) {
  if (base) return base;
  const app = F.initializeApp(cfg);
  // A entrada fica guardada no navegador. Se ele não deixar, vale só enquanto a página estiver aberta.
  const auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence, F.inMemoryPersistence] });
  F.forceWebSockets(); // o outro modo carrega scripts de fora, que esta página não aceita
  return (base = { auth, db: F.getDatabase(app) });
}
// Usado só em dono.html.
export async function entrarComGoogle(cfg) {
  const { auth } = preparar(cfg);
  await auth.authStateReady();
  if (auth.currentUser && !auth.currentUser.isAnonymous) return auth.currentUser.uid;
  return (await F.signInWithPopup(auth, new F.GoogleAuthProvider(), F.browserPopupRedirectResolver)).user.uid;
}
export async function sairDaConta(cfg) { await F.signOut(preparar(cfg).auth); }

export async function conectar(cfg, avisar) {
  const { auth, db } = preparar(cfg), r = c => F.ref(db, c), HORA = F.serverTimestamp();
  F.goOnline(db);
  await auth.authStateReady();
  if (!auth.currentUser) await F.signInAnonymously(auth);
  const uid = auth.currentUser.uid, soltar = [];
  let eu = null, diferenca = 0, vivo = true, avisado = false;
  const estado = { ligado: false, aberto: null, bloqueado: false };
  const contar = novo => { Object.assign(estado, novo); if (vivo) avisar.estado({ ...estado }); };
  const mudar = v => F.update(F.ref(db), v);
  const novoId = () => { const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; return [...crypto.getRandomValues(new Uint8Array(20))].map(x => a[x % a.length]).join(""); };

  soltar.push(F.onValue(r(".info/serverTimeOffset"), s => { diferenca = Number(s.val()) || 0; }));
  soltar.push(F.onValue(r("estado/aberto"), s => contar({ aberto: s.val() === true }), () => contar({ aberto: false })));
  const dono = await Promise.race([F.get(r("donos/" + uid)).then(s => s.val() === true, () => false), pausa(20000).then(() => false)]);

  async function aparecer() {
    if (!eu || !vivo) return;
    const meu = r("online/" + uid);
    for (let i = 0; i < 3 && vivo; i++) {
      try {
        await F.onDisconnect(meu).remove();
        await mudar({ ["online/" + uid]: { ...eu, t: HORA, ...(dono ? { dono: true } : {}) }, ["ritmo/" + uid + "/online"]: { t: HORA } });
        return;
      } catch { await pausa(2300); }
    }
  }
  soltar.push(F.onValue(r(".info/connected"), s => { const on = s.val() === true; contar({ ligado: on }); if (on) aparecer(); }));

  const ultimas = c => F.query(r(c), F.orderByChild("t"), F.limitToLast(LIMITE));
  function escutar() {
    let inicial = true; const velhas = [];
    const q = ultimas("mensagens"), falhou = () => { contar({}); };
    const chegou = s => {
      const m = s.val(); if (!m || typeof m !== "object") return;
      if (inicial && m.t < Date.now() + diferenca - DIA) velhas.push(s.key);
      avisar.mensagem(s.key, m, inicial);
    };
    soltar.push(F.onChildAdded(q, chegou, falhou), F.onChildChanged(q, chegou, falhou), F.onChildRemoved(q, s => avisar.sumiu(s.key), falhou));
    F.get(q).then(() => { inicial = false; if (vivo && !avisado) { avisado = true; avisar.pronto(); } varrer(velhas); }, falhou);
    let voltando = false;
    soltar.push(F.onValue(ultimas("online"), s => {
      const l = []; s.forEach(f => { l.push({ uid: f.key, ...f.val() }); });
      avisar.online(l);
      // Outra aba do mesmo navegador saiu e levou o nome junto: aparece de novo.
      if (eu && estado.ligado && !estado.bloqueado && !voltando && !l.some(x => x.uid === uid) && l.length < LIMITE) { voltando = true; pausa(2500).then(aparecer).finally(() => { voltando = false; }); }
    }, () => avisar.online([])));
  }
  // Mensagem com mais de um dia já não aparece. Quem entra ajuda a apagar algumas do banco.
  async function varrer(ids) {
    for (const id of ids.slice(0, 25)) { if (!vivo) return; try { await mudar({ ["mensagens/" + id]: null, ["denuncias/" + id]: null }); } catch { return; } }
  }
  soltar.push(F.onValue(r("bloqueados/" + uid), s => { contar({ bloqueado: s.exists() }); }));
  escutar();
  if (dono) {
    soltar.push(F.onValue(r("denuncias"), s => { const l = []; s.forEach(f => { l.push({ id: f.key, vezes: Object.keys(f.val() || {}).length }); }); avisar.denuncias(l); }, () => {}));
    soltar.push(F.onValue(r("bloqueados"), s => { const l = []; s.forEach(f => { l.push({ uid: f.key, ...f.val() }); }); avisar.bloqueados(l); }, () => {}));
  }

  return {
    uid, dono, agora: () => Date.now() + diferenca,
    async entrar(p) { eu = { apelido: p.apelido, avatar: p.avatar }; if (estado.ligado) await aparecer(); },
    async enviar({ texto, peca }) {
      const id = novoId(), m = { uid, ...eu, t: HORA };
      if (texto) m.texto = texto; if (peca) m.peca = peca; if (dono) m.dono = true;
      await mudar({ ["mensagens/" + id]: m, ["ritmo/" + uid + "/mensagem"]: { t: HORA, id }, sinal: HORA }); // sinal: hora da última mensagem, para aviso.js
    },
    apagar: id => mudar({ ["mensagens/" + id]: null, ["denuncias/" + id]: null }),
    // Três pessoas diferentes escondem a mensagem. Quem denuncia não vê as outras denúncias, então tenta cada lugar.
    async denunciar(id) {
      for (const lugar of ["a", "b", "c"]) try {
        await mudar({ ["denuncias/" + id + "/" + lugar]: uid, ["ritmo/" + uid + "/denuncia"]: { t: HORA, id }, ...(lugar === "c" ? { ["mensagens/" + id + "/escondida"]: true } : {}) });
        return true;
      } catch { /* lugar ocupado, ou esta pessoa já denunciou */ }
      return false;
    },
    // Só o dono. As regras do banco recusam qualquer outra pessoa.
    liberar: id => mudar({ ["mensagens/" + id + "/escondida"]: false, ["denuncias/" + id]: null }),
    bloquear: (quem, apelido, ids) => mudar({ ["bloqueados/" + quem]: { apelido: apelido.slice(0, 20), t: HORA }, ["online/" + quem]: null, ...Object.fromEntries(ids.flatMap(id => [["mensagens/" + id, null], ["denuncias/" + id, null]])) }),
    desbloquear: quem => mudar({ ["bloqueados/" + quem]: null }),
    limpar: () => mudar({ mensagens: null, denuncias: null }),
    abrir: sim => mudar({ "estado/aberto": sim }),
    // Fechar a janela solta a conexão, porque o plano grátis aceita só 100 ao mesmo tempo.
    async sair() {
      vivo = false; for (const f of soltar) f();
      try { await Promise.race([F.remove(r("online/" + uid)), pausa(1500)]); } catch { /* a queda da conexão também remove */ }
      F.goOffline(db);
    }
  };
}
