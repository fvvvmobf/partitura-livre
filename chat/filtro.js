/* Troca palavras ofensivas por ***. A lista fica em palavras.js.
   O filtro roda ao enviar e também ao mostrar, porque quem usa um programa próprio pode pular o envio desta página. */
import { PROIBIDAS, PERMITIDAS } from "./palavras.js?v=b757cf13";

const TROCAS = { a: "a4@", b: "b8", e: "e3€", g: "g9", i: "i1!|", l: "l1|", o: "o0", s: "s5$", t: "t7+" };
// Letras de outros alfabetos que parecem as nossas.
const PARECIDAS = { "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x", "і": "i", "к": "k", "м": "m", "т": "t", "в": "b", "н": "h", "ѕ": "s", "ԁ": "d", "α": "a", "ο": "o", "ρ": "p", "ι": "i", "κ": "k", "τ": "t", "υ": "u", "ν": "v", "ı": "i", "ø": "o", "ł": "l", "đ": "d", "ß": "s", "æ": "a" };
const JUNTO = "[^a-z0-9 @$!|€+]";      // ponto, traço, asterisco e outros sinais entre as letras
const SOLTO = "[^a-z0-9@$!|€+]{1,4}";  // o mesmo, contando espaço

const letra = c => "[" + (TROCAS[c] || c).replace(/[|$+]/g, "\\$&") + "]";
function corpo(palavra, separador, menos) {
  const partes = palavra.match(/(.)\1*/g).map(r => letra(r[0]) + "(?:" + separador + letra(r[0]) + ")" + (r.length > 1 ? "{" + (r.length - 1) + ",}" : "*"));
  return partes.join(menos);
}
const junta = p => corpo(p, JUNTO + "{0,3}", JUNTO + "{0,3}");
const solta = p => corpo(p, SOLTO, SOLTO);
const linhas = t => t.split("\n").map(l => l.trim().toLowerCase()).filter(Boolean);

function padroes(texto, livre) {
  const inicio = [], meio = [], soltas = []; // inicio: só vale no começo de uma palavra
  for (const l of linhas(texto)) {
    if (/\s/.test(l)) {
      const palavras = l.split(/\s+/).map(p => "(?:" + p.split("/").map(o => junta(o.replace(/\*/g, "")) + (o.endsWith("*") ? "[a-z]*" : "")).join("|") + ")");
      inicio.push(palavras.join("[^a-z0-9]+") + "(?![a-z])"); continue;
    }
    const p = l.replace(/\*/g, ""), antes = l.startsWith("*") || livre, depois = l.endsWith("*") || livre, curta = p.length < 3;
    if (!/^[a-z]+$/.test(p)) { console.warn("Filtro do chat, linha ignorada:", l); continue; }
    (antes ? meio : inicio).push((curta ? "(?<![a-z0-9]|[a-z][-'’])" : "") + junta(p) + (depois ? "[a-z]*" : "(?:[s5$z]*)" + (curta ? "(?![-'’]?[a-z0-9])" : "(?![a-z])")));
    // Letras soltas: "p u t a". Palavras curtas só valem se não fizerem parte de uma sequência maior.
    const pequena = p.length < 4 && !livre && !depois;
    soltas.push((pequena ? "(?<![a-z0-9]|(?:^|[^a-z])[a-z] )" : "(?<![a-z0-9])") + solta(p) + (depois && !livre ? "(?: [a-z](?![a-z]))*" : pequena ? "(?! [a-z](?![a-z]))" : "") + "(?![a-z0-9])");
  }
  return ["(?<![a-z])(?=[^ ])(?:" + inicio.join("|") + ")", meio.join("|"), soltas.join("|")].map(x => new RegExp(x || "(?!)", "g"));
}
const RUINS = padroes(PROIBIDAS, false), BOAS = padroes(PERMITIDAS, true);
const TEM_SOLTAS = /(?:^|[^a-z0-9])[a-z0-9@$!|][^a-z0-9@$!|€+]{1,4}[a-z0-9@$!|](?![a-z0-9])/;

// Uma letra simples para cada letra do texto, com a posição original de cada uma.
function simplificar(texto) {
  let s = ""; const onde = []; let i = 0;
  for (const c of texto) {
    const ini = i; i += c.length;
    if (/[\p{M}\p{Cf}\u115f\u1160\u3164\u00ad]/u.test(c)) continue; // acento solto e letra invisível
    const base = c.normalize("NFKD").toLowerCase(), b = PARECIDAS[base[0]] || base[0];
    s += /\s/.test(b) ? " " : b >= "\ud800" && b <= "\udfff" ? "\u0001" : b;
    onde.push([ini, i]);
  }
  return { s, onde };
}
// Nomes que só o dono usa. Vale também para letra trocada e ponto no meio.
export const reservado = t => /d[o0]n[o0]|admin|m[o0]derad[o0]r/.test(simplificar(t).s.replace(/[^a-z0-9]/g, ""));
function achar(s, padrao) {
  const r = [];
  for (const p of TEM_SOLTAS.test(s) ? padrao : padrao.slice(0, 2)) for (const m of s.matchAll(p)) {
    let a = m.index; const b = a + m[0].length;
    while (a > 0 && /[a-z]/.test(s[a - 1])) a--; // cobre a palavra inteira
    if (/[a-z]/.test(m[0])) r.push([a, b]);
  }
  return r.sort((x, y) => x[0] - y[0]);
}
const prontos = new Map(); // o mesmo texto não é conferido duas vezes
export function filtrar(texto) {
  if (prontos.has(texto)) return prontos.get(texto);
  const { s, onde } = simplificar(texto), ruins = achar(s, RUINS), boas = ruins.length ? achar(s, BOAS) : [];
  let saida = "", fim = 0;
  for (const [a, b] of ruins) {
    if (onde[b - 1][1] <= fim || boas.some(([x, y]) => x <= a && y >= b)) continue;
    if (onde[a][0] >= fim) saida += texto.slice(fim, onde[a][0]) + "***";
    fim = onde[b - 1][1];
  }
  saida += texto.slice(fim);
  if (prontos.size > 500) prontos.clear();
  prontos.set(texto, saida);
  return saida;
}
// Tira letras de controle e as que invertem o texto, usadas para enganar quem lê.
export const limpar = (t, max) => [...String(t ?? "").replace(/[\u061c\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff\u3164\u115f\u1160\u00ad]/gu, "").replace(/\p{Cc}/gu, " ").replace(/\p{M}{4,}/gu, "").replace(/\s+/g, " ").trim()].join("").slice(0, max).replace(/[\ud800-\udbff]$/, "");
