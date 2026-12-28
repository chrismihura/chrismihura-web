/* Admin — Christophe Mihura (chrismihura.com/admin: guiones, presupuestos y facturas)
   - Christophe entra con su cuenta de Google: escribe, organiza y comparte. Todo se guarda en
     Firebase (proyecto guiones-chrismihura), así la compu y el celular ven lo mismo.
   - Un cliente abre chrismihura.com/guiones/?g=<código>: ve solo su guion, sin cuenta y sin poder
     cambiarlo. Ese link se actualiza solo cada vez que Christophe cambia el guion.
   - Presupuestos: también solo para Christophe. Precio en dólares, se ve en pesos con el dólar
     blue del día y se descarga como PDF para mandarle al cliente.
   - Facturas: para cobrar un trabajo ya hecho. Mismo armado que los presupuestos (y se guardan
     con ellos), con la grabación cobrada por hora: cada hora empezada cuenta entera.
   - En la compu (localhost) con ?demo, o en el archivo de prueba: ejemplos guardados en el navegador. */
(() => {
'use strict';

const NOMBRE = 'Christophe Mihura';
const SITE = 'https://chrismihura.com/guiones/';
const LOCAL = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const DEMO = LOCAL && (new URLSearchParams(location.search).has('demo') || !!window.CM_PRUEBA);

/* Firebase. Estos datos son públicos a propósito: lo que protege los guiones son las reglas
   de la base, que solo dejan leer y escribir a la cuenta de Christophe. */
const FB_V = '13.4.0';
const FB_CFG = {apiKey: 'AIzaSyDm9K9Xjtp0Q1QjZ2gTXb7Rf3eARTpnF9k', authDomain: 'guiones-chrismihura.firebaseapp.com',
  projectId: 'guiones-chrismihura', storageBucket: 'guiones-chrismihura.firebasestorage.app',
  messagingSenderId: '1052968657098', appId: '1:1052968657098:web:589560116d9385acd61433'};
const RECAPTCHA = '6Lf9v0guAAAAACeRz69kHbN-RI08DLyOV54Kt4fe';
const MODELOS = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];   // el rápido primero; el segundo, de respaldo
const fbMod = m => import(`https://www.gstatic.com/firebasejs/${FB_V}/firebase-${m}.js`);

/* ================= Vocabulario ================= */
const ENC = [
  {id:'gpg',  n:'Gran plano general', s:'Muy amplio'},
  {id:'pg',   n:'Plano amplio',       s:'Amplio'},
  {id:'pm',   n:'Plano medio',        s:'Medio'},
  {id:'pp',   n:'Primer plano',       s:'Primer plano'},
  {id:'ppp',  n:'Muy cerrado',        s:'Muy cerrado'},
  {id:'det',  n:'Detalle',            s:'Detalle'},
  {id:'sh',   n:'Sobre hombro',       s:'Sobre hombro'},
  {id:'pov',  n:'Subjetiva (POV)',    s:'Subjetiva'},
  {id:'arch', n:'Material de archivo',s:'Archivo'},
  {id:'graf', n:'Gráfica / pantalla', s:'Gráfica'},
];
const SOP = [
  {id:'tripode', n:'Trípode'},
  {id:'mano',    n:'En mano'},
  {id:'gimbal',  n:'Gimbal'},
  {id:'slider',  n:'Slider'},
  {id:'dron',    n:'Dron'},
];
const MOV = [
  {id:'fija',    n:'Fija'},
  {id:'paneo',   n:'Paneo'},
  {id:'tilt',    n:'Tilt'},
  {id:'trav',    n:'Travelling'},
  {id:'seg',     n:'Seguimiento'},
  {id:'zoom',    n:'Acercamiento'},
  {id:'orbital', n:'Orbital'},
  {id:'foco',    n:'Cambio de foco'},
];
const ANG = [
  {id:'normal',   n:'Normal'},
  {id:'picado',   n:'Picado'},
  {id:'contra',   n:'Contrapicado'},
  {id:'cenital',  n:'Cenital'},
  {id:'holandes', n:'Holandés'},
  {id:'ras',      n:'Al ras del piso'},
];
const TRANS = [
  {id:'corte',      n:'Corte'},
  {id:'continua',   n:'Sin corte',       d:'La toma sigue de corrido'},
  {id:'match',      n:'Match cut',       d:'Un movimiento empalma con la siguiente'},
  {id:'negro',      n:'Fundido a negro'},
  {id:'encadenado', n:'Encadenado',      d:'Una imagen se funde en la otra'},
  {id:'barrido',    n:'Barrido',         d:'Paneo rápido que tapa el corte'},
  {id:'loop',       n:'Loop',            d:'El final empalma con el principio'},
];
const TIPOS = ['Reel','Publicidad','Sketch','Videoclip','Entrevista','Detrás de escena','Institucional','Otro'];
const FORMATOS = ['9:16','16:9','1:1','4:5'];
const FMT_WORD = {'9:16':'Vertical','16:9':'Horizontal','1:1':'Cuadrado','4:5':'Feed'};
const NEC = [
  {id:'personas',  n:'Personas',  ph:'Ej.: 2 actores, 1 cadete'},
  {id:'lugares',   n:'Lugares',   ph:'Ej.: una casa con timbre'},
  {id:'objetos',   n:'Objetos',   ph:'Ej.: invitación en papel'},
  {id:'vestuario', n:'Vestuario', ph:'Ej.: remeras lisas, sin logos'},
];
const PCOL = ['#FFD600','#FF8A5B','#7FD1C7','#B9A3FF','#F59AC0','#9BD86B','#F2B84B','#6FB7FF','#E6DCC0','#FF6F91'];
const SCOL = ['#FFD600','#7FD1C7','#FF8A5B','#B9A3FF','#9BD86B','#F59AC0','#6FB7FF','#F2B84B','#FF6F91','#4FD1A5','#E6DCC0','#C792EA'];
const WPS = 2.6;           // palabras por segundo al leer en voz alta
const SIN_TEXTO = 2;       // segundos estimados para una toma sin texto
const NO_SE_GRABA = ['arch','graf'];

const mapOf = a => Object.fromEntries(a.map(x => [x.id, x]));
const ENCm = mapOf(ENC), SOPm = mapOf(SOP), MOVm = mapOf(MOV), ANGm = mapOf(ANG), TRm = mapOf(TRANS);

/* ================= Utilidades ================= */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const byId = (arr, id) => (arr || []).find(x => x.id === id);
const pad = n => String(n).padStart(2, '0');
const okColor = c => /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#FFD600';
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return n > 0 ? n : 0; };
const clone = o => JSON.parse(JSON.stringify(o));
const str = v => typeof v === 'string' ? v.trim() : '';
const okId = v => typeof v === 'string' && /^[A-Za-z0-9_-]{12,40}$/.test(v);
const cap = s => { s = String(s || ''); const i = s.search(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ¿¡]/); return i < 0 ? s : s.slice(0, i) + s.charAt(i).toUpperCase() + s.slice(i + 1); };
/* Mayúscula en la primera letra que no esté entre (paréntesis) ni [corchetes] */
function capText(s){
  s = String(s || ''); let d = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(' || ch === '[') d++;
    else if ((ch === ')' || ch === ']') && d) d--;
    else if (!d && /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(ch)) return s.slice(0, i) + ch.toUpperCase() + s.slice(i + 1);
  }
  return s;
}
/* Una línea de audio: "Nombre: texto" con mayúscula en el nombre y en el texto */
function capLine(l){
  l = dashLine(l);
  const m = l.match(/^([^:\[\]()*"“”]{1,34}?)(\s*:\s*)(.*)$/);
  return m && /[a-záéíóúñ]/i.test(m[1]) ? cap(m[1]) + ': ' + capText(m[3]) : capText(l);
}
const hash = s => { s = String(s || '').trim().replace(/\s+/g, ' '); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };

function fmtS(s){
  s = Math.max(0, Math.round(s));
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)}:${pad(s % 60)} min`;
}
function fmtDate(ts){
  if (!ts) return '';
  return new Date(ts).toLocaleDateString('es-AR', {day:'numeric', month:'short', year:'numeric'}).replace(/\./g, '');
}
function fmtDia(iso){
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00');
  if (isNaN(d)) return iso;
  return cap(d.toLocaleDateString('es-AR', {weekday:'long', day:'numeric', month:'long'}).replace(/\./g, '').replace(',', ''));
}
function ago(ts){
  const d = Math.round((new Date().setHours(0,0,0,0) - new Date(ts).setHours(0,0,0,0)) / 864e5);
  if (d <= 0) return 'Hoy';
  if (d === 1) return 'Ayer';
  if (d < 7) return `Hace ${d} días`;
  return fmtDate(ts);
}

/* ================= Estado ================= */
const LS = 'cm-guiones-v1', PREF = 'cm-guiones-pref';
const S = { guiones: [], cur: null, view: 'escribir', screen: 'doc', theme: 'cine', q: '', lib: 'todos',
  visor: null, verCliente: false, ready: false, loadNote: '', auth: 'cargando', user: null,
  modo: 'inicio', pres: [], curP: null, pview: 'armar' };
const cur = () => S.visor ? S.visor.g : byId(S.guiones, S.cur);

function normalize(g, o = {}){
  g = Object.assign({ id: uid(), creado: Date.now(), editado: Date.now(), cliente:'', titulo:'', tipo:'Reel', formato:'9:16',
    duracion:'', fecha:'', hora:'', version:1, idea:'', planos:[], escenas:[], necesitamos:{} }, g || {});
  if (!FORMATOS.includes(g.formato)) g.formato = '9:16';
  g.hora = okHora(g.hora);
  if (!TIPOS.includes(g.tipo)) g.tipo = 'Otro';
  const lk = g.links && typeof g.links === 'object' ? g.links : {};
  g.links = {}; ['c', 'e'].forEach(a => { if (okId(lk[a])) g.links[a] = lk[a]; });
  g.necesitamos = Object.assign({}, g.necesitamos);
  NEC.forEach(n => {
    const arr = Array.isArray(g.necesitamos[n.id]) ? g.necesitamos[n.id] : [];
    g.necesitamos[n.id] = arr.map(it => typeof it === 'string' ? {id: uid(), t: it} : Object.assign({id: uid(), t: ''}, it));
  });
  g.planos = (Array.isArray(g.planos) ? g.planos : []).map((p, i) =>
    Object.assign({id: uid(), color: PCOL[i % PCOL.length], enc:'', sop:'', mov:'', ang:'', det:'', lugar:''}, p));
  g.escenas = (Array.isArray(g.escenas) ? g.escenas : []).map(e => Object.assign({id: uid(), titulo:'', lugar:'', ie:'', dn:'', borrador:'', org:'', imagen:''}, e, {
    tomas: (Array.isArray(e.tomas) ? e.tomas : []).map(t => Object.assign({id: uid(), plano: null, video:'', audio:'', dur:'', trans:'corte'}, t))
  }));
  if (!o.visor) {
    // Guiones armados antes de la hoja libre: escribimos su borrador a partir de las tomas
    const L = letters(g);
    g.escenas.forEach(e => {
      if (typeof e.borrador !== 'string') e.borrador = '';
      if (!e.borrador.trim() && e.tomas.some(t => (t.video + t.audio).trim() || t.plano)) {
        e.borrador = e.tomas.map(t => tomaToText(g, t, L)).filter(Boolean).join('\n\n');
        e.org = hash(e.borrador);
      }
    });
  }
  return g;
}
function tomaToText(g, t, L){
  const p = byId(g.planos, t.plano), out = [];
  let v = String(t.video || '').trim();
  if (p) {
    const d = planoTxt(p);
    const cam = [d.sop, d.mov, d.ang].filter(Boolean).map((x, i) => i ? x.toLowerCase() : x).join(', ');
    v = `${planoLinea(nombresPlanos(g).get(p.id) || 'Sin encuadre')}${cam ? ' · ' + cam : ''}${p.det ? ' · ' + p.det : ''}:${v ? ' ' + v : ''}`;
  }
  if (v) out.push(v);
  if (String(t.audio || '').trim()) out.push(String(t.audio).trim());
  if (t.trans && t.trans !== 'corte') out.push('Transición: ' + (TRm[t.trans] || TRm.corte).n);
  return out.join('\n');
}

/* ---------- Guardado ----------
   Con la cuenta de Christophe: un documento por guion en Firebase (guiones/<id>) y, por cada
   link compartido, una copia lista para leer (links/<código>).
   En modo de prueba: todo junto en el navegador (localStorage). */
const DB = { db: null, on: false, dirty: new Set(), busy: new Set(), again: new Set(), err: false, ck: {}, ckBusy: new Set(), ckAgain: new Set(), unsub: [] };
let saveT;
function save(id){
  if (S.visor) return;
  if (id) DB.dirty.add(id);
  setSave('saving');
  clearTimeout(saveT);
  saveT = setTimeout(flush, DB.on ? 800 : 300);
}
function savePref(){ lsSet(PREF, JSON.stringify({cur: S.cur, theme: S.theme, modo: S.modo, curP: S.curP})); }
async function flush(){
  if (!DB.on) {
    if (!DEMO) return;   // sin conexión a la base todavía: queda pendiente
    DB.dirty.clear();
    const ok = lsSet(LS, JSON.stringify({v: 2, guiones: S.guiones})) && lsSet(LSP, JSON.stringify({v: 1, presupuestos: S.pres}));
    setSave(ok ? 'ok' : 'err');
    return;
  }
  const ids = [...DB.dirty]; DB.dirty.clear();
  await Promise.all(ids.map(writeDoc));
  setSave(DB.dirty.size || DB.busy.size ? 'saving' : DB.err ? 'err' : 'ok');
}
async function writeDoc(id){
  if (DB.busy.has(id)) { DB.again.add(id); return; }
  DB.busy.add(id);
  try {
    const pr = isP(id), g = byId(pr ? S.pres : S.guiones, id), ref = DB.db.doc((pr ? 'presupuestos/' : 'guiones/') + id);
    if (g) { await ref.set({v: pr ? 1 : 2, editado: g.editado, json: JSON.stringify(g)}); if (!pr) await writeLinks(g); }
    else await ref.delete();
    DB.err = false;
  } catch (e) {
    DB.err = true;
    if (e && e.code === 'resource-exhausted') toast('Se llegó al límite de guardado gratis de hoy. Mañana vuelve a andar solo.');
  }
  DB.busy.delete(id);
  if (DB.again.delete(id)) await writeDoc(id);
}
/* Links compartidos: guardamos lo que ve cada uno (el cliente, sin notas internas; el equipo,
   todo) y solo lo reescribimos si cambió algo que ellos ven. */
const LJ = {};
async function writeLinks(g){
  for (const aud of ['c', 'e']) {
    const id = g.links[aud]; if (!id) continue;
    const json = JSON.stringify(slim(aud === 'c' ? forClient(g) : g));
    if (LJ[id] === json) continue;
    await DB.db.doc('links/' + id).set({aud, editado: g.editado, json});
    LJ[id] = json;
  }
}
function dropLink(id){ delete LJ[id]; if (DB.on) DB.db.doc('links/' + id).delete().catch(() => {}); }
function setSave(st){
  const el = $('#save'); if (!el) return;
  el.className = 'save ' + (st === 'ok' ? '' : st);
  el.textContent = st === 'saving' ? 'Guardando…' : st === 'err' ? 'No se pudo guardar' : 'Guardado';
}
function touch(g){ g.editado = Date.now(); save(g.id); }

function loadLocal(){
  try {
    const d = JSON.parse(lsGet(LS) || 'null');
    if (d && Array.isArray(d.guiones)) S.guiones = d.guiones.map(g => normalize(g));
  } catch (e) { /* datos rotos: arrancamos de cero */ }
  if (!S.guiones.length && typeof window.GUIONES_DEMO === 'function') S.guiones = window.GUIONES_DEMO().map(g => normalize(g));
  S.guiones.forEach(pruneUnused);
  try {
    const d = JSON.parse(lsGet(LSP) || 'null');
    if (d && Array.isArray(d.presupuestos)) S.pres = d.presupuestos.map(normalizeP);
  } catch (e) {}
  if (!S.pres.length && typeof window.PRES_DEMO === 'function') S.pres = window.PRES_DEMO().map(normalizeP);
}
function loadPref(){
  try {
    const p = JSON.parse(lsGet(PREF) || 'null');
    if (!p) { if (window.CM_PRUEBA && window.CM_PRUEBA.modo === 'pres') S.modo = 'pres'; return; }
    S.theme = p.theme === 'papel' ? 'papel' : 'cine';   // al abrir: siempre el inicio, nada abierto
  } catch (e) {}
}
const newest = arr => arr.length ? [...arr].sort((a, b) => b.editado - a.editado)[0] : null;
// Ya no abre nada solo: si el guion abierto se borró, vuelve a la lista
function pickCur(){ if (S.cur && !byId(S.guiones, S.cur)) S.cur = null; }

/* Deshacer */
const H = [];
function snap(){ const g = cur(); if (!g || S.visor) return; H.push({id: g.id, data: JSON.stringify(g)}); if (H.length > 80) H.shift(); }
function undo(){
  const s = H.pop();
  if (!s) { toast('No hay nada para deshacer'); return; }
  const g = normalize(JSON.parse(s.data));
  g.editado = Date.now();
  const i = S.guiones.findIndex(x => x.id === s.id);
  if (i >= 0) S.guiones[i] = g; else S.guiones.unshift(g);
  S.cur = s.id; save(g.id); render(); toast('Listo, deshecho');
}

/* Tildes del rodaje: con la cuenta se guardan en Firebase; en un link, en el navegador de quien graba */
const ckKey = id => 'cm-rodaje:' + id;
function checks(id){
  if (DB.on && !S.visor) return DB.ck[id] || {};
  try { return JSON.parse(lsGet(ckKey(id)) || '{}') || {}; } catch (e) { return {}; }
}
async function setChecks(id, o){
  if (DB.on && !S.visor) {
    DB.ck[id] = o;
    if (DB.ckBusy.has(id)) { DB.ckAgain.add(id); return; }
    DB.ckBusy.add(id);
    try { await DB.db.doc('rodaje/' + id).set({ck: DB.ck[id]}); } catch (e) { toast('No se pudo guardar la tilde'); }
    DB.ckBusy.delete(id);
    if (DB.ckAgain.delete(id)) setChecks(id, DB.ck[id]);
    return;
  }
  lsSet(ckKey(id), JSON.stringify(o));
}

/* ================= Lectura del texto ================= */
const TAGS = [
  [/^(m[uú]sica|tema|canci[oó]n)$/i, 'Música'],
  [/^(sfx|sonido|sonidos|efecto|efectos)$/i, 'SFX'],
  [/^(texto|textos|placa|cartel|subs?|subt[ií]tulos?|z[oó]calo|gr[aá]fica)$/i, 'Texto'],
  [/^audio original$/i, 'Audio original'],
  [/^(nota|ojo|importante)$/i, 'Nota'],
];
/* Diálogo escrito con guion en vez de dos puntos: "Juanpe- “Hola”" o "Juanpe - Hola" → "Juanpe: …".
   Solo si lo de antes del guion parece un nombre (o lo de después va entre comillas). */
const NO_NOMBRE = /^(plano|toma|tomas|escena|c[aá]mara|exterior|interior|ext|int|d[ií]a|noche|corte|fundido|detalle|inserto|fin|final|inicio|transici[oó]n)\b/i;
function dashLine(raw){
  const line = String(raw || '').trim();
  const m = line.match(/^([^:\[\]()*"“”«»\-–—]{1,30}?)(\s*)([-–—]+)(\s*)(.*)$/);
  if (!m || !m[5].trim() || !(m[2] || m[4] || /^["“«]/.test(m[5]))) return line;
  const who = m[1].trim(), words = who.split(/\s+/), quoted = /^["“«]/.test(m[5]);
  if (!/[a-záéíóúñ]/i.test(who) || NO_NOMBRE.test(who) || words.length > 3) return line;
  const nombre = words.every(w => /^[A-ZÁÉÍÓÚÑ0-9]/.test(w)) || /^(vo|v\.o\.?|off)\b/i.test(who);
  return quoted || nombre ? `${who}: ${m[5].trim()}` : line;
}
function parseLine(raw){
  const line = dashLine(raw);
  if (!line) return {k:'blank'};
  let m = line.match(/^([^:\[\]()*"“”]{1,30}?)\s*\((vo|v\.o\.?|off|voz en off)\)\s*:\s*(.*)$/i);
  if (m) return {k:'vo', who: m[1].trim(), body: m[3]};
  m = line.match(/^([^:\[\]()*"“”]{1,34}?)\s*:\s*(.*)$/);
  if (m && /[a-záéíóúñ]/i.test(m[1])) {
    const pre = m[1].trim(), body = m[2];
    let mm;
    if ((mm = pre.match(/^(?:vo|v\.o\.?|voz en off|off)(?:\s+(.+))?$/i))) return {k:'vo', who: mm[1] ? mm[1].trim() : '', body};
    if (/^(pregunta|p)$/i.test(pre)) return {k:'q', body};
    if (/^(audio|video|transici[oó]n)$/i.test(pre)) return {k:'txt', body};
    if (/^plano\b/i.test(pre)) return {k:'txt', body: line};
    for (const [re, tag] of TAGS) if (re.test(pre)) return {k:'tag', tag, body};
    if (pre.split(/\s+/).length <= 3) return {k:'dlg', who: pre, body};
  }
  return {k:'txt', body: line};
}
const unq = s => String(s).replace(/^\s*[“"«]/, '').replace(/[”"»](\s*(\(.*)?)$/, '$1');

/* Lo que se dice va siempre entre comillas, y cómo se dice (lo que está entre paréntesis) va después:
   Juanpe  “Bueno dale, nos vemos esta noche entonces” (confundido pero aceptando) */
const COMI = /^[\s“”"«»]+|[\s“”"«»]+$/g;
function dicho(body, showInt){
  const acot = [], notas = [];
  const s = unq(body).replace(/\[([^\]]+)\]/g, (_, x) => { notas.push(x.trim()); return ' '; }).replace(/\(([^()]+)\)/g, (_, x) => { acot.push(x.trim()); return ' '; })
    .replace(/\s{2,}/g, ' ').replace(/\s+([.,;:!?…])/g, '$1').replace(COMI, '').trim();
  const t = inl(s, showInt);
  return [t ? `<span class="dicho">“${t}”</span>` : '',
    ...acot.filter(Boolean).map(x => `<span class="acot">(${esc(x)})</span>`),
    ...(showInt ? notas.filter(Boolean).map(x => `<span class="int" title="Nota interna: el cliente no la ve">${esc(x)}</span>`) : [])].filter(Boolean).join(' ');
}
function inl(s, showInt){
  let h = esc(s);
  h = h.replace(/\[([^\]]+)\]/g, (_, x) => showInt ? `<span class="int" title="Nota interna: el cliente no la ve">${x}</span>` : '');
  h = h.replace(/\*([^*]+)\*/g, '<mark>$1</mark>');
  h = h.replace(/\(([^()]+)\)/g, '<span class="acot">($1)</span>');
  return h.replace(/[ \t]{2,}/g, ' ').trim();
}
const trimGaps = h => h.replace(/^(<div class="ln-gap"><\/div>)+|(<div class="ln-gap"><\/div>)+$/g, '');

let LET = new Map(), SPK = new Map();
// un mismo nombre con o sin tilde, o con otras mayúsculas, es la misma persona
const kNom = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const spkC = who => (SPK.get(kNom(who || 'Voz en off')) || {}).c || 'var(--ink3)';

const TAGCLI = {SFX: 'Sonido', Texto: 'En pantalla'};
const tagN = (tag, o) => (o.cli && TAGCLI[tag]) || tag;
function fmtAudio(text, o = {}){
  let out = '', prev = '';
  for (const l of String(text || '').split('\n').map(parseLine)) {
    if (l.k === 'blank') { out += '<div class="ln-gap"></div>'; prev = ''; continue; }
    const b = ['dlg', 'vo', 'q'].includes(l.k) ? dicho(l.body, o.int) : inl(l.k === 'txt' ? l.body : unq(l.body), o.int);
    if (l.k === 'dlg' || l.k === 'vo') {
      const name = l.who || 'Voz en off';
      const key = l.k + '|' + name.toLowerCase();
      if (!b) continue;
      const cont = key === prev ? ' cont' : '';
      prev = key;
      out += `<div class="ln dlg${l.k === 'vo' ? ' vo' : ''}${cont}" style="--c:${spkC(name)}"><span class="who">${esc(name)}${l.k === 'vo' ? '<em>VO</em>' : ''}</span><span class="say">${b}</span></div>`;
      continue;
    }
    prev = '';
    if (!b) continue;
    if (l.k === 'q') out += `<div class="ln dlg q"><span class="who">Pregunta</span><span class="say">${b}</span></div>`;
    else if (l.k === 'tag') out += `<div class="ln tag"><span class="pill">${esc(tagN(l.tag, o))}</span><span class="say">${b}</span></div>`;
    else out += `<div class="ln txt">${b}</div>`;
  }
  return trimGaps(out);
}
function fmtVideo(text, o = {}){
  let out = '';
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) { out += '<div class="ln-gap"></div>'; continue; }
    const m = line.match(/^([^:\[\]()*]{1,22}?)\s*:\s*(.*)$/);
    let done = false;
    if (m) for (const [re, tag] of TAGS) if (re.test(m[1].trim())) {
      const b = inl(m[2], o.int);
      if (b) out += `<div class="ln tag"><span class="pill">${esc(tag)}</span><span class="say">${b}</span></div>`;
      done = true; break;
    }
    if (done) continue;
    const b = conPj(inl(line, o.int));
    if (b) out += `<p class="ln">${b}</p>`;
  }
  return trimGaps(out);
}
function fmtPara(text, o = {}){
  return String(text || '').split('\n').map(l => inl(l, o.int)).filter(Boolean).map(l => `<p>${l}</p>`).join('');
}

/* ================= Cálculos ================= */
const countWords = s => (String(s).match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+/g) || []).length;
/* Segundos estimados de una toma: lo que se habla, las pausas entre una línea y otra,
   los silencios marcados (pausa, se miran…) y, si nadie habla, el tiempo de la acción.
   Si el organizador calculó los segundos entendiendo la escena (t.est), manda eso. */
const PAUSA = /\([^)]*\b(pausa|silencio|se miran|lo mira|la mira|miran|espera|suspira|piensa|duda|se r[ií]e|se levanta|se levantan)[^)]*\)/gi;
function localSecs(t){
  let w = 0, n = 0, p = 0;
  for (const l of String(t.audio || '').split('\n').map(parseLine)) {
    if (l.k === 'blank') continue;
    p += (String(l.body).match(PAUSA) || []).length;
    if (l.k === 'dlg' || l.k === 'vo' || l.k === 'q' || l.k === 'txt') {
      const k = countWords(l.body.replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' '));
      if (k) { w += k; n++; }
    }
  }
  const accion = countWords(String(t.video || '').replace(/\[[^\]]*\]/g, ' '));
  const base = w ? w / WPS + Math.max(0, n - 1) * 0.5 + 0.4 : Math.min(6, Math.max(SIN_TEXTO, accion / 4));
  return base + p * 0.8;
}
const autoSecs = t => num(t.est) || localSecs(t);
const tomaSecs = t => num(t.dur) || autoSecs(t);
const escSecs = e => e.tomas.reduce((a, t) => a + tomaSecs(t), 0);
const totSecs = g => g.escenas.reduce((a, e) => a + escSecs(e), 0);
const nTomas = g => g.escenas.reduce((a, e) => a + e.tomas.length, 0);

/* Cada plano se llama por su encuadre: "Amplio", "Medio", "Detalle"… Si hay dos con el mismo encuadre,
   el segundo es "Amplio 2". Las letras quedan solo por dentro (para ordenar y para guiones viejos) */
function nombresPlanos(g){
  const L = letters(g), m = new Map(), cnt = {};
  const ord = [...g.planos].sort((a, b) => (L.get(a.id) || '').length - (L.get(b.id) || '').length || (L.get(a.id) || '').localeCompare(L.get(b.id) || ''));
  ord.forEach(p => { const b = (ENCm[p.enc] || {}).s || 'Sin encuadre'; cnt[b] = (cnt[b] || 0) + 1; m.set(p.id, cnt[b] > 1 ? `${b} ${cnt[b]}` : b); });
  return m;
}
let NOMP = new Map();
const pNom = p => NOMP.get(p.id) || (ENCm[p.enc] || {}).s || 'Sin encuadre';
// Cómo se escribe en el borrador: "Plano amplio 2 · trípode, fija · Los dos en el banco: …"
const planoLinea = n => /^(plano|primer plano)/i.test(n) ? n : 'Plano ' + n.charAt(0).toLowerCase() + n.slice(1);
function planoDeLinea(line, NP, byLetter){
  let m = line.match(/^plano\s+([A-Z]{1,2})\b[^:]*:\s*(.*)$/);
  if (m && byLetter && byLetter.has(m[1])) return {id: byLetter.get(m[1]), rest: m[2]};
  const k = kNom(line);
  for (const [id, n] of [...NP].sort((a, b) => b[1].length - a[1].length)) {
    const lab = kNom(planoLinea(n)); if (!k.startsWith(lab)) continue;
    m = line.slice(lab.length).match(/^(?:\s*·[^:\n]*)?\s*:\s*(.*)$/);
    if (m) return {id, rest: m[1]};
  }
  return null;
}
function letters(g){
  const m = new Map(); let i = 0;
  const L = n => { let s = ''; n++; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
  for (const e of g.escenas) for (const t of e.tomas) if (t.plano && !m.has(t.plano) && byId(g.planos, t.plano)) m.set(t.plano, L(i++));
  for (const p of g.planos) if (!m.has(p.id)) m.set(p.id, L(i++));
  return m;
}
/* El elenco: los que hablan, los anotados en "Personas" y los que actúan sin hablar ("Anita tira facha…").
   Cada uno con su color, el mismo en todo el guion. */
const GENERICO = /^(actor|actriz|actores|actrices|extra|extras|cadete|cadetes|persona|personas|gente|amigo|amiga|amigos|amigas|cliente|clientes|modelo|modelos|equipo|p[uú]blico|due[ñn]o|due[ñn]a|chico|chica|chicos|chicas|nene|nena|ni[ñn]o|ni[ñn]a|ni[ñn]os|hombre|mujer|hombres|mujeres|se[ñn]or|se[ñn]ora|mozo|moza|vendedor|vendedora|invitado|invitada|invitados|voz|locutor|locutora|conductor|conductora|grupo|todos|todas|quien|un|una|unos|unas|el|la|los|las|\d+)$/i;
function nombresDe(t){
  return String(t || '').replace(/\[[^\]]*\]/g, ' ').split(/,|;|\s+y\s+|\s+e\s+|\//).map(x => x.split(/\s*[(:\-–—]/)[0].trim())
    .filter(n => { const w = n.split(/\s+/); return n.length >= 2 && w.length <= 2 && w.every(x => /^[A-ZÁÉÍÓÚÑ]/.test(x)) && !GENERICO.test(w[0]); });
}
// Palabras que pueden empezar una acción pero no son una persona
const NO_PJ = new Set(('la el los las un una unos unas lo le les se al del de en con sin por para desde hacia sobre entre tras mientras cuando luego despues antes entonces ahora aca ahi alli aqui todo toda todos todas ambos ambas cada otro otra otros otras nadie alguien ella ellos ellas nosotros yo vos tu su sus mi mis este esta estos estas ese esa esos esas esto eso aquel aquella '
  + 'escenas primer primero primera segundo segunda tercer ultimo ultima plano planos camara camaras close insert inserto insertos corte toma tomas detalle detalles texto textos fondo video videos imagen imagenes musica sonido sonidos logo fade fundido flashback flashbacks transicion zoom paneo travelling dron drone vista escena final fin inicio comienza empieza termina aparece aparecen vuelve vuelven sigue siguen entra entran sale salen llega llegan hay es son estan vemos ves muestra muestran grabado grabada grabados igual mismo misma tambien y pero si no muy mas menos tal gente personas cliente clientes actor actriz actores actrices cadete mano manos celular puerta calle mesa ambiente pantalla grafica graficas animacion montaje secuencia slow timelapse cartel subtitulo subtitulos voz off broll titulo titulos placa placas foto fotos producto productos pedido local frente afuera adentro arriba abajo despacio rapido lento lenta nota ojo definir idea opcion contraplano general medio americano picado contrapicado cenital over shot pov solo sola juntos juntas').split(' '));
const DESPUES_NO = new Set('el la los las un una unos unas al del de en con sin por para a desde hacia sobre entre que y e o u lo le les mi su sus tu este esta ese esa todo toda todos todas otro otra muy mas up shot of the plano camara mientras cuando como tambien'.split(' '));
function nombresAccion(g){
  const cand = new Map(), L = '[A-ZÁÉÍÓÚÑ][a-záéíóúñü]+';
  const re = new RegExp(`^(${L}(?:\\s*(?:,|\\by\\b|\\be\\b)\\s*${L})*)\\s+([a-záéíóúñü]+)`);
  g.escenas.forEach(e => e.tomas.forEach(t => String(t.video || '').split(/\n|(?<=[.!?…])\s+/).forEach(raw => {
    const l = sinPlano(raw).replace(/^[\s\-–—•*"“'(]+/, '');
    // después del nombre viene lo que hace: "Anita tira", "Agus se acerca", "Facu no entiende"
    const m = l.match(re); if (!m || DESPUES_NO.has(kNom(m[2])) || !/^(se|no|ya|recien|tambien)$|(a|e|o|an|en|ia|ian)$/.test(kNom(m[2])) || /[^aeiouáéíóú]o$/.test(m[2]) && !/ó$/.test(m[2])) return;
    m[1].split(/\s*(?:,|\by\b|\be\b)\s*/).forEach(n => {
      const k = kNom(n); if (!n || NO_PJ.has(k) || GENERICO.test(n) || /(ando|iendo|ados|idos|adas|idas)$/.test(k)) return;
      cand.set(k, {name: n, c: (cand.get(k) || {c: 0}).c + 1});
    });
  })));
  // un verbo en plural ("Caminan juntos") se parece a un nombre: esos cuentan solo si aparecen más de una vez
  return [...cand.values()].filter(x => !/(an|en)$/.test(kNom(x.name)) || x.c > 1).map(x => x.name);
}
function speakers(g){
  const m = new Map(); let i = 0;
  const add = name => { const k = kNom(name); if (k && !m.has(k)) m.set(k, {name, c: SCOL[i++ % SCOL.length]}); };
  for (const l of dialogs(g)) if (l.k === 'dlg' || l.k === 'vo') add(l.who || 'Voz en off');
  ((g.necesitamos || {}).personas || []).forEach(it => nombresDe(it.t).forEach(add));
  nombresAccion(g).forEach(add);
  return m;
}
/* Cada persona del elenco, con su color, también cuando aparece en lo que se ve */
let CAST_RE = null;
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function castRe(){
  const ns = [...SPK.values()].map(x => x.name).filter(n => n.length >= 3 && !/^(voz en off|pregunta)$/i.test(n)).sort((a, b) => b.length - a.length);
  return ns.length ? new RegExp(`(?<![\\p{L}\\d])(${ns.map(n => reEsc(esc(n))).join('|')})(?![\\p{L}\\d])`, 'giu') : null;
}
function conPj(html){
  if (!CAST_RE || !html) return html;
  return html.split(/(<[^>]+>)/).map(part => part.startsWith('<') ? part : part.replace(CAST_RE, m => `<b class="pj" style="--c:${spkC(m)}">${m}</b>`)).join('');
}
function prep(g){ LET = letters(g); NOMP = nombresPlanos(g); SPK = speakers(g); CAST_RE = castRe(); }
function pruneUnused(g){
  const used = new Set(); g.escenas.forEach(e => e.tomas.forEach(t => t.plano && used.add(t.plano)));
  const before = g.planos.length; g.planos = g.planos.filter(p => used.has(p.id));
  return g.planos.length !== before;
}
function planoTxt(p){
  const graba = !NO_SE_GRABA.includes(p.enc);
  return {
    enc: (ENCm[p.enc] || {}).s || 'Sin encuadre',
    sop: graba ? ((SOPm[p.sop] || {}).n || '') : '',
    mov: graba ? ((MOVm[p.mov] || {}).n || '') : '',
    ang: graba && p.ang && p.ang !== 'normal' ? ((ANGm[p.ang] || {}).n || '') : '',
    nota: p.enc === 'arch' ? 'Material ya grabado' : p.enc === 'graf' ? 'Se arma en edición' : '',
  };
}
const IE = {INT: 'Interior', EXT: 'Exterior'}, DN = {'DÍA': 'De día', NOCHE: 'De noche'};
// Sin repetir: si el lugar ya dice "Interior" (o "de noche"), no se agrega otra vez
const lugarOf = e => {
  const out = [];
  [e.lugar, IE[e.ie], DN[e.dn] && (IE[e.ie] ? DN[e.dn].toLowerCase() : DN[e.dn])].forEach(x => {
    const k = normTxt(x);
    if (k && !out.some(y => { const ky = normTxt(y); return ky.includes(k) || k.includes(ky); })) out.push(String(x).trim());
  });
  return out.join(' · ');
};
const fmtClass = f => f === '16:9' ? 'fmt-h' : (f === '1:1' || f === '4:5') ? 'fmt-s' : 'fmt-v';
function titleMix(t){
  const w = String(t || 'Sin título').trim().split(/\s+/);
  if (w.length === 1) return esc(w[0]);
  const last = w.pop();
  return `${esc(w.join(' '))} <i>${esc(last)}</i>`;
}
const WM = `<span class="wm">Christophe <i>Mihura</i></span>`;

/* Estado de cada escena respecto de su hoja libre */
function escState(e){
  const has = e.borrador.trim();
  if (!has) return e.tomas.length ? 'ok' : 'vacia';
  if (!e.tomas.length) return 'nueva';
  return e.org === hash(e.borrador) && (e.orgImg || '') === imgH(e) ? 'ok' : 'cambio';
}
const imgH = e => String(e.imagen || '').trim() ? hash(e.imagen) : '';
const pendientes = g => g.escenas.filter(e => ['nueva', 'cambio'].includes(escState(e)));

/* Si cambiás una toma desde el Guion, la hoja de Escribir se reescribe para que diga lo mismo
   (solo en escenas que ya estaban organizadas: un texto a medio escribir no se toca). */
function escSig(g, e, L){
  return JSON.stringify(e.tomas.map(t => { const p = byId(g.planos, t.plano); return [t.video, t.audio, t.trans, p && [L.get(p.id), p.enc, p.sop, p.mov, p.ang, p.det]]; }));
}
function sigs(g){ const L = letters(g); return new Map(g.escenas.map(e => [e.id, ['ok', 'vacia'].includes(escState(e)) ? escSig(g, e, L) : null])); }
function syncDrafts(g, before){
  const L = letters(g); let n = 0;
  g.escenas.forEach(e => {
    const b = before.get(e.id);
    if (b == null || escSig(g, e, L) === b) return;
    e.borrador = e.tomas.map(t => tomaToText(g, t, L)).filter(Boolean).join('\n\n');
    e.org = hash(e.borrador); n++;
  });
  if (n) touch(g);
}

/* ================= Íconos ================= */
let SVGN = 0;
const FIG = '<circle cx="0" cy="-39" r="10"/><path d="M-16-24q0-4 4-4h24q4 0 4 4l-2 36h-28z"/><path d="M-12 12h10l-1 38h-7zM2 12h10l-2 38h-7z"/>';
const fig = (cx, cy, k, op = 1) => `<g transform="translate(${cx.toFixed(2)} ${cy.toFixed(2)}) scale(${k.toFixed(3)})" fill="currentColor" fill-opacity="${op}">${FIG}</g>`;
function frameInner(enc, W, H){
  const cx = W / 2, ground = (y) => `<path d="M0 ${y.toFixed(1)}H${W}" stroke="currentColor" stroke-opacity=".4" stroke-width="2"/>`;
  let k;
  switch (enc) {
    case 'gpg': k = H * .26 / 100; return ground(H * .8) + fig(cx, H * .8 - 50 * k, k);
    case 'pg':  k = H * .72 / 100; return ground(H * .9) + fig(cx, H * .9 - 50 * k, k);
    case 'pm':  k = H * .9 / 62;   return fig(cx, H * .1 + 50 * k, k);
    case 'pp':  k = H * .88 / 36;  return fig(cx, H * .12 + 50 * k, k);
    case 'ppp': k = H * .8 / 20;   return fig(cx, H * .55 + 39 * k, k);
    case 'sh':  { const k1 = H * .62 / 36, k2 = H * 1.15 / 36;
                  return fig(W * .64, H * .3 + 50 * k1, k1) + fig(W * .02, H * .05 + 50 * k2, k2, .35); }
    case 'pov': { const s = Math.min(W, H);
                  return `<g fill="currentColor"><rect x="${(cx - s * .2).toFixed(1)}" y="${(H * .3).toFixed(1)}" width="${(s * .4).toFixed(1)}" height="${(s * .62).toFixed(1)}" rx="${(s * .06).toFixed(1)}" fill-opacity=".35"/>
                  <ellipse cx="${(cx - s * .3).toFixed(1)}" cy="${(H * .92).toFixed(1)}" rx="${(s * .16).toFixed(1)}" ry="${(s * .34).toFixed(1)}" transform="rotate(-22 ${(cx - s * .3).toFixed(1)} ${(H * .92).toFixed(1)})"/>
                  <ellipse cx="${(cx + s * .3).toFixed(1)}" cy="${(H * .92).toFixed(1)}" rx="${(s * .16).toFixed(1)}" ry="${(s * .34).toFixed(1)}" transform="rotate(22 ${(cx + s * .3).toFixed(1)} ${(H * .92).toFixed(1)})"/></g>`; }
    case 'det': { const s = Math.min(W, H) * .62, y = H / 2;
                  return `<g fill="currentColor"><rect x="${(cx - s * .46).toFixed(1)}" y="${(y - s * .4).toFixed(1)}" width="${(s * .72).toFixed(1)}" height="${(s * .86).toFixed(1)}" rx="${(s * .12).toFixed(1)}"/></g>
                  <path d="M${(cx + s * .26).toFixed(1)} ${(y - s * .16).toFixed(1)}h${(s * .1).toFixed(1)}a${(s * .17).toFixed(1)} ${(s * .17).toFixed(1)} 0 0 1 0 ${(s * .34).toFixed(1)}h-${(s * .1).toFixed(1)}" fill="none" stroke="currentColor" stroke-width="${(s * .09).toFixed(1)}"/>
                  <path d="M${(cx - s * .22).toFixed(1)} ${(y - s * .56).toFixed(1)}q${(s * .08).toFixed(1)} -${(s * .1).toFixed(1)} 0 -${(s * .2).toFixed(1)}M${(cx + s * .02).toFixed(1)} ${(y - s * .56).toFixed(1)}q${(s * .08).toFixed(1)} -${(s * .1).toFixed(1)} 0 -${(s * .2).toFixed(1)}" fill="none" stroke="currentColor" stroke-opacity=".6" stroke-width="${(s * .05).toFixed(1)}" stroke-linecap="round"/>`; }
    case 'arch': { const x1 = W * .22, x2 = W * .78, hs = Math.min(W, H) * .07; let holes = '';
                  for (let y = hs; y < H; y += hs * 2.4) holes += `<rect x="${(x1 - hs * 1.6).toFixed(1)}" y="${y.toFixed(1)}" width="${hs.toFixed(1)}" height="${hs.toFixed(1)}" rx="1"/><rect x="${(x2 + hs * .6).toFixed(1)}" y="${y.toFixed(1)}" width="${hs.toFixed(1)}" height="${hs.toFixed(1)}" rx="1"/>`;
                  return `<g fill="currentColor">${holes}<rect x="${(x1 + 3).toFixed(1)}" y="${(H * .2).toFixed(1)}" width="${(x2 - x1 - 6).toFixed(1)}" height="${(H * .26).toFixed(1)}" rx="2" fill-opacity=".55"/><rect x="${(x1 + 3).toFixed(1)}" y="${(H * .54).toFixed(1)}" width="${(x2 - x1 - 6).toFixed(1)}" height="${(H * .26).toFixed(1)}" rx="2" fill-opacity=".55"/></g>
                  <path d="M${x1.toFixed(1)} 0V${H}M${x2.toFixed(1)} 0V${H}" stroke="currentColor" stroke-width="2.5"/>`; }
    case 'graf': { const s = Math.min(W, H) * .5, y = H * .42;
                  return `<g fill="currentColor"><rect x="${(cx - s * .5).toFixed(1)}" y="${(y - s * .5).toFixed(1)}" width="${s.toFixed(1)}" height="${(s * .2).toFixed(1)}" rx="2"/><rect x="${(cx - s * .1).toFixed(1)}" y="${(y - s * .5).toFixed(1)}" width="${(s * .2).toFixed(1)}" height="${(s * .95).toFixed(1)}" rx="2"/>
                  <rect x="${(cx - s * .6).toFixed(1)}" y="${(y + s * .66).toFixed(1)}" width="${(s * 1.2).toFixed(1)}" height="${(s * .08).toFixed(1)}" rx="1" fill-opacity=".5"/><rect x="${(cx - s * .42).toFixed(1)}" y="${(y + s * .84).toFixed(1)}" width="${(s * .84).toFixed(1)}" height="${(s * .08).toFixed(1)}" rx="1" fill-opacity=".5"/></g>`; }
    default: { const s = Math.min(W, H) * .22;
               return `<path d="M${cx} ${(H / 2 - s).toFixed(1)}v${(s * 2).toFixed(1)}M${(cx - s).toFixed(1)} ${H / 2}h${(s * 2).toFixed(1)}" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-opacity=".7"/>`; }
  }
}
function frameSVG(enc, fmt){
  const [a, b] = String(fmt || '9:16').split(':').map(Number);
  let W = 100, H = 100;
  if (a > b) H = +(100 * b / a).toFixed(2); else if (a < b) W = +(100 * a / b).toFixed(2);
  const id = 'fc' + (++SVGN);
  const dashed = enc ? '' : ' stroke-dasharray="7 6"';
  return `<svg viewBox="-3 -3 ${W + 6} ${H + 6}" aria-hidden="true"><defs><clipPath id="${id}"><rect width="${W}" height="${H}" rx="6"/></clipPath></defs>`
    + `<rect width="${W}" height="${H}" rx="6" fill="currentColor" fill-opacity="${enc ? .1 : 0}" stroke="currentColor" stroke-width="3.5"${dashed}/>`
    + `<g clip-path="url(#${id})">${frameInner(enc, W, H)}</g></svg>`;
}
const SOPI = {
  tripode: '<rect x="7" y="3" width="10" height="7" rx="1.5"/><circle cx="12" cy="6.5" r="1.7"/><path d="M12 10v3M12 13l-6 8M12 13l6 8M12 13v8"/>',
  mano:    '<rect x="4" y="5" width="12" height="9" rx="1.6"/><path d="M16 8.5l4-2v7.5l-4-2"/><path d="M3 19c1.5-1.2 3 1.2 4.5 0s3 1.2 4.5 0 3 1.2 4.5 0 3 1.2 4.5 0"/>',
  gimbal:  '<rect x="8" y="2.5" width="8" height="6" rx="1.4"/><path d="M5 5.5v3.5a2.5 2.5 0 0 0 2.5 2.5h9A2.5 2.5 0 0 0 19 9V5.5"/><path d="M12 11.5v3"/><rect x="10" y="14.5" width="4" height="7" rx="2"/>',
  slider:  '<rect x="9" y="4" width="7" height="6" rx="1.3"/><path d="M12.5 10v4M2 15h20M4.5 15v5M19.5 15v5"/><path d="M5 7H2.5m0 0L4 5.5M2.5 7 4 8.5M19.5 7H22m0 0-1.5-1.5M22 7l-1.5 1.5"/>',
  dron:    '<circle cx="5" cy="5" r="2.6"/><circle cx="19" cy="5" r="2.6"/><circle cx="5" cy="19" r="2.6"/><circle cx="19" cy="19" r="2.6"/><path d="M7 7l2.6 2.6M17 7l-2.6 2.6M7 17l2.6-2.6M17 17l-2.6-2.6"/><rect x="9.4" y="9.4" width="5.2" height="5.2" rx="1"/>',
};
const ico = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const UI = {
  home:     '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
  fac:      '<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z"/><path d="M9.5 8h5M9.5 11.5h5M9.5 15h3"/>',
  pres:     '<circle cx="12" cy="12" r="9"/><path d="M14.8 9.2c-.5-1-1.5-1.5-2.8-1.5-1.6 0-2.7.8-2.7 1.9 0 2.7 5.6 1.4 5.6 4.4 0 1.2-1.2 2.1-2.9 2.1-1.4 0-2.5-.6-3-1.5M12 6v1.7M12 16.1V18"/>',
  claq:     '<path d="M4 10h16v10H4z"/><path d="M4 10l-.6-3.2L18.6 4l.6 3.2z"/><path d="M8.2 5.9l2.2 3M13 5l2.2 3"/>',
  go:       '<path d="M5 12h14M13 6l6 6-6 6"/>',
  chevD:    '<path d="M6 9l6 6 6-6"/>',
  chevL:    '<path d="M15 6l-6 6 6 6"/>',
  chevR:    '<path d="M9 6l6 6-6 6"/>',
  reloj:    '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  cal:      '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  escribir: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  guion:    '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7M9 8h3"/>',
  rodaje:   '<path d="M4 9h16v11H4z"/><path d="M4 9l2.5-5 3.2 1.3L7.3 9M10.5 9l2.4-4.6 3.2 1.3L13.8 9"/>',
  libretos: '<path d="M4 5h12v9H9l-4 4v-4H4z"/><path d="M18 9h2v9h-1v3l-3-3h-6v-2"/>',
  back:     '<path d="M15 5l-7 7 7 7"/>',
  share:    '<path d="M12 15V3M7.5 7.5L12 3l4.5 4.5"/><path d="M5 12v8h14v-8"/>',
  more:     '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  spark:    '<path d="M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z"/><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  plus:     '<path d="M12 5v14M5 12h14"/>',
  close:    '<path d="M6 6l12 12M18 6L6 18"/>',
  edit:     '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  pdf:      '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19h14"/>',
  check:    '<path d="M5 12.5l4.2 4.2L19 7"/>',
  copy:     '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/>',
};

/* ================= Plantillas ================= */
const TPL = {
  blanco:     { n:'En blanco', d:'Una hoja libre para empezar a escribir.', ico:'', tipo:'Reel', esc:[''] },
  spot:       { n:'Publicidad', d:'Gancho, desarrollo y cierre con la marca.', ico:'det', tipo:'Publicidad', esc:['El gancho', 'Desarrollo', 'Cierre con la marca'], dur:'30' },
  sketch:     { n:'Sketch con diálogos', d:'Una conversación grabada en amplio y en cerrado.', ico:'sh', tipo:'Sketch', esc:['La conversación'] },
  entrevista: { n:'Entrevista', d:'Las preguntas y lo que esperás que respondan.', ico:'pm', tipo:'Entrevista', esc:['Pregunta 1', 'Pregunta 2', 'Pregunta 3'] },
  bts:        { n:'Detrás de escena', d:'El problema, el proceso y el resultado.', ico:'pg', tipo:'Detrás de escena', esc:['El problema', 'El proceso', 'El resultado'] },
  vo:         { n:'Voz en off', d:'Un texto narrado con imágenes que lo acompañan.', ico:'arch', tipo:'Reel', esc:[''] },
};
function mkToma(plano = null, video = '', audio = ''){ return {id: uid(), plano, video, audio, dur:'', trans:'corte'}; }
function mkEscena(titulo = ''){ return {id: uid(), titulo, lugar:'', ie:'', dn:'', borrador:'', org:'', imagen:'', tomas: []}; }
function mkPlano(enc = '', o = {}){ return Object.assign({id: uid(), color: '', enc, sop:'', mov:'', ang:'normal', det:'', lugar:''}, o); }
function fromTemplate(k){
  const t = TPL[k] || TPL.blanco;
  return normalize({id: uid(), creado: Date.now(), editado: Date.now(), tipo: t.tipo, duracion: t.dur || '', escenas: t.esc.map(mkEscena)});
}

/* ================= Organizar ================= */
/* Modo simple: reglas sobre lo que escribiste */
const KW = {
  enc: [[/primer[ií]simo|muy cerrado|extreme close/i,'ppp'],[/detalle|inserto|\binsert\b|macro/i,'det'],[/sobre (el )?hombro|contraplano|over ?shoulder/i,'sh'],[/subjetiva|\bpov\b/i,'pov'],[/material de archivo|\barchivo\b|videos? viejos?/i,'arch'],[/gr[aá]fica|\blogo\b|placa|animaci[oó]n|texto en pantalla/i,'graf'],[/gran plano general|plano general|muy abierto|muy amplio/i,'gpg'],[/plano amplio|plano abierto|\bamplio\b|plano entero|cuerpo entero/i,'pg'],[/primer plano|close ?up|\bcerrado\b/i,'pp'],[/plano medio|\bmedio\b/i,'pm']],
  sop: [[/tr[ií]pode/i,'tripode'],[/en mano|c[aá]mara en mano|handheld|al hombro/i,'mano'],[/gimbal|estabilizador|ronin/i,'gimbal'],[/slider/i,'slider'],[/\bdron|drone|a[eé]rea/i,'dron']],
  mov: [[/paneo|panea/i,'paneo'],[/\btilt/i,'tilt'],[/travell?ing|desplaza/i,'trav'],[/seguimiento|lo seguimos|la seguimos|seguimos a|sigue a/i,'seg'],[/zoom|se acerca|acercamiento/i,'zoom'],[/orbital|gira alrededor/i,'orbital'],[/cambio de foco|rack ?focus/i,'foco'],[/\bfij[oa]\b|est[aá]tic/i,'fija']],
  ang: [[/contrapicado|desde abajo/i,'contra'],[/\bpicado/i,'picado'],[/cenital|desde arriba|vista de arriba/i,'cenital'],[/holand[eé]s/i,'holandes'],[/al ras|desde el piso/i,'ras']],
  trans: [[/fundido a negro|funde a negro|\ba negro\b/i,'negro'],[/encadenad|se funde/i,'encadenado'],[/barrido/i,'barrido'],[/match ?cut/i,'match'],[/\bloop\b/i,'loop'],[/sin corte|de corrido|plano secuencia/i,'continua']],
};
const pick = (list, s) => { for (const [re, v] of list) if (re.test(s)) return v; return ''; };
function organizeLocal(g, list){
  const byLetter = new Map([...letters(g)].map(([id, l]) => [l, id])), NP = nombresPlanos(g);
  const res = {escenas: [], planos: [], necesitamos: {personas: [], lugares: [], objetos: [], vestuario: []}};
  const keyId = new Map(); let n = 0;
  for (const e of list) {
    const tomas = [];
    let c = null;
    const close = () => { if (c && (c.video.length || c.audio.length)) tomas.push(c); c = null; };
    const open = () => { if (!c) c = {plano: null, video: [], audio: [], trans: 'corte'}; };
    for (const raw of String(e.borrador).split('\n')) {
      let line = raw.trim();
      if (!line) { close(); continue; }
      let m = line.match(/^transici[oó]n\s*:\s*(.+)$/i);
      if (m) { open(); c.trans = pick(KW.trans, m[1]) || 'corte'; continue; }
      const pl = planoDeLinea(line, NP, byLetter);
      if (pl) { close(); open(); c.plano = pl.id; if (pl.rest) c.video.push(pl.rest); continue; }
      const k = parseLine(line).k;
      if (k === 'dlg' || k === 'vo' || k === 'q' || k === 'tag') { open(); c.audio.push(line); continue; }
      const tr = pick(KW.trans, line);
      if (tr && c && line.length < 40) { c.trans = tr; continue; }
      if (c && c.audio.length) close();
      open(); c.video.push(line);
      if (tr) c.trans = tr;
    }
    close();
    tomas.forEach(t => {
      const v = t.video.join('\n');
      if (!t.plano) {
        const src = camara(v) ? v : camEscena(e);   // a veces la cámara de toda la escena está en su nombre o al principio
        const sop = pick(KW.sop, src), mov = pick(KW.mov, src), ang = pick(KW.ang, src);
        let enc = pick(KW.enc, src);
        if (enc || sop || mov || ang) {
          if (!enc) enc = 'pm';   // dice cómo va la cámara pero no el encuadre: plano medio, se cambia con un toque
          const key = [enc, sop, mov, ang].join('|');
          if (!keyId.has(key)) {
            const id = 'n' + (++n), graba = !NO_SE_GRABA.includes(enc);
            keyId.set(key, id);
            res.planos.push({id, enc, sop: graba ? (sop || 'tripode') : '', mov: graba ? (mov || 'fija') : '', ang: ang || 'normal', det: cap((v || src).split(/[.\n]/)[0].trim()).slice(0, 70)});
          }
          t.plano = keyId.get(key);
        }
      }
      t.video = v; t.audio = t.audio.join('\n');
    });
    res.escenas.push({clave: e.id, tomas});
  }
  return res;
}

/* Organizar completo: Gemini (Firebase AI Logic) ordena la hoja libre en tomas y planos.
   Si no responde, se usa el modo simple de arriba. */
let MODEL_P = null;
function getModels(){
  if (!MODEL_P) MODEL_P = (async () => {
    try {
      if (!FB.app) {   // modo de prueba: Firebase solo para el organizador
        if (!DEMO) return null;
        FB.app = (await fbMod('app')).initializeApp(FB_CFG);
      }
      await startAppCheck();
      const m = await fbMod('ai');
      const ai = m.getAI(FB.app, {backend: new m.GoogleAIBackend()});
      return MODELOS.map(model => m.getGenerativeModel(ai, {model, generationConfig: {responseMimeType: 'application/json', temperature: 0.3}}));
    } catch (e) { MODEL_P = null; return null; }
  })();
  return MODEL_P;
}
function promptFor(g, list){
  const L = letters(g);
  const NP = nombresPlanos(g);
  const planos = g.planos.map(p => ({id: p.id, nombre: planoLinea(NP.get(p.id)), letra: L.get(p.id), enc: p.enc, sop: p.sop, mov: p.mov, ang: p.ang, det: p.det, lugar: p.lugar}));
  const nec = NEC.map(n => `${n.n}: ${g.necesitamos[n.id].map(it => it.t).filter(Boolean).join('; ') || '—'}`).join('\n');
  const escenas = list.map(e => `### Escena ${g.escenas.indexOf(e) + 1}, clave "${e.id}"${e.titulo ? ` — título que le puso el autor: ${e.titulo}` : ' — sin título'}${e.lugar ? ` — lugar: ${e.lugar}` : ''}`
    + `${String(e.imagen || '').trim() ? `\nImagen (cómo quiere el autor el dibujo de esta escena; manda sobre todo lo demás): ${e.imagen.trim()}` : ''}\n${e.borrador.trim()}`).join('\n\n');
  return `Sos asistente de ${NOMBRE}, director y editor audiovisual. Él escribe sus guiones a mano alzada, rápido y sin formato. Tu trabajo: entender la historia y ordenar ese borrador en un guion técnico de tomas, listo para grabar, sin cambiar sus ideas.

Devolvé SOLO un objeto JSON válido, sin texto antes ni después, con esta forma:
{"escenas":[{"clave":"…","titulo":"","lugar":"","ie":"","dn":"","tomas":[{"plano":"","video":"","audio":"","seg":0,"trans":"corte"}],"boceto":{"nada":false,"fondo":"","cosas":[],"sin":[],"gente":[{"nombre":"","pose":"","edad":"","tiene":""}],"extras":0,"plano":"","desde":"","adelante":"","foco":"","detalle":"","mueve":"","lente":"","igual":0}}],
 "planos":[{"id":"","enc":"","sop":"","mov":"","ang":"","det":"","lugar":""}],
 "necesitamos":{"personas":[],"lugares":[],"objetos":[],"vestuario":[]}}

Reglas:
1. Primero leé todo: la idea, los títulos y los borradores. Entendé qué pasa, dónde pasa y quién habla. Recién después armá las tomas.
2. Una toma es un plano de cámara continuo. Si cambia el encuadre, la posición de la cámara o el lugar, es otra toma. Respetá el orden del borrador.
3. "video": qué se ve (acciones, gente, objetos, lugar), con las palabras del autor. No resumas ni saltees nada: cada frase del borrador tiene que quedar en alguna toma, también las que hablan de la cámara, del ritmo o de todo el video (ej.: "La cámara no se mueve nunca") y las resaltadas entre *asteriscos*. Podés pasar a "video" lo que dicen las acotaciones (ej.: "(se miran)" → "Se miran."), pero no inventes acciones nuevas. Los diálogos NUNCA van en "video".
4. "audio": qué se escucha, una cosa por línea (separadas con \\n):
   - Diálogo: "Nombre: lo que dice", sin comillas. El autor escribe los diálogos de muchas formas y todas son diálogo: "Juan: Hola", "Juan- Hola", "Juan - “Hola”", "Juan — Hola", "Juan dice: hola", o la frase entre comillas después del nombre.
   - Cómo lo dice o qué hace mientras habla, entre paréntesis: "Juan: (mirando al frente) Hola".
   - Voz en off: "VO Nombre: texto". Música, sonido o texto en pantalla: "Música: …", "SFX: …", "Texto: …". Entrevistas: "Pregunta: …" y "Nombre: respuesta".
   - Cada línea de "audio" empieza con quién habla o con su etiqueta (Música:, SFX:, Texto:…). Una acción suelta (ej.: "Se miran.") nunca va en "audio": va en "video".
   - Poné solo lo que el autor escribió que se escucha: no agregues música, sonidos ni efectos que no estén en el borrador. Si en una toma no se escucha nada escrito, "audio" va vacío.
5. Ortografía: corregí SIEMPRE la ortografía, las tildes (qué, cómo, cuándo, dónde, está, más, también, sí, tú/vos…), los signos de apertura ¿ y ¡, la puntuación y las mayúsculas, en todo lo que devuelvas: títulos, lo que se ve, diálogos, planos y lugares. Cada texto empieza con mayúscula. Mantené sus palabras, su forma de hablar y sus modismos o groserías (che, boludo, carajo…): no los cambies ni los suavices.
6. No inventes diálogos, acciones, personajes ni datos que no estén. Lo que esté entre [corchetes] son notas internas: copialas tal cual, con sus corchetes, en "video" o "audio" según de qué hablen. Lo que esté entre *asteriscos* es un resaltado: mantenelo.
7. Planos. Un plano es una posición de cámara. TODA toma lleva plano: nunca dejes "plano" vacío.
   - Si el borrador o el TÍTULO de la escena dicen cómo va la cámara (ej.: "cámara fija, plano amplio del banco"), ese es el plano de esas tomas.
   - Si no lo dicen, elegí lo que haría un director para contar esa toma: una charla entre varios, un plano que los muestre a todos; una reacción o un momento fuerte, uno más cerrado; un objeto que importa, un detalle; un lugar o mucha gente, un plano general.
   - Si varias tomas se graban desde la misma posición (por ejemplo, toda la charla en amplio), usan el MISMO plano. No crees planos de más.
   - Si una línea empieza con el nombre de un plano existente (su "nombre", ej.: "Plano amplio 2 · …:") o dice "Plano A" (su "letra"), usá ese plano existente. Reusá los planos que ya existen cuando corresponda (con su "id"). Para planos nuevos, usá ids "n1", "n2", etc., y listalos en "planos".
8. Valores permitidos:
   - enc (encuadre): gpg (gran plano general), pg (plano amplio), pm (plano medio), pp (primer plano), ppp (muy cerrado), det (detalle), sh (sobre hombro), pov (subjetiva), arch (material de archivo ya grabado), graf (gráfica, logo o texto armado en edición).
   - sop (cámara): tripode, mano, gimbal, slider, dron. Vacío si enc es arch o graf.
   - mov: fija, paneo, tilt, trav (travelling), seg (seguimiento), zoom, orbital, foco (cambio de foco). Vacío si enc es arch o graf.
   - ang: normal, picado, contra (contrapicado), cenital, holandes, ras.
   - trans (cómo pasa a la toma siguiente): corte, continua, match, negro (fundido a negro), encadenado, barrido, loop. Por defecto "corte". Una línea "Transición: …" del borrador va acá.
   - ie: "INT", "EXT" o "". dn: "DÍA", "NOCHE" o "".
   Si el autor no dice con qué se graba, elegí lo más lógico para ese tipo de video (en general tripode, fija, normal; en mano si hay movimiento o mucha gente).
9. "det" del plano: qué encuadra, corto y claro (ej.: "Los dos sentados en el banco"). "lugar" del plano: solo si se graba en un lugar distinto al de su escena (ej.: una fiesta, si la escena pasa en la plaza).
10. "seg": cuántos segundos dura la toma ya editada. Calculá el habla a unas 2,5 palabras por segundo y sumá las pausas: medio segundo entre una línea y otra, y más si hay un silencio, una mirada o una reacción. Sin diálogo, calculá la acción: levantarse o sacar algo, 2 a 3 s; un detalle, 2 s; varias imágenes de un lugar o de gente, 4 a 6 s. Número con hasta un decimal.
11. Escena: devolvé la misma "clave".
   - "titulo": si la escena ya tiene un título, devolvelo igual, solo con la ortografía corregida. Si no tiene, o si el título en realidad describe la cámara (ej.: "Cámara fija, plano amplio del banco"), devolvé un nombre corto de 2 a 5 palabras que diga qué pasa o dónde (ej.: "El banco de la plaza").
   - "lugar": dónde se graba, deducido de lo que cuenta el guion (ej.: si charlan sentados en un banco de plaza, "Plaza, banco"). Nunca pongas solo "Interior" o "Exterior": eso va en "ie". Si la escena sigue a la anterior o no dice dónde pasa, es el mismo lugar que la escena anterior. Dejalo vacío solo si no hay ninguna pista.
   - "ie" y "dn": deducilos si hay pistas (una plaza es EXT; una fiesta a la noche es NOCHE). Si no, "".
   - Nunca copies nombres ni lugares de los ejemplos de estas reglas.
12. "necesitamos": solo lo NUEVO que hace falta para grabar y no está en la lista actual: personas (actores o roles, con su nombre si lo tiene), lugares, objetos y vestuario. Revisá escena por escena: cada lugar distinto donde se graba (una plaza, una casa, un local, una fiesta, la marca del cliente…) va en "lugares", uno por lugar, salvo que ya esté en la lista actual; no te saltees ninguno. Solo lo que el guion nombra o hace falta sí o sí (un objeto que aparece, el lugar donde pasa); si el guion no dice nada de ropa, "vestuario" va vacío. Frases cortas con mayúscula. En "personas" no repitas a nadie con otro nombre: si la lista dice "Hijo y madre", no agregues "Mamá"; si dice "2 amigas" y en los diálogos figuran como "Actriz 1" y "Actriz 2", ya están.
13. "boceto": un dibujo simple de lo que ve la cámara en el plano principal de la escena (el primero, o el que mejor la cuenta), para que el cliente la entienda de un vistazo. Analizá la escena ANTES de armarlo: ¿dónde están? ¿quiénes se ven y qué hacen? ¿dónde está la cámara? ¿qué tan cerca? ¿es una cámara normal o un ojo de pez (como una cámara de timbre o una mirilla)? ¿quién está en foco y quién queda adelante, desenfocado? Respetá SIEMPRE lo que dicen el plano, el título de la escena y la "Imagen" que escribió el autor: si hay una Imagen, manda (ej.: "dos chicos sentados en un banco de plaza"). Leé la Imagen palabra por palabra: cuántas personas hay, si son nenes o grandes, cómo están (paradas, sentadas en una silla o en el piso), qué tienen en la mano, y todo lo que pide que NO esté ("sin sillas", "sin edificios" → van en "sin" y no los pongas en "cosas"). Si la escena es una pantalla en negro, un texto o un logo armado en edición, o la Imagen dice "sin imagen", no lleva dibujo: "nada": true. "igual" es solo para cuando el autor escribió que el dibujo es el mismo que el de otra escena (ej.: "igual a la escena 1"): ahí va ese número. En todos los demás casos, "igual": 0 y el boceto completo de esa escena. Que dos escenas tengan la misma cámara, el mismo plano o el mismo lugar NO las hace iguales: si cambian las personas o lo que hacen, cambia el dibujo. Valores:
${BK_VALORES}
14. Antes de responder, revisá: ¿está cada frase y cada diálogo del borrador, sin que falte ninguno? ¿toda toma tiene plano? ¿quedó algún diálogo en "video"? ¿corregiste las tildes y los signos ¿ ¡? ¿toda toma tiene "seg"? ¿cada "boceto" muestra a las personas de SU escena, tiene sentido con ella y coincide con su plano: desde dónde está la cámara, qué tan cerca y quién está en foco?

Datos del guion:
Tipo de video: ${g.tipo}. Formato: ${g.formato} (${FMT_WORD[g.formato]}). Cliente: ${g.cliente || '—'}. Título: ${g.titulo || '—'}.
La idea: ${g.idea || '—'}
Planos que ya existen: ${JSON.stringify(planos)}
Lo que ya está en "necesitamos":
${nec}

Escenas para ordenar:
${escenas}`;
}
const BK_VALORES = `   - "nada": true si la escena no lleva dibujo (pantalla en negro, un texto, un logo o una gráfica armada en edición, o la Imagen dice "sin imagen"); si no, false.
   - "fondo" (dónde pasa): plaza, calle (o vereda), playa, campo, casa, oficina, cocina, bar, fiesta, local, auto (adentro de un auto), estudio (fondo liso), escenario. "" si no se sabe.
   - "cosas": hasta 4, las que más importan para entender lo que se ve: banco, mesa, silla, sillon, cama, escritorio, barra, mostrador, puerta, ventana, auto, bici, arbol, farol, planta, tele, cuadro, lampara, heladera, estante, notebook, celular, copa, taza (o mate), botella, lata (de gaseosa o cerveza), plato (comida), papel, regalo, caja (un producto o un envío), bolsa, microfono, pelota, perro.
   - "sin": lo que el autor pidió que NO esté en el dibujo (ej.: "sin sillas y sin edificios" → ["silla", "edificio"]): cualquiera de "cosas", o edificio, arbol, fondo (fondo vacío), gente (nadie de fondo), sol, luna, luces. [] si no pidió nada.
   - "gente": las personas que se ven, hasta 5, con el MISMO nombre que usa el guion ("" si no tienen nombre; nunca las voces en off ni quien pregunta). Si la Imagen dice cuántas son ("dos nenes"), van esas. Cada una con:
     · "pose": parado, sentado (en una silla, un banco o un sillón), piso (sentado en el piso, en el cordón de la vereda, en una escalera, en el pasto o en la arena), caminando, saludando, bailando o celular (mirando el celular).
     · "edad": "nene" si es un nene o una nena (un chico chiquito, un hijo o un nieto chico); "" si es grande.
     · "tiene": lo que tiene en la mano (celular, copa, taza, botella, lata, papel, regalo, caja, bolsa, microfono o pelota); "" si nada. Si la Imagen dice "dos nenes con una lata en la mano", cada uno tiene una.
   - "extras": cuánta gente más se ve de fondo, sin nombre (0 a 6).
   - "plano" (qué tan cerca está la cámara): amplio, medio, primer (primer plano) o detalle.
   - "desde" (dónde está la cámara): frente, perfil, hombro (sobre el hombro de alguien), atras (desde atrás) o arriba (cenital, mirando para abajo).
   - "adelante": el nombre de quien queda cerca de la cámara, de perfil o de espaldas y desenfocado (ej.: "desde el perfil de Ana" → "Ana"). "" si no hay nadie así.
   - "foco": el nombre de quien está en foco, si el guion lo dice o se entiende. "" si no.
   - "detalle": si "plano" es detalle, qué cosa se ve de cerca (una de "cosas"; "puerta" es el timbre).
   - "mueve": "" si la cámara está quieta; der o izq si se mueve de costado o acompaña a alguien; acerca o aleja si se acerca o se aleja.
   - "lente": "ojo" si la cámara es un ojo de pez (una cámara de timbre o de portero, una mirilla, una cámara de seguridad: la imagen redonda y curvada, con la persona muy cerca); "" si es una cámara normal.`;
/* Segunda vuelta: el organizador mira cada dibujo que hizo (como imagen) y corrige el que no tiene sentido */
function promptRevision(g, items){
  const NP = nombresPlanos(g);
  const lista = items.map(({e}, i) => {
    const tk = e.tomas.find(t => seGraba(byId(g.planos, t.plano))), p = tk && byId(g.planos, tk.plano);
    const pasa = e.tomas.map(t => vaDe(t).video).filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 700);
    return `### Dibujo ${i + 1} — escena ${g.escenas.indexOf(e) + 1}, clave "${e.id}"${e.titulo ? ` — ${e.titulo}` : ''}${e.lugar ? ` — lugar: ${e.lugar}` : ''}\n`
      + (String(e.imagen || '').trim() ? `Imagen que pidió el autor: ${e.imagen.trim()}\n` : '')
      + (camEscena(e) ? `Cámara que escribió el autor: ${camEscena(e)}\n` : '')
      + (p ? `Plano principal: ${planoLinea(NP.get(p.id) || '')}${p.det ? ` — ${p.det}` : ''}${planoTxt(p).ang ? ` — ${planoTxt(p).ang}` : ''}\n` : '')
      + `Lo que pasa: ${pasa || '—'}\nBoceto actual: ${JSON.stringify(e.boceto)}`;
  }).join('\n\n');
  return `Sos asistente de ${NOMBRE}, director audiovisual. Ya ordenaste su guion y armaste un boceto por escena: un dibujo simple de lo que ve la cámara, para que el cliente entienda la escena. Ahora revisalos. Abajo van los dibujos, en el mismo orden que esta lista. En cada dibujo, el nombre de cada persona está escrito en rojo arriba de su cabeza; la que se ve con trazo grueso y borroso está adelante, cerca de la cámara, desenfocada. Las flechas amarillas indican que la cámara se mueve. Si el dibujo es redondo, con las esquinas rayadas y las líneas curvadas, es un lente ojo de pez (como una cámara de timbre). Los nenes se dibujan más bajos que los grandes, con la cabeza más grande.

Mirá cada dibujo y comparalo con su escena: ¿el lugar es el correcto? ¿están las personas que tienen que estar (cuántas, nenes o grandes), haciendo lo que hacen (paradas, sentadas en una silla o en el piso), con lo que tienen en la mano? ¿hay algo que el autor pidió que NO esté (sillas, edificios…)? ¿la cámara está donde dice el plano (de frente, de perfil, sobre el hombro de alguien, desde atrás, desde arriba)? ¿qué tan cerca (amplio, medio, primer plano, detalle)? ¿es un ojo de pez (cámara de timbre, mirilla) o una cámara normal? ¿quién está en foco? ¿tiene sentido con la historia? Si el autor escribió una "Imagen", el dibujo tiene que coincidir con eso.

Si un dibujo está bien, devolvé "ok": true. Si algo no coincide, devolvé "ok": false, el "motivo" en pocas palabras y el "boceto" corregido entero, con los mismos campos y solo estos valores (si la escena no tenía que llevar dibujo, el boceto es {"nada": true}):
${BK_VALORES}

Devolvé SOLO un objeto JSON válido: {"escenas":[{"clave":"…","ok":true},{"clave":"…","ok":false,"motivo":"…","boceto":{}}]}

${lista}`;
}
async function revisarBocetos(g, list, models, sig){
  const items = [];
  for (const e of list) {
    if (!e.boceto || e.bkIgual) continue;
    const png = await bkPNG(g, e); if (png) items.push({e, png});
  }
  const out = new Map();
  if (!items.length) return out;
  const parts = [{text: promptRevision(g, items)}];
  items.forEach(({e, png}, i) => { parts.push({text: `Dibujo ${i + 1} (clave "${e.id}"):`}); parts.push({inlineData: {mimeType: 'image/png', data: png}}); });
  const espera = Math.min(90, 30 + 8 * items.length) * 1000;
  for (const m of models) {
    if (sig.aborted) break;
    const corte = new AbortController(), tm = setTimeout(() => corte.abort(), espera);
    try {
      const r = await m.generateContent(parts, {signal: AbortSignal.any([sig, corte.signal]), timeout: espera});
      clearTimeout(tm);
      const res = parseJSON(r.response.text());
      (Array.isArray(res.escenas) ? res.escenas : []).forEach(x => { if (x && x.ok === false && x.boceto && (x.boceto.nada === true || limpiaBoceto(x.boceto))) out.set(String(x.clave), x.boceto); });
      return out;
    } catch (err) { clearTimeout(tm); if (sig.aborted) break; }
  }
  return out;
}
function parseJSON(txt){
  const s = String(txt || ''); const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('sin JSON');
  return JSON.parse(s.slice(a, b + 1));
}
/* Texto sin tildes ni signos, para comparar dos versiones de lo mismo */
const normTxt = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\[[^\]]*\]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const camara = s => pick(KW.enc, s) || pick(KW.sop, s) || pick(KW.mov, s) || pick(KW.ang, s);
/* La cámara de toda la escena: escrita en su nombre o en una línea al principio, antes del primer diálogo */
function camEscena(e){
  if (camara(e.titulo)) return e.titulo;
  for (const l of String(e.borrador || '').split('\n')) {
    const k = parseLine(l).k;
    if (k === 'dlg' || k === 'vo' || k === 'q') break;
    if (camara(l) && !/^plano\s+[A-Z]{1,2}\b/.test(l.trim()) && !/^(plano|primer plano)\b[^:\n]*·[^:\n]*:/i.test(l.trim())) return l;
  }
  return '';
}
/* Un diálogo que quedó en "lo que se ve" pasa a "lo que se escucha" */
// Acción suelta que quedó en "audio" ("Se miran.", "Lo mira a Delfi."): va a "video"
const ACCION = /^(Se|Lo|La|Los|Las|Le|Les)\s+[a-záéíóúñ]+/;
function fixVA(video, audio){
  const v = [], a = [], au = [];
  String(video || '').split('\n').forEach(l => {
    const d = dashLine(l), p = parseLine(d);
    const habla = (p.k === 'dlg' || p.k === 'vo' || p.k === 'q') && (d !== l.trim() || /^["“«]/.test(String(p.body).trim()));
    if (habla) a.push(d); else v.push(l);
  });
  String(audio || '').split('\n').forEach(l => {
    const t = l.trim();
    if (t && parseLine(t).k === 'txt' && ACCION.test(t) && t.split(/\s+/).length <= 6 && !/["“”«»:]/.test(t)) v.push(t); else au.push(l);
  });
  return {video: v.join('\n').trim(), audio: [au.join('\n').trim(), ...a].filter(Boolean).join('\n')};
}
// *Resaltado* que escribió el autor y el organizador perdió: se vuelve a marcar
function marcas(e){
  const segs = [...String(e.borrador || '').matchAll(/\*([^*\n]{3,})\*/g)].map(m => m[1].trim());
  if (!segs.length) return;
  e.tomas.forEach(t => ['video', 'audio'].forEach(f => {
    let s = t[f] || '';
    segs.forEach(x => {
      if (s.includes(`*${x}*`)) return;
      for (const y of [x, x.replace(/[.\s]+$/, '')]) {
        const i = y.length > 2 ? s.indexOf(y) : -1;
        if (i >= 0 && s[i - 1] !== '*') { s = s.slice(0, i) + `*${y}*` + s.slice(i + y.length); break; }
      }
    });
    t[f] = s;
  }));
}
/* Nada de lo que escribiste se pierde: cada frase y cada diálogo del borrador tiene que estar en las tomas.
   Lo que el organizador se salteó vuelve a su lugar, con tus palabras. */
const svN = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const SV_NO = new Set('para como esta este esto estos estas esos esas desde hasta pero entre cuando donde sobre mientras hacia unos unas ellos ellas luego despues entonces tambien porque que con los las del una por sus'.split(' '));
const SV_CAM = /^(camara|plano|planos|toma|primer|primerisimo|medio|amplio|general|entero|abierto|cerrado|detalle|tripode|gimbal|slider|dron|drone|fija|fijo|paneo|tilt|travelling|traveling|seguimiento|zoom|orbital|foco|normal|picado|contrapicado|cenital|subjetiva|hombro|frente|perfil|grafica|logo|mism[oa]s?|escena)$/;
const svW = s => svN(s).split(' ').filter(w => w.length > 2 && !SV_NO.has(w));
// La misma palabra aunque cambie el final: "camina" y "caminando"
function svIgual(a, b){
  if (a === b) return true;
  const m = Math.min(a.length, b.length); if (m < 4) return false;
  let i = 0; while (i < m && a[i] === b[i]) i++;
  return i >= Math.max(4, m - 2);
}
const svCubre = (W, H) => W.length ? W.filter(w => H.some(h => svIgual(w, h))).length / W.length : 1;
// Un renglón en oraciones, sin cortar adentro de (…), […] ni *…*
function svFrases(l){
  const out = []; let b = '', d = 0, as = false;
  for (let i = 0; i < l.length; i++) {
    const c = l[i]; b += c;
    if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d = Math.max(0, d - 1); else if (c === '*') as = !as;
    if (!d && !as && /[.!?…*\])]/.test(c) && /[.!?…]["”*\])]*$/.test(b) && /^\s+\S/.test(l.slice(i + 1))) { out.push(b.trim()); b = ''; }
  }
  if (b.trim()) out.push(b.trim());
  return out;
}
function salvarFrases(g, e, tomas, x){
  if (!tomas.length) return tomas;
  const limpio = s => s.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
  const T = tomas.map(t => ({t, V: String(t.video || '').split('\n').filter(l => l.trim()).map(l => ({f: svFrases(l)})), A: String(t.audio || '').split('\n').filter(l => l.trim()).map(l => {
    const p = parseLine(l); return {l, who: svN(p.who), b: svN(limpio(p.body || l))};
  })}));
  const extra = svW([x && x.titulo, x && x.lugar, e.titulo, e.lugar].filter(Boolean).join(' '));
  // Lo que se ve (y lo que quedó entre paréntesis o en pantalla). Lo que alguien dice no cuenta: puede nombrar lo mismo
  const P = T.map(o => svW([...o.V.flatMap(v => v.f), ...o.A.flatMap(a => /^(texto|placa|cartel|nota)/i.test(a.l) ? [a.l] : a.l.match(/\([^)]*\)|\[[^\]]*\]/g) || [])].join(' ')));
  // Lo que dicen el plano y el lugar solo cuenta para las frases cortas o de cámara ("Plano amplio del banco")
  const Q = T.map((o, i) => { const p = byId(g.planos, o.t.plano); return P[i].concat(extra, p ? svW([p.det, p.lugar, ...Object.values(planoTxt(p))].join(' ')) : []); });
  const PA = T.map(o => svW(o.A.map(a => a.l).join(' '))), PV = T.map(o => svW(o.V.flatMap(v => v.f).join(' ')));
  // Dónde quedó una frase: en una toma, o partida entre dos seguidas
  const donde = (W, min, H = W.length <= 2 ? Q : P) => {
    let best = -1, v = 0;
    H.forEach((h, i) => { const c = svCubre(W, h); if (c > v) { v = c; best = i; } });
    if (v >= min) return best;
    for (let i = 0; i + 1 < H.length; i++) if (svCubre(W, H[i].concat(H[i + 1])) >= min) return i + 1;
    return -1;
  };
  // Lo que escribiste, en orden
  const U = [], usada = new Set();
  const accion = (f, pegada, sigue) => {
    const W = svW(f), fuerte = f.includes('*');
    if (!W.length) return;
    const cam = !fuerte && !/^\[/.test(f) && (!!camara(f) || /\bmism[oa]s? (camara|plano|encuadre|toma|posicion)\b/.test(svN(f)));
    const W2 = cam ? W.filter(w => !SV_CAM.test(w)) : W;
    if (!W2.length) return;   // solo dice cómo va la cámara: eso ya está en el plano
    U.push({k: 'v', f, W: W2, i: donde(W2, fuerte ? .75 : W2.length > 3 ? .6 : cam ? .5 : 1), pegada, sigue, c: cam ? 1 : Math.max(...P.map((h, i) => svCubre(W2, h.concat(P[i + 1] || []))))});
  };
  String(e.borrador || '').split('\n').forEach(raw => {
    const l = raw.trim().replace(/^(plano|primer(?:[ií]simo)? plano)\b[^:\n]*:\s*/i, '');
    if (!l || /^transici[oó]n\s*:/i.test(l)) return;
    const p = parseLine(l);
    if (!['dlg', 'vo', 'q', 'tag'].includes(p.k)) {
      if (pick(KW.trans, l) && l.length < 40) return;   // "Corte a negro": va en la transición o en la gráfica
      svFrases(l).forEach((f, n, all) => accion(f, n > 0, n < all.length - 1)); return;
    }
    const b = svN(limpio(p.body)), who = svN(p.who);
    if (!b) { if (svN(p.body)) accion(p.body, false); return; }
    let hit = null, hi = -1, v = 0;
    T.forEach((o, i) => o.A.forEach(a => {
      if (usada.has(a)) return;
      const c = 1 - ortoLev(b, a.b) / Math.max(b.length, a.b.length, 1);
      if (c > v + .001) { v = c; hit = a; hi = i; }
    }));
    if (v >= .7) {
      usada.add(hit);
      // Cómo lo dice, si se perdió: "Juan: (mirando al frente) Hola"
      const ac = p.k !== 'tag' && (p.body.match(/\([^)]*\)/) || [])[0];
      if (ac && svW(ac).length && !/\(/.test(hit.l) && donde(svW(ac), .5) < 0) hit.l = hit.l.replace(/^([^:]{1,34}:\s*)/, `$1${ac} `);
      U.push({k: 'a', a: hit, i: hi});
    } else {
      // Unida con otra línea de la misma persona, o partida en varias
      let i = T.findIndex(o => o.A.some(a => (!who || a.who === who) && ` ${a.b} `.includes(` ${b} `))), W = svW(b);
      if (i < 0 && W.length >= 3) { i = donde(W, .8, PA); if (i >= 0 && svCubre(svW(who), PA[i].concat(PA[i - 1] || [])) < 1) i = -1; }
      // "Desde arriba: en la mesa, el mate…" parece un diálogo pero es lo que se ve
      const D = svW(who);
      if (i < 0 && D.length && W.length >= 2) { const h = donde(D.concat(W), .8, PV); if (h >= 0 && svCubre(D, PV[h].concat(PV[h - 1] || [])) === 1) { U.push({k: 'v', f: l, W: D.concat(W), i: h}); return; } }
      U.push({k: 'a', l: dashLine(l), i});
    }
  });
  // Si quedó una versión recortada de la misma frase, se cambia por la tuya
  const recorte = (u, min) => {
    for (const [i, q] of T.entries()) for (const v of q.V) for (let m = 0; m < v.f.length; m++) {
      const R = svW(v.f[m]);
      if (R.length >= 2 && svCubre(R, u.W) >= min && !U.some(y => y !== u && y.k === 'v' && y.i === i && svCubre(R, y.W) >= .7)) { v.f[m] = u.f; u.i = i; u.v = v; return true; }
    }
    return false;
  };
  U.forEach((u, n) => {
    if (u.i >= 0) { if (u.k === 'v' && u.c < .9) recorte(u, 1); return; }
    const ant = U.slice(0, n).reverse().find(q => q.i >= 0), sig = U.slice(n + 1).find(q => q.i >= 0);
    const j = ant ? ant.i : sig ? sig.i : 0, o = T[j];
    if (u.k === 'a') {
      const p = parseLine(u.l), a = {l: u.l, who: svN(p.who), b: svN(p.body)};
      const at = ant && ant.a ? o.A.indexOf(ant.a) + 1 : ant && ant.k === 'v' ? 0 : sig && sig.a ? T[sig.i].A.indexOf(sig.a) : o.A.length;
      o.A.splice(at, 0, a); u.a = a; u.i = j;
      if (o.t.est) o.t.est = Math.round((o.t.est + localSecs({video: '', audio: u.l})) * 2) / 2;
      return;
    }
    if (recorte(u, .7)) return;
    if (ant && ant.k === 'v') {
      if (u.pegada && ant.v && T[j].V.includes(ant.v)) { const at = ant.v.f.indexOf(ant.f); ant.v.f.splice(at < 0 ? ant.v.f.length : at + 1, 0, u.f); u.v = ant.v; }
      else if (u.pegada && o.V.length) { u.v = o.V[o.V.length - 1]; u.v.f.push(u.f); }
      else o.V.push(u.v = {f: [u.f]});
      u.i = j;
    } else if (ant && sig && sig.i > j) { T[sig.i].V.unshift(u.v = {f: [u.f]}); u.i = sig.i; }
    else if (ant && !sig) {   // pasa después de lo último que se dice: una toma más, con la misma cámara
      const nt = {t: mkToma(o.t.plano, '', ''), V: [u.v = {f: [u.f]}], A: []};
      nt.t.trans = o.t.trans; o.t.trans = 'corte'; T.splice(j + 1, 0, nt); u.i = j + 1;
    } else if (ant) { o.V.push(u.v = {f: [u.f]}); u.i = j; }
    else {
      if (u.sigue && o.V.length) { u.v = o.V[0]; u.v.f.unshift(u.f); } else o.V.unshift(u.v = {f: [u.f]});
      u.i = j;
    }
  });
  return T.map(o => { o.t.video = o.V.map(v => v.f.join(' ')).join('\n'); o.t.audio = o.A.map(a => a.l).join('\n'); return o.t; });
}
/* Las personas que hacen falta, sin repetir: "Mamá" es la madre de "Hijo y madre", y "Actriz 1" y
   "Actriz 2" son las "2 amigas" que ya estaban anotadas. */
const PER_N = {un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6};
const PER_SIN = [['madre', /^(mama|mami|ma|madre|mamita)$/, 'f'], ['padre', /^(papa|papi|pa|padre)$/, 'm'], ['hijo', /^(hijo|nene|nino|hijito|nenito)$/, 'm'], ['hija', /^(hija|nena|nina|hijita)$/, 'f'],
  ['hombre', /^(hombre|senor|tipo)$/, 'm'], ['mujer', /^(mujer|senora)$/, 'f'], ['dueno', /^(dueno|propietario)$/, 'm'], ['duena', /^(duena|propietaria)$/, 'f'], ['actor', /^actor$/, 'm'], ['actriz', /^actri[zc]$/, 'f']];
const PER_ABIERTO = /^(actor|actriz|persona|extra|interprete)$/;   // un papel sin definir: puede ser cualquiera de los anotados
function perCabezas(txt){
  const out = [];
  String(txt || '').replace(/\[[^\]]*\]/g, ' ').split(/,|;|\/|\s+y\s+|\s+e\s+|\s+con\s+(?=su\b|sus\b|un\b|una\b)/i).forEach(par => {
    const tk = par.split(/[(:]|\s[-–—]\s/), aka = svN(tk.slice(1).join(' ')).split(' ').filter(w => w.length > 2);
    let w = svN(tk[0]).split(' ').filter(Boolean), n = 1, num1 = '';
    while (w.length > 1 && /^(\d+|un|una|uno|dos|tres|cuatro|cinco|seis|el|la|los|las|su|sus)$/.test(w[0])) { const c = w.shift(); if (PER_N[c] || +c) n = PER_N[c] || Math.min(12, +c); }
    if (w.length > 1 && /^\d+$/.test(w[w.length - 1])) num1 = w.pop();
    const corte = w.findIndex(q => /^(de|del|que|con|en|para)$/.test(q)); if (corte > 0) w = w.slice(0, corte);
    if (!w.length) return;
    let k = w[0];
    if (n > 1 || /(?:es|as|os)$/.test(k) && GENERICO.test(k)) k = /triz?ces$|trices$/.test(k) ? 'actriz' : /[lrd]es$/.test(k) && !/^(padre|madre|hombre)s$/.test(k) ? k.slice(0, -2) : k.replace(/s$/, '');
    const s = PER_SIN.find(([, re]) => re.test(k));
    const base = s ? s[0] : w.length > 1 ? [k, ...w.slice(1)].join(' ') : k;
    for (let i = 0; i < n; i++) out.push({k: base, num: num1, aka, g: s ? s[2] : /a$/.test(k) ? 'f' : /o$/.test(k) ? 'm' : '', de: null});
  });
  return out;
}
// De estas personas, cuáles todavía no están en la lista
function perNuevas(lista, cand){
  const H = lista.flatMap(perCabezas), vistas = new Map(), out = [];
  const C = cand.map(t => ({t, c: perCabezas(t)}));
  const id = c => c.k + '|' + c.num;
  const tomar = (c, ok) => { if (vistas.has(id(c))) return true; const h = H.find(q => !q.de && ok(q)); if (!h) return false; h.de = id(c); vistas.set(id(c), 1); return true; };
  // Primero las que coinciden por el nombre; después los papeles sin definir ocupan un lugar libre
  C.forEach(({c}) => c.forEach(q => { q.ok = tomar(q, h => (h.k === q.k || ` ${h.k} `.includes(` ${q.k} `) || ` ${q.k} `.includes(` ${h.k} `)) && (!h.num || !q.num || h.num === q.num) || h.aka.includes(q.k) || q.aka.includes(h.k)); }));
  C.forEach(({c}) => c.forEach(q => { if (!q.ok) q.ok = tomar(q, h => (PER_ABIERTO.test(q.k) || PER_ABIERTO.test(h.k)) && (!q.g || !h.g || q.g === h.g || h.k === 'persona' || q.k === 'persona' || h.k === 'actor' && !GENERICO.test(q.k))); }));
  C.forEach(({t, c}) => {
    if (!c.length || c.every(q => q.ok || vistas.has(id(q)))) return;
    c.forEach(q => vistas.set(id(q), 1)); out.push(t);
  });
  return out;
}
function applyOrg(g, list, res){
  const ok = (arr, v) => arr.some(x => x.id === v) ? v : '';
  const L = letters(g), byLetter = new Map([...L].map(([id, l]) => [l, id]));
  const idMap = new Map();
  // Colores libres: no se repiten con los planos que siguen en uso en otras escenas
  const otros = new Set();
  g.escenas.forEach(e => { if (!list.includes(e)) e.tomas.forEach(t => t.plano && otros.add(t.plano)); });
  const usedC = new Set(g.planos.filter(p => otros.has(p.id)).map(p => p.color));
  const nuevos = [];
  (Array.isArray(res.planos) ? res.planos : []).forEach(p => {
    if (!p || !p.id) return;
    const pid = String(p.id), have = byId(g.planos, pid) || byId(g.planos, byLetter.get(pid));
    if (have) { idMap.set(pid, have.id); usedC.add(have.color); } else nuevos.push([pid, p]);
  });
  nuevos.forEach(([pid, p]) => {
    const enc = ok(ENC, p.enc), graba = !NO_SE_GRABA.includes(enc);
    const color = PCOL.find(c => !usedC.has(c)) || PCOL[g.planos.length % PCOL.length]; usedC.add(color);
    const np = mkPlano(enc, {sop: graba ? ok(SOP, p.sop) || 'tripode' : '', mov: graba ? ok(MOV, p.mov) || 'fija' : '', ang: ok(ANG, p.ang) || 'normal',
      det: capText(str(p.det)).slice(0, 140), lugar: capText(str(p.lugar)).slice(0, 90), color});
    g.planos.push(np); idMap.set(pid, np.id);
  });
  const resolve = id => { id = String(id || ''); return idMap.get(id) || (byId(g.planos, id) ? id : byLetter.get(id)) || null; };
  // Si alguna toma quedó sin plano, lo saca de lo que dice la toma o el nombre de la escena
  const auto = new Map();
  const planoAuto = src => {
    src = String(src || ''); if (!camara(src)) return null;
    const enc = pick(KW.enc, src) || 'pm', sop = pick(KW.sop, src), mov = pick(KW.mov, src), ang = pick(KW.ang, src);
    const key = [enc, sop, mov, ang].join('|');
    if (!auto.has(key)) {
      const graba = !NO_SE_GRABA.includes(enc);
      const color = PCOL.find(c => !usedC.has(c)) || PCOL[g.planos.length % PCOL.length]; usedC.add(color);
      const np = mkPlano(enc, {sop: graba ? sop || 'tripode' : '', mov: graba ? mov || 'fija' : '', ang: ang || 'normal', det: cap(src.split(/[.\n]/)[0].trim()).slice(0, 70), color});
      g.planos.push(np); auto.set(key, np.id);
    }
    return auto.get(key);
  };
  const done = new Set();
  (Array.isArray(res.escenas) ? res.escenas : []).forEach(x => {
    const e = list.find(y => y.id === String(x && x.clave)); if (!e || done.has(e.id)) return;
    // Segundos que pusiste a mano: se mantienen en la toma que dice lo mismo
    const mano = new Map(e.tomas.filter(t => num(t.dur)).map(t => [normTxt(t.audio) || normTxt(t.video), t.dur]));
    const tomas = (Array.isArray(x.tomas) ? x.tomas : []).map(t => {
      const va = fixVA(str(t.video), str(t.audio));
      const nt = mkToma(resolve(t.plano), capText(va.video), va.audio.split('\n').map(capLine).filter(Boolean).join('\n'));
      nt.trans = ok(TRANS, t.trans) || 'corte';
      const sg = num(t.seg); if (sg) nt.est = Math.min(600, Math.max(.5, Math.round(sg * 2) / 2));
      const k = normTxt(nt.audio) || normTxt(nt.video); if (k && mano.has(k)) nt.dur = mano.get(k);
      return nt;
    }).filter(t => t.video || t.audio || t.plano);
    if (!tomas.length) return;
    tomas.forEach(t => { if (!t.plano) t.plano = planoAuto(t.video) || planoAuto(camEscena(e)); });
    e.tomas = salvarFrases(g, e, tomas, x); marcas(e);
    const nuevoT = cap(str(x.titulo)).slice(0, 80), viejo = e.titulo.trim();
    if (nuevoT && !viejo) e.titulo = nuevoT;
    else if (nuevoT && (normTxt(viejo) === normTxt(nuevoT) || ortoParecido(viejo, nuevoT))) e.titulo = nuevoT;   // el mismo nombre, con la ortografía corregida
    else if (nuevoT && camara(viejo) && !camara(nuevoT)) {
      // El nombre de la escena en realidad decía cómo va la cámara: pasa a ser la primera línea del texto
      e.borrador = `${capText(viejo)}\n${e.borrador.trim()}`; e.titulo = nuevoT;
    }
    if (!e.lugar.trim() && str(x.lugar)) e.lugar = cap(str(x.lugar)).slice(0, 90);
    if (!e.ie && ['INT', 'EXT'].includes(x.ie)) e.ie = x.ie;
    if (!e.dn && ['DÍA', 'NOCHE'].includes(x.dn)) e.dn = x.dn;
    // El mismo dibujo que otra escena, solo si lo escribiste vos: tener la misma cámara no alcanza
    const nImg = igualNum(e.imagen), nIA = Math.round(num(x.boceto && x.boceto.igual)), ref = g.escenas[(nImg || (nIA && igualEnTexto(e) === nIA ? nIA : 0)) - 1];
    delete e.bkNada;
    if (ref && ref !== e) { e.bkIgual = ref.id; if (nImg) e.bkIgualTxt = 1; else delete e.bkIgualTxt; delete e.boceto; }
    else {
      delete e.bkIgual; delete e.bkIgualTxt;
      // Pantalla en negro, un texto o un logo: la escena no lleva dibujo (queda el cuadro en blanco)
      if (x.boceto && x.boceto.nada === true) { e.bkNada = 1; delete e.boceto; }
      else { const bk = limpiaBoceto(x.boceto); if (bk) e.boceto = bk; else delete e.boceto; }
    }
    e.org = hash(e.borrador); e.orgImg = imgH(e);
    done.add(e.id);
  });
  const nec = res.necesitamos && typeof res.necesitamos === 'object' ? res.necesitamos : {};
  NEC.forEach(n => {
    if (n.id === 'personas') {
      perNuevas(g.necesitamos.personas.map(it => it.t), (Array.isArray(nec.personas) ? nec.personas : []).map(t => cap(str(t))).filter(Boolean)).forEach(t => g.necesitamos.personas.push({id: uid(), t}));
      return;
    }
    const have = g.necesitamos[n.id].map(it => it.t.toLowerCase().replace(/\[[^\]]*\]/g, '').trim());
    (Array.isArray(nec[n.id]) ? nec[n.id] : []).forEach(t => {
      t = cap(str(t)); const low = t.toLowerCase();
      if (t && !have.some(h => h === low || h.includes(low) || low.includes(h))) { g.necesitamos[n.id].push({id: uid(), t}); have.push(low); }
    });
  });
  return done;
}
const palabras = s => normTxt(s).split(' ').filter(w => w.length > 2);
// "Plaza, banco" = "Plaza con banco"; "Kook" = "Fiesta de Kook": si las palabras de uno están en el otro, es lo mismo
function mismoLugar(a, b){
  const A = palabras(a), B = palabras(b), [c, l] = A.length <= B.length ? [A, B] : [B, A];
  return !!c.length && c.every(w => l.some(x => x.startsWith(w) || w.startsWith(x)));
}
// "Interior", "Exterior", "De día"… no dicen dónde se graba
const SOLO_IE = /^(interior|exterior|int|ext|adentro|afuera|dia|de dia|noche|de noche|interior de dia|exterior de dia|interior de noche|exterior de noche)$/;
const lugarVacio = l => !normTxt(l) || SOLO_IE.test(normTxt(l));
// Una escena que no dice dónde pasa sigue en el lugar de la anterior (como en un guion de cine)
function seguirLugar(g, list){
  let prev = null;
  g.escenas.forEach(e => {
    if (list.includes(e) && lugarVacio(e.lugar) && prev && !lugarVacio(prev.lugar)) {
      e.lugar = prev.lugar; e.ie = prev.ie || e.ie; e.dn = prev.dn || e.dn;
    }
    prev = e;
  });
}
function lugaresDe(g, list){
  const L = g.necesitamos.lugares;
  list.forEach(e => {
    const t = cap(str(e.lugar)); if (!t || L.some(it => mismoLugar(it.t, t))) return;
    L.push({id: uid(), t});
  });
}
function personasDe(g){
  return perNuevas(g.necesitamos.personas.map(it => it.t), [...speakers(g).values()].map(s => s.name).filter(n => !/^voz en off$/i.test(n)));
}
/* ================= Ortografía =================
   Al organizar se corrige todo lo que escribiste: el título y la idea del guion; en cada escena el nombre, el lugar,
   el texto de Escribir, la Imagen y las tomas; los planos que usa y lo que hace falta. Tildes, ¿ ¡, puntuación y
   mayúsculas. Primero una corrección propia (anda siempre, aunque no haya conexión) y después la del organizador.
   Nunca cambia tus palabras: si una corrección se aleja de lo que escribiste, no se usa. */
const ORTO_L = 'A-Za-zÁÉÍÓÚÜÑáéíóúüñ', ORTO_NO = `(?![${ORTO_L}])`, ORTO_ANT = `(?<![${ORTO_L}])`;
// Palabras que sin tilde no existen (o casi nunca se usan así)
const ORTO = Object.fromEntries(`también después acá allá ahí así aquí allí además jamás quizás adiós detrás atrás través según ningún algún común más
  todavía día días café mamá tío tía tíos tías cámara cámaras teléfono teléfonos música película películas último última últimos últimas
  rápido rápida rápidos rápidas rápidamente fácil fácilmente difícil técnico técnica técnicos lámpara sábado sábados miércoles sofá sillón
  sillones botón corazón razón salón rincón jardín balcón colchón avión camión millón cajón limón jamón país éxito página páginas mínimo máximo
  único única próximo próxima básico clásico mágico electrónico título títulos capítulo árbol árboles lápiz útil móvil césped álbum
  policía energía alegría fotografía búsqueda imágenes jóvenes exámenes tenés querés podés decís venís salís sentís vivís pedís seguís
  sabés hacés tomá agarrá mirá escuchá andá llevá traé poné vení decí salí esperá parate sentate`.split(/\s+/).filter(Boolean)
  .map(w => [w.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), w]).filter(([a, b]) => a !== b && !['sabes', 'haces', 'toma', 'agarra', 'mira', 'escucha', 'anda', 'lleva', 'trae', 'pone', 'espera'].includes(a)));
// Palabras en -on que van sin tilde (nombres en inglés, etc.)
const ORTO_INGLES = /^(jason|colon|canon|gordon|nelson|bacon|lemon|boston|hilton|dalton|elton|milton|carlton|preston|london|iron|marlon|brandon|aaron|byron)$/;
// "¡Qué lindo!" (y no "¡Que te vaya bien!"): solo antes de estas palabras
const ORTO_QUE = 'lindo|linda|lindos|lindas|bueno|buena|buenos|buenas|buenisimo|buenisima|bien|mal|rico|rica|feo|fea|hermoso|hermosa|loco|locura|barbaro|bárbaro|genial|frio|frío|calor|suerte|cosa|placer|alegria|alegría|bronca|verguenza|vergüenza|asco|miedo|lastima|lástima|pena|grande|chiquito|lio|lío|quilombo|divino|divina|increible|increíble|buenísimo|buenísima|facha|onda|nervios';
const ORTO_Q = 'por ?que|que|como|cuando|donde|adonde|quien|quienes|cual|cuales|cuanto|cuanta|cuantos|cuantas';
const ORTO_TILDE = {por: 'por qué', porque: 'por qué', que: 'qué', como: 'cómo', cuando: 'cuándo', donde: 'dónde', adonde: 'adónde', quien: 'quién', quienes: 'quiénes',
  cual: 'cuál', cuales: 'cuáles', cuanto: 'cuánto', cuanta: 'cuánta', cuantos: 'cuántos', cuantas: 'cuántas'};
const comoEra = (w, n) => w === w.toUpperCase() && w.length > 1 ? n.toUpperCase() : /^[A-ZÁÉÍÓÚÑ]/.test(w) ? n.charAt(0).toUpperCase() + n.slice(1) : n;
// "como estas?" → "¿cómo estas?": el ¿ va donde empieza la pregunta (después de la coma si arranca con "cómo", "qué"…)
function ortoAbre(seg, fin){
  const abre = fin[0] === '?' ? '¿' : '¡';
  if (seg.includes(abre)) return seg;
  const q = abre === '¿' && seg.match(new RegExp(`,\\s*((?:y\\s+)?(?:${ORTO_Q})${ORTO_NO})`, 'i'));
  if (q) { const i = q.index + q[0].length - q[1].length; return seg.slice(0, i) + abre + seg.slice(i); }
  const m = seg.match(/^(\s*(?:[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ]*(?: [A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ]*){0,2}\s*[-–—]\s+)?(?:\([^)]*\)\s*)?(?:[-–—]\s*)?[*"“«']?)/);
  return m[1].length >= seg.length ? seg : seg.slice(0, m[1].length) + abre + seg.slice(m[1].length);
}
const ORTO_ABREV = /(?:^|[^A-Za-z])(ej|etc|sr|sra|srta|dr|dra|aprox|pag|tel|vs|min|seg|hs|nro|num|av|depto)$/i;
function ortoLinea(l){
  if (!l.trim()) return l;
  // ¿ ¡ que faltan
  let out = '', ini = 0, m; const FIN = /[?!]+(?=[\s"”»')\]*]|$)|[.…;]+(?=\s|$)|:(?=\s)/g;
  while ((m = FIN.exec(l))) {
    const seg = l.slice(ini, m.index), fin = m[0];
    out += (/^[?!]/.test(fin) && /[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(seg) ? ortoAbre(seg, fin) : seg) + fin; ini = m.index + fin.length;
  }
  l = out + l.slice(ini);
  // ¿qué?, ¿cómo?, ¿por qué?…
  l = l.replace(new RegExp(`(¿\\s*(?:[Yy]\\s+)?)(${ORTO_Q})${ORTO_NO}`, 'gi'), (x, a, w) => a + comoEra(w, ORTO_TILDE[w.toLowerCase().split(' ')[0]] || w));
  l = l.replace(new RegExp(`(¡\\s*)(que)(\\s+(?:${ORTO_QUE})${ORTO_NO})`, 'gi'), (x, a, w, b) => a + comoEra(w, 'qué') + b);
  // Palabras sin tilde: "tambien", "cancion", "television", "cordon"… (los links no se tocan)
  l = l.replace(new RegExp(`(https?:\\/\\/\\S+|www\\.\\S+|\\S+@\\S+)|[${ORTO_L}]+`, 'g'), (w, url) => {
    if (url) return w;
    const k = w.toLowerCase();
    if (ORTO[k]) return comoEra(w, ORTO[k]);
    if (k.length >= 5 && /[cs]ion$/.test(k)) return w.slice(0, -2) + (w.slice(-2) === 'ON' ? 'ÓN' : 'ón');
    if (k.length >= 5 && w === k && /(?:[^aeiou]|i)on$/.test(k) && !/[wky]|th|sh/.test(k) && /^[a-zñ]+$/.test(k) && !ORTO_INGLES.test(k)) return w.slice(0, -2) + 'ón';   // cordón, balcón, jabón, reunión
    return w;
  });
  l = l.replace(new RegExp(`${ORTO_ANT}(esta|estas)(\\s+)(bien|mal|todo|re|muy|tan|acá|ahí|allá)${ORTO_NO}`, 'gi'), (x, a, s, b) => comoEra(a, a.toLowerCase() === 'esta' ? 'está' : 'estás') + s + b)
       .replace(new RegExp(`${ORTO_ANT}(cómo|dónde|qué tal|vos)(\\s+)estas${ORTO_NO}`, 'gi'), (x, a, s) => a + s + 'estás');
  // Mayúscula después de un punto, un ? o un ! (no después de "etc." ni de "…")
  l = l.replace(/([.?!]+)(\s+)(["“«(*¿¡]?)([a-záéíóúüñ])/g, (x, p, s, q, c, i) => p.includes('..') || p === '.' && ORTO_ABREV.test(l.slice(0, i)) ? x : p + s + q + c.toUpperCase());
  // "Juan: hola" o "María- hola" → "Juan: Hola"; lo que sigue con "…" queda en minúscula; un link no se toca
  const capIni = t => /^\s*(…|\.\.\.|https?:|www\.)/i.test(t) ? t : capText(t);
  const dm = l.match(/^((?:[^\s:\[\]()*"“”·]+(?: [^\s:\[\]()*"“”·]+)?|[^:\[\]()*"“”]{1,90}?·[^:\[\]()*"“”]*?):\s+|[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ]*(?: [A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ]*){0,2}\s*[-–—]\s+)(.*)$/);
  if (dm) l = dm[1] + capIni(dm[2]);
  return capIni(l);
}
const ortoTxt = s => String(s || '').split('\n').map(ortoLinea).join('\n');
// Una corrección se usa solo si es chica: mismos renglones, mismas marcas, y las letras casi iguales
function ortoLev(a, b){
  if (a === b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
  let p = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[b.length];
}
function ortoParecido(a, b){
  a = String(a || ''); b = String(b || '');
  const la = a.split('\n'), lb = b.split('\n');
  if (!b.trim() || la.length !== lb.length) return false;
  const marcas = s => ['*', '[', ']', '(', ')'].map(c => s.split(c).length).join();
  if (marcas(a) !== marcas(b)) return false;
  return la.every((x, i) => {
    const p = normTxt(x).replace(/ /g, ''), q = normTxt(lb[i]).replace(/ /g, '');
    return ortoLev(p, q) <= Math.max(2, Math.round(Math.max(p.length, q.length) * .15));
  });
}
// Todo lo que escribiste en estas escenas (y en el guion): [{o, k}] → o[k] es el texto
function ortoTextos(g, list){
  const T = [], add = (o, k) => { if (o && typeof o[k] === 'string' && o[k].trim()) T.push({o, k}); };
  add(g, 'titulo'); add(g, 'idea');
  list.forEach(e => { add(e, 'titulo'); add(e, 'lugar'); add(e, 'borrador'); add(e, 'imagen'); e.tomas.forEach(t => { add(t, 'video'); add(t, 'audio'); }); });
  const usados = new Set(list.flatMap(e => e.tomas.map(t => t.plano)));
  g.planos.forEach(p => { if (usados.has(p.id)) { add(p, 'det'); add(p, 'lugar'); } });
  NEC.forEach(n => (g.necesitamos[n.id] || []).forEach(it => add(it, 't')));
  return T;
}
function promptOrto(src){
  return `Sos corrector de textos en español rioplatense (Argentina). ${NOMBRE} escribe sus guiones rápido, sin tildes y sin revisar. Corregí cada texto:
- La ortografía y TODAS las tildes (qué, cómo, cuándo, dónde, está, estás, más, también, después, acá, ahí, así, sí, él, tú, día, canción…, y el voseo: tenés, querés, sabés, mirá, vení).
- Los signos de apertura ¿ y ¡ donde empieza la pregunta o la exclamación.
- La puntuación (comas, puntos) y las mayúsculas: cada texto y cada oración empiezan con mayúscula, y los nombres propios también.
No cambies palabras por otras, no cambies el orden ni el estilo, no agregues ni saques nada. Mantené los modismos y las groserías tal cual (che, boludo, re, wacho, dale, chabón…).
Respetá los saltos de línea (cada texto vuelve con la misma cantidad de renglones), lo que está entre [corchetes] y entre *asteriscos*, los nombres que van antes de los dos puntos ("Juan:", "VO Sergio:", "Música:", "Plano medio 3 · Trípode, fija ·…:"), las marcas, los nombres de marcas y los números.
Devolvé SOLO un objeto JSON con las mismas claves y cada texto corregido (si ya está bien, devolvelo igual).

${JSON.stringify(src)}`;
}
// Devuelve un Map: texto (ya con la corrección propia) → texto corregido por el organizador
async function ortoIA(textos, models, sig){
  const uniq = [...new Set(textos.filter(t => normTxt(t)))], out = new Map();
  if (!uniq.length || !models) return out;
  const src = Object.fromEntries(uniq.map((t, i) => ['t' + (i + 1), t]));
  const espera = Math.min(120, 25 + Math.ceil(JSON.stringify(src).length / 300)) * 1000;
  for (const m of models) {
    if (sig.aborted) break;
    const corte = new AbortController(), tm = setTimeout(() => corte.abort(), espera);
    try {
      const r = await m.generateContent(promptOrto(src), {signal: AbortSignal.any([sig, corte.signal]), timeout: espera});
      clearTimeout(tm);
      const res = parseJSON(r.response.text());
      uniq.forEach((t, i) => { const c = res['t' + (i + 1)]; if (typeof c === 'string' && c !== t && ortoParecido(t, c)) out.set(t, c); });
      return out;
    } catch (err) { clearTimeout(tm); if (sig.aborted) break; }
  }
  return out;
}
// Aplica las dos correcciones a lo que escribiste (la propia siempre; la del organizador si la hubo)
function ortoAplica(T, fix){
  T.forEach(({o, k}) => {
    const v = o[k], loc = ortoTxt(v), ia = fix && fix.get(loc);
    const nuevo = ia || (ortoParecido(v, loc) ? loc : v);
    if (nuevo !== v) o[k] = nuevo;
  });
}
let ORG = null;
async function organizar(todo){
  const g = cur(); if (!g || ORG) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const list = (todo ? g.escenas : pendientes(g)).filter(e => e.borrador.trim());
  if (!list.length) { toast(g.escenas.some(e => e.borrador.trim()) ? 'Ya está todo organizado' : 'Primero escribí algo en una escena'); return; }
  snap();
  const ctrl = new AbortController();
  const my = ORG = {ctrl};
  openBusy(list.length);
  let res = null, viaIA = false, fallo = '', ortoFix = null;
  const models = await getModels();
  if (!models) fallo = 'No pude conectar con el organizador.';
  if (models && ORG === my) {
    const prompt = promptFor(g, list);
    // Se pide la respuesta entera: pedida de a pedacitos (stream) este modelo la cortaba siempre
    // y todo terminaba en el modo simple. Con más escenas la respuesta es más larga: más tiempo de espera.
    const espera = Math.min(150, 40 + 20 * list.length) * 1000;
    const intentos = [models[0], models[0], ...models.slice(1)];   // si el primero está saturado, un reintento
    let saturado = false;
    for (let i = 0; i < intentos.length; i++) {
      if (i === 1 && !saturado) continue;
      if (i === 1) await new Promise(r => setTimeout(r, 1500));
      if (ORG !== my) return;
      const corte = new AbortController(), tm = setTimeout(() => corte.abort(), espera);   // si se cuelga, pasa al siguiente
      try {
        const r = await intentos[i].generateContent(prompt, {signal: AbortSignal.any([ctrl.signal, corte.signal]), timeout: espera});
        clearTimeout(tm);
        if (ORG !== my) return;
        const txt = r.response.text();
        res = parseJSON(txt); viaIA = true; fallo = ''; break;
      } catch (e) {
        clearTimeout(tm);
        if (ctrl.signal.aborted || ORG !== my) return;
        const st = e && e.customErrorData && e.customErrorData.status;
        saturado = st === 429 || st === 503;
        fallo = saturado ? 'El organizador está con mucha demanda.' : 'El organizador no respondió bien.';
      }
    }
  }
  if (ORG !== my) return;
  if (res && viaIA) {
    busyMsg('Dibujando cada escena y revisando que tenga sentido…');
    try {
      const g2 = clone(g), l2 = list.map(e => byId(g2.escenas, e.id)).filter(Boolean);
      applyOrg(g2, l2, JSON.parse(JSON.stringify(res)));
      // Si a una escena no le hizo dibujo, se revisa el que sale de lo que escribiste
      l2.forEach(e => { if (!e.boceto && !e.bkIgual && !e.bkNada) { const b = limpiaBoceto(bocetoAuto(g2, e)); if (b) e.boceto = b; } });
      const fix = await revisarBocetos(g2, l2, models, ctrl.signal);
      (Array.isArray(res.escenas) ? res.escenas : []).forEach(x => { if (x && fix.has(String(x.clave))) x.boceto = fix.get(String(x.clave)); });
    } catch (err) { /* si la revisión falla, quedan los dibujos de la primera vuelta */ }
    if (ORG !== my) return;
    // La ortografía de todo lo que escribiste (sobre una copia: si cancelás, tu guion queda como estaba)
    busyMsg('Corrigiendo la ortografía y las tildes…');
    try {
      const g2 = clone(g), l2 = list.map(e => byId(g2.escenas, e.id)).filter(Boolean);
      applyOrg(g2, l2, JSON.parse(JSON.stringify(res)));
      ortoFix = await ortoIA(ortoTextos(g2, l2).map(({o, k}) => ortoTxt(o[k])), models, ctrl.signal);
    } catch (err) { /* si falla, queda la corrección propia */ }
    if (ORG !== my) return;
  }
  const local = organizeLocal(g, list);
  const done = res ? applyOrg(g, list, res) : new Set();
  const resto = list.filter(e => !done.has(e.id));
  if (resto.length) applyOrg(g, resto, {escenas: local.escenas.filter(x => resto.some(e => e.id === x.clave)), planos: local.planos, necesitamos: {}});
  personasDe(g).forEach(nm => g.necesitamos.personas.push({id: uid(), t: nm}));
  seguirLugar(g, list);
  lugaresDe(g, list);
  ortoAplica(ortoTextos(g, list), ortoFix);
  list.forEach(e => { e.org = hash(e.borrador); e.orgImg = imgH(e); });   // tu texto corregido sigue contando como organizado
  pruneUnused(g); touch(g);
  ORG = null; closeBusy();
  S.view = 'guion'; S.verCliente = false; render(); scrollTo({top: 0});
  const nt = list.reduce((a, e) => a + e.tomas.length, 0);
  const msg = `${list.length === 1 ? 'Escena organizada' : `${list.length} escenas organizadas`}: ${nt} ${nt === 1 ? 'toma' : 'tomas'}.`;
  toast(fallo ? `${fallo} Lo ordené en modo simple: revisalo.` : viaIA ? `${msg} Revisá y tocá cualquier toma para cambiarla.` : `${msg} Modo simple: revisalo.`, 'Deshacer', undo);
}
let BUSY_T = 0;
function openBusy(n){
  const b = $('#busy');
  const pasos = [`Leyendo ${n === 1 ? 'la escena' : `las ${n} escenas`}…`, 'Entendiendo la historia…', 'Armando las tomas y los planos…', 'Corrigiendo la ortografía…', 'Calculando cuánto dura cada toma…', 'Pensando cómo se ve cada escena…', 'Ya casi está…'];
  b.innerHTML = `<div class="busy__in"><span class="busy__ico">${ico(UI.spark)}</span>
    <h2>Organizando tu <i>guion</i></h2>
    <p id="busy-p">${pasos[0]}</p>
    <div class="busy__bar"><i></i></div>
    <p class="busy__nota">Puede tardar hasta dos minutos.</p>
    <button class="btn-g" data-act="org-cancel">Cancelar</button></div>`;
  b.hidden = false;
  let k = 0; clearInterval(BUSY_T);
  BUSY_T = setInterval(() => { const p = $('#busy-p'); if (!p || k >= pasos.length - 1) return clearInterval(BUSY_T); p.textContent = pasos[++k]; }, 5000);
}
function busyMsg(t){ clearInterval(BUSY_T); const p = $('#busy-p'); if (p) p.textContent = t; }
function closeBusy(){ clearInterval(BUSY_T); const b = $('#busy'); b.hidden = true; b.innerHTML = ''; }

/* ================= Render: piezas ================= */
// "Trípode · Fija": el punto queda pegado a la palabra de antes, así nunca arranca un renglón (ni en el PDF)
const SEP = '\u00a0· ';
function chip(g, t, o = {}){
  const p = byId(g.planos, t.plano);
  if (!p) return o.edit || o.int ? `<span class="chip chip--empty"><span class="chip__frame">${frameSVG('', g.formato)}</span><span class="chip__txt"><span>Sin plano</span></span></span>` : '<span class="chip chip--none"></span>';
  const d = planoTxt(p);
  const l2 = [d.sop, d.mov].filter(Boolean).join(SEP) || d.nota;
  return `<span class="chip" style="--pc:${okColor(p.color)}">`
    + `<span class="chip__frame">${frameSVG(p.enc, g.formato)}<b class="chip__let"></b></span>`
    + `<span class="chip__txt"><b>${esc(pNom(p))}</b>${l2 ? `<span>${esc(l2)}</span>` : ''}${d.ang ? `<span>${esc(d.ang)}</span>` : ''}</span>${p.det && inl(p.det, o.int) ? `<span class="chip__det">${inl(p.det, o.int)}</span>` : ''}</span>`;
}
/* ================= Controles propios: menú desplegable y calendario =================
   El <select> o <input type="date"> de siempre queda escondido (guarda el valor y avisa los cambios
   como antes); encima va un botón con nuestro estilo que abre una ventanita propia. */
// opts: [[valor, texto, {d: descripción, ar: '9/16'}], …]
function ddHTML(attr, opts, val){
  const sel = opts.find(o => o[0] === val) || opts[0];
  return `<button type="button" class="dd" data-dd aria-haspopup="listbox" aria-expanded="false"><span class="dd__v">${esc(sel[1])}</span>${ico(UI.chevD)}</button>`
    + `<select class="dd__nat" ${attr} tabindex="-1" aria-hidden="true">${opts.map(([v, n, x = {}]) => `<option value="${esc(v)}"${v === sel[0] ? ' selected' : ''}${x.d ? ` data-d="${esc(x.d)}"` : ''}${x.ar ? ` data-ar="${esc(x.ar)}"` : ''}>${esc(n)}</option>`).join('')}</select>`;
}
function selectHTML(bind, opts, val, label = x => x, extra = () => ({})){
  return ddHTML(`data-bind="${bind}"`, opts.map(o => [o, label(o), extra(o)]), val);
}
const MES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const DOW = ['Lu','Ma','Mi','Ju','Vi','Sá','Do'];
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? new Date(s + 'T12:00:00') : null;
// El año solo se muestra si no es este año
const fechaCorta = s => { const d = parseISO(s); return d ? `${d.getDate()} ${MES[d.getMonth()].slice(0, 3)}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}` : ''; };
const okHora = h => /^([01]\d|2[0-3]):[0-5]\d$/.test(h || '') ? h : '';
const fechaLabel = (f, h) => [fechaCorta(f) || (okHora(h) ? 'Sin día' : ''), okHora(h)].filter(Boolean).join(' · ');
const diaHora = (f, h) => [fmtDia(f), okHora(h) ? h + ' h' : ''].filter(Boolean).join(' · ');
// hAttr: si el campo también lleva horario (rodaje del guion)
function fechaHTML(attr, val, aria, hAttr = '', hVal = ''){
  const h = hAttr ? okHora(hVal) : '', lab = fechaLabel(val, h);
  return `<button type="button" class="dd dd--fecha" data-cal${hAttr ? ' data-con-hora' : ''} aria-haspopup="dialog" aria-expanded="false" aria-label="${esc(aria)}${lab ? ': ' + esc(diaHora(val, h)) : ''}"><span class="dd__v${lab ? '' : ' ph'}">${lab ? esc(lab) : 'Elegir día'}</span>${ico(UI.cal)}</button>`
    + `<input class="dd__nat" type="date" ${attr} value="${esc(val)}" tabindex="-1" aria-hidden="true">`
    + (hAttr ? `<input class="dd__nat dd__nat--h" type="hidden" ${hAttr} value="${esc(h)}">` : '');
}
// Rodaje del presupuesto (texto libre): "Sábado 9 de enero de 2027 · 09:30 h", y lo vuelve a leer
const fechaTexto = (iso, h) => {
  const d = parseISO(iso);
  const f = d ? cap(d.toLocaleDateString('es-AR', {weekday: 'long', day: 'numeric', month: 'long'}).replace(',', '')) + (d.getFullYear() !== new Date().getFullYear() ? ' de ' + d.getFullYear() : '') : '';
  return [f, okHora(h) ? h + ' h' : ''].filter(Boolean).join(' · ');
};
function leerTexto(t){
  t = String(t || '');
  const m = /(\d{1,2}) de ([a-záéíóúñ]+)(?: de (\d{4}))?/i.exec(t), h = /\b(\d{1,2}):(\d{2})\b/.exec(t);
  let iso = '';
  if (m) { const mi = MES.indexOf(m[2].toLowerCase()); if (mi >= 0) iso = isoOf(new Date(m[3] ? +m[3] : new Date().getFullYear(), mi, +m[1], 12)); }
  return {iso, hora: h ? okHora(pad(+h[1]) + ':' + h[2]) : ''};
}

let POP = null;   // la ventanita abierta: {el, btn, nat, key, kind, y, m, sel, foco}
const natOf = b => b.parentElement.querySelector(b.matches('[data-cal-txt]') ? 'input:not(.dd__nat)' : '.dd__nat');
const keyOf = n => n.dataset.bind ? `[data-bind="${n.dataset.bind}"]` : `[data-pb="${n.dataset.pb}"]`;
function closePop(focus){
  if (!POP) return;
  if (POP.kind === 'cal' && POP.hora) { const h = whlLeer(); if (h && h !== POP.hora) { POP.hora = POP.horaAnt = h; calSave(); } }
  const P = POP; POP = null;
  P.btn.setAttribute('aria-expanded', 'false');
  for (const x of [P.el, P.velo]) if (x) { x.classList.add('sale'); setTimeout(() => x.remove(), 170); }
  if (focus && P.btn.isConnected) P.btn.focus({preventScroll: true});
}
function placePop(){
  if (!POP) return;
  const el = POP.el;
  if (el.classList.contains('pop--centro')) { el.style.left = el.style.top = ''; return; }   // en el celu va centrado, lo hace el CSS
  const box = POP.btn.closest('.dato, .fld') || POP.btn, r = box.getBoundingClientRect();
  if (POP.kind === 'dd') el.style.minWidth = Math.max(200, r.width) + 'px';
  const w = el.offsetWidth, h = el.offsetHeight;
  let top = r.bottom + 6, up = false;
  if (top + h > innerHeight - 8) {
    if (r.top - h - 6 > 8) { top = r.top - h - 6; up = true; } else top = innerHeight - h - 8;
  }
  const left = POP.kind === 'cal' ? r.left + r.width / 2 - w / 2 : r.left;
  el.style.left = Math.round(Math.min(Math.max(8, left), innerWidth - w - 8)) + 'px';
  el.style.top = Math.round(Math.max(8, top)) + 'px';
  el.classList.toggle('pop--up', up);
}
function openPop(btn){
  closePop();
  const nat = natOf(btn); if (!nat) return;
  const kind = btn.matches('[data-dd]') ? 'dd' : 'cal';
  const el = document.createElement('div');
  el.className = 'pop pop--' + kind;
  POP = {el, btn, nat, key: keyOf(nat), kind, txt: btn.matches('[data-cal-txt]')};
  if (kind === 'dd') {
    el.setAttribute('role', 'listbox');
    el.innerHTML = [...nat.options].map(o => `<button type="button" class="pop__opt${o.selected ? ' on' : ''}" role="option" aria-selected="${o.selected}" data-v="${esc(o.value)}">`
      + `${o.dataset.ar ? `<i class="pop__ar" style="aspect-ratio:${esc(o.dataset.ar)}"></i>` : ''}<span class="pop__txt"><b>${esc(o.text)}</b>${o.dataset.d ? `<small>${esc(o.dataset.d)}</small>` : ''}</span>${ico(UI.check)}</button>`).join('');
  } else {
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Elegir día');
    const conHora = POP.txt || btn.hasAttribute('data-con-hora');
    const natH = conHora && !POP.txt ? btn.parentElement.querySelector('.dd__nat--h') : null;
    const leido = POP.txt ? leerTexto(nat.value) : {iso: nat.value, hora: natH ? natH.value : ''};
    const d = parseISO(leido.iso), base = d || new Date();
    Object.assign(POP, {conHora, natH, keyH: natH ? keyOf(natH) : '', sel: d ? isoOf(d) : '', hora: okHora(leido.hora), horaAnt: okHora(leido.hora) || '09:00',
      y: base.getFullYear(), m: base.getMonth(), foco: isoOf(base)});
    if (conHora) el.setAttribute('aria-label', 'Elegir día y horario');
    const centro = innerWidth < 640;
    el.classList.toggle('pop--centro', centro);
    el.classList.toggle('pop--lado', conHora && !centro);
    el.innerHTML = calHTML();
    el.addEventListener('scroll', whlScroll, true);
    el.addEventListener('wheel', whlRueda, {passive: false});
    if (centro) { POP.velo = document.createElement('div'); POP.velo.className = 'pop-velo'; document.body.appendChild(POP.velo); }
  }
  document.body.appendChild(el);
  btn.setAttribute('aria-expanded', 'true');
  placePop();
  if (kind === 'cal' && POP.conHora) whlInit();
  (el.querySelector(kind === 'dd' ? '.pop__opt.on' : '.cal__d[tabindex="0"]') || el.querySelector('button')).focus({preventScroll: true});
}
/* Calendario estilo Apple: mes arriba, días en círculos, y si el campo lo permite,
   el horario con un interruptor y una rueda de hora y minutos (24 h) */
const calVacio = () => !POP.sel && !POP.hora && !(POP.txt && POP.nat.value);
function calHTML(){
  return `<div class="cal__body"><div class="cal__top">${calTopHTML()}</div>${POP.conHora ? horaHTML() : ''}</div>
    <div class="cal__foot"><button type="button" class="lnk" data-borrar${calVacio() ? ' style="visibility:hidden"' : ''}>Borrar</button><button type="button" class="btn-y btn-sm" data-listo>Listo</button></div>`;
}
function calTopHTML(dir){
  const {y, m, sel} = POP, start = (new Date(y, m, 1).getDay() + 6) % 7, hoy = isoOf(new Date()), mes = `${y}-${pad(m + 1)}`;
  const foco = [POP.foco, sel, hoy].find(x => x && x.slice(0, 7) === mes) || mes + '-01';
  let cells = '';
  const total = Math.ceil((start + new Date(y, m + 1, 0).getDate()) / 7) * 7;   // solo las semanas que hacen falta
  for (let i = 0; i < total; i++) {
    const d = new Date(y, m, 1 - start + i, 12), iso = isoOf(d);
    if (d.getMonth() !== m) { cells += '<span class="cal__d out" aria-hidden="true"></span>'; continue; }
    cells += `<button type="button" class="cal__d${iso === hoy ? ' hoy' : ''}${iso === sel ? ' on' : ''}" data-d="${iso}" tabindex="${iso === foco ? 0 : -1}" aria-label="${esc(fmtDia(iso))}${iso === hoy ? ' (hoy)' : ''}" aria-pressed="${iso === sel}">${d.getDate()}</button>`;
  }
  return `<div class="cal__head"><b class="cal__mes">${cap(MES[m])} <i>${y}</i></b>
      <span class="cal__navs"><button type="button" class="cal__hoy" data-hoy>Hoy</button>
      <button type="button" class="cal__nav" data-nav="-1" aria-label="Mes anterior">${ico(UI.chevL)}</button>
      <button type="button" class="cal__nav" data-nav="1" aria-label="Mes siguiente">${ico(UI.chevR)}</button></span></div>
    <div class="cal__dow">${DOW.map(x => `<span>${x}</span>`).join('')}</div>
    <div class="cal__grid${dir ? (dir < 0 ? ' va-izq' : ' va-der') : ''}">${cells}</div>`;
}
function horaHTML(){
  const on = !!POP.hora, [hh, mm] = (POP.hora || POP.horaAnt).split(':');
  const col = (k, n, paso, v, lab) => `<div class="whl__col" data-col="${k}" role="listbox" aria-label="${lab}" tabindex="${on ? 0 : -1}"><div class="whl__pad"></div>`
    + Array.from({length: n}, (_, i) => { const t = pad(i * paso); return `<button type="button" class="whl__i${t === v ? ' on' : ''}" data-wi="${i}" role="option" aria-selected="${t === v}" tabindex="-1"><span>${t}</span></button>`; }).join('')
    + '<div class="whl__pad"></div></div>';
  return `<div class="cal__hora${on ? ' on' : ''}">
      <div class="cal__hr"><span class="cal__hrl">${ico(UI.reloj)}<span><b>Horario</b><small>${on ? 'Formato 24 h' : 'Solo el día'}</small></span></span>
        <button type="button" class="sw${on ? ' on' : ''}" role="switch" aria-checked="${on}" aria-label="Agregar horario" data-sw><i></i></button></div>
      <div class="whl"><div><div class="whl__in"><span class="whl__band"></span>${col('h', 24, 1, hh, 'Hora')}<span class="whl__sep" aria-hidden="true">:</span>${col('m', 12, 5, mm, 'Minutos')}</div></div></div>
    </div>`;
}
function calGo(y, m, foco, dir){
  const d = new Date(y, m, 1); POP.y = d.getFullYear(); POP.m = d.getMonth(); if (foco) POP.foco = foco;
  POP.el.querySelector('.cal__top').innerHTML = calTopHTML(dir);
  placePop();
  POP.el.querySelector(foco ? '.cal__d[tabindex="0"]' : `[data-nav="${dir}"]`)?.focus({preventScroll: true});
}
function calPie(){ const b = POP.el.querySelector('[data-borrar]'); if (b) b.style.visibility = calVacio() ? 'hidden' : ''; }

/* La rueda: se mueve con el dedo, la ruedita del mouse o las flechas, y se guarda sola */
const whlCols = () => POP ? [...POP.el.querySelectorAll('.whl__col')] : [];
const whlH = c => c.querySelector('.whl__i').offsetHeight || 34;
const whlIdx = c => Math.max(0, Math.min(c.querySelectorAll('.whl__i').length - 1, Math.round(c.scrollTop / whlH(c))));
function whlLeer(){ const [h, m] = whlCols(); return h && m ? pad(whlIdx(h)) + ':' + pad(whlIdx(m) * 5) : ''; }
function whlPintar(c){
  const H = whlH(c), mid = c.scrollTop + c.clientHeight / 2;
  for (const it of c.querySelectorAll('.whl__i')) {
    const d = (it.offsetTop + H / 2 - mid) / H, a = Math.min(Math.abs(d), 3), n = it.firstChild;
    n.style.transform = `rotateX(${Math.max(-70, Math.min(70, -d * 21)).toFixed(1)}deg) scale(${(1 - a * .045).toFixed(3)})`;
    n.style.opacity = Math.max(.12, 1 - a * .32).toFixed(2);
  }
}
function whlIr(c, i, suave){
  const n = c.querySelectorAll('.whl__i').length; i = Math.max(0, Math.min(n - 1, i)); c._dest = i;
  c.scrollTo({top: i * whlH(c), behavior: suave ? 'smooth' : 'auto'});
  if (!suave) whlPintar(c);
}
function whlInit(){
  const [hh, mm] = (POP.hora || POP.horaAnt).split(':'), [h, m] = whlCols();
  if (!h) return;
  whlIr(h, +hh, false); whlIr(m, Math.round(+mm / 5), false);
}
function whlMarcar(){
  const [hh, mm] = (POP.hora || POP.horaAnt).split(':');
  whlCols().forEach((c, k) => c.querySelectorAll('.whl__i').forEach(it => { const on = it.textContent === (k ? mm : hh); it.classList.toggle('on', on); it.setAttribute('aria-selected', on); }));
}
function whlScroll(ev){
  const c = ev.target; if (!c.classList || !c.classList.contains('whl__col')) return;
  if (!c._raf) c._raf = requestAnimationFrame(() => { c._raf = 0; whlPintar(c); });
  clearTimeout(c._t); c._t = setTimeout(() => { c._dest = undefined; whlFin(); }, 120);
}
function whlFin(){
  if (!POP || !POP.hora) return;
  const h = whlLeer(); if (!h || h === POP.hora) return;
  POP.hora = POP.horaAnt = h; calSave(); whlMarcar();
}
function whlPaso(c, s){ if (POP.hora) whlIr(c, (c._dest ?? whlIdx(c)) + s, true); }
function whlRueda(ev){
  const c = ev.target.closest && ev.target.closest('.whl__col'); if (!c) return;
  ev.preventDefault();
  c._acc = (c._acc || 0) + ev.deltaY * (ev.deltaMode === 1 ? 33 : 1);   // mouse: un número por cada clic de la ruedita
  if (Math.abs(c._acc) < 40) return;
  const n = Math.min(4, Math.max(1, Math.round(Math.abs(c._acc) / 100)));
  whlPaso(c, Math.sign(c._acc) * n); c._acc = 0;
}
function horaOn(on, h){
  POP.hora = on ? okHora(h) || POP.horaAnt : '';
  if (on) POP.horaAnt = POP.hora;
  calSave();
  const box = POP.el.querySelector('.cal__hora'), sw = box.querySelector('[data-sw]');
  box.classList.toggle('on', on); sw.classList.toggle('on', on); sw.setAttribute('aria-checked', on);
  box.querySelector('.cal__hrl small').textContent = on ? 'Formato 24 h' : 'Solo el día';
  whlCols().forEach(c => { c.tabIndex = on ? 0 : -1; });
  if (on) { whlInit(); whlMarcar(); }
  calPie();
}

// Guarda el valor en el campo de siempre y avisa, igual que si lo hubieras escrito
function fire(n, v){ n.value = v; n.dispatchEvent(new Event('input', {bubbles: true})); n.dispatchEvent(new Event('change', {bubbles: true})); }
const vivo = (n, sel) => n.isConnected ? n : (document.querySelector(sel) || n);
function popPut(v){
  const n = vivo(POP.nat, POP.key + '.dd__nat'); fire(n, v);
  const b = POP.btn; if (b.isConnected) b.querySelector('.dd__v').textContent = n.options[n.selectedIndex]?.text || '';
  closePop(true);
}
function calSave(){
  if (POP.txt) { POP.nat = vivo(POP.nat, POP.key); fire(POP.nat, fechaTexto(POP.sel, POP.hora)); return; }
  const n = POP.nat = vivo(POP.nat, POP.key + '.dd__nat');
  if (n.value !== POP.sel) fire(n, POP.sel);
  if (POP.natH) { const h = POP.natH = vivo(POP.natH, POP.keyH); if (h.value !== POP.hora) fire(h, POP.hora); }
  const b = POP.btn.isConnected ? POP.btn : n.parentElement.querySelector('[data-cal]');
  if (b) {
    POP.btn = b;
    const lab = b.querySelector('.dd__v'), t = fechaLabel(POP.sel, POP.hora);
    lab.textContent = t || 'Elegir día'; lab.classList.toggle('ph', !t);
  }
}
function calDia(iso){
  POP.sel = iso; calSave();
  if (!POP.conHora) return closePop(true);       // sin horario: elegir el día ya cierra
  const d = parseISO(iso);
  if (d.getMonth() !== POP.m || d.getFullYear() !== POP.y) return calGo(d.getFullYear(), d.getMonth(), iso, d < new Date(POP.y, POP.m, 1) ? -1 : 1);
  POP.foco = iso;
  POP.el.querySelectorAll('.cal__d[data-d]').forEach(x => { const on = x.dataset.d === iso; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); x.tabIndex = on ? 0 : -1; });
  calPie();
}
function popClick(ev){
  const b = ev.target.closest('button'); if (!b || !POP) return;
  if (b.dataset.v !== undefined) return popPut(b.dataset.v);
  if (b.dataset.nav) return calGo(POP.y, POP.m + +b.dataset.nav, null, +b.dataset.nav);
  if (b.dataset.d) return calDia(b.dataset.d);
  if (b.matches('[data-hoy]')) return calDia(isoOf(new Date()));
  if (b.matches('[data-borrar]')) { POP.sel = ''; POP.hora = ''; calSave(); return closePop(true); }
  if (b.matches('[data-sw]')) return horaOn(!POP.hora);
  if (b.dataset.wi !== undefined) {               // tocar un número de la rueda lo lleva al centro
    const c = b.closest('.whl__col');
    if (!POP.hora) { horaOn(true); }
    return whlIr(c, +b.dataset.wi, true);
  }
  if (b.matches('[data-listo]')) return closePop(true);
}
function popKey(ev){
  if (!POP) return;
  if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closePop(true); return; }
  if (ev.key === 'Tab') {
    const f = [...POP.el.querySelectorAll('button:not([tabindex="-1"]), [data-col]:not([tabindex="-1"])')].filter(x => getComputedStyle(x).visibility !== 'hidden');
    if (!POP.el.contains(ev.target) || !f.length) { closePop(); return; }
    ev.preventDefault(); f[(f.indexOf(document.activeElement) + (ev.shiftKey ? -1 : 1) + f.length) % f.length].focus(); return;
  }
  if (!POP.el.contains(ev.target)) {
    if (ev.target === POP.btn && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) { ev.preventDefault(); POP.el.querySelector('[tabindex="0"], .pop__opt.on, button')?.focus(); }
    return;
  }
  if (POP.kind === 'dd') {
    const os = [...POP.el.querySelectorAll('.pop__opt')], i = os.indexOf(document.activeElement);
    const j = {ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: os.length - 1}[ev.key];
    if (j !== undefined) { ev.preventDefault(); os[Math.max(0, Math.min(os.length - 1, j))].focus(); }
    return;
  }
  const col = ev.target.closest && ev.target.closest('.whl__col');
  if (col) {
    const s = {ArrowDown: 1, ArrowUp: -1, PageDown: 4, PageUp: -4}[ev.key];
    if (s) { ev.preventDefault(); whlPaso(col, s); }
    else if (ev.key === 'Enter') { ev.preventDefault(); closePop(true); }
    return;
  }
  const d = ev.target.dataset.d && parseISO(ev.target.dataset.d); if (!d) return;
  const mov = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7}[ev.key];
  if (mov) { ev.preventDefault(); d.setDate(d.getDate() + mov); }
  else if (ev.key === 'PageUp' || ev.key === 'PageDown') { ev.preventDefault(); d.setMonth(d.getMonth() + (ev.key === 'PageUp' ? -1 : 1)); }
  else return;
  calGo(d.getFullYear(), d.getMonth(), isoOf(d), d.getMonth() === POP.m ? 0 : (d < new Date(POP.y, POP.m, 1) ? -1 : 1));
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-dd], [data-cal], [data-cal-txt]');
  if (b) { ev.preventDefault(); if (POP && POP.btn === b) closePop(); else openPop(b); return; }
  if (POP && POP.el.contains(ev.target)) popClick(ev);
});
// Tocar afuera solo cierra la ventanita (como un menú normal): ese toque no aprieta lo que hay debajo,
// salvo que sea otro campo, que se abre de una
let TRAGAR = 0;
document.addEventListener('pointerdown', ev => {
  if (!POP || POP.el.contains(ev.target)) return;
  const box = ev.target.closest && ev.target.closest('.dato, .fld');
  if (box && box.contains(POP.btn)) return;   // lo resuelve el click (abre o cierra)
  closePop();
  if (!box && !ev.target.closest('[data-dd], [data-cal], [data-cal-txt]')) TRAGAR = Date.now();
}, true);
document.addEventListener('click', ev => {
  if (TRAGAR && Date.now() - TRAGAR < 600) { ev.preventDefault(); ev.stopPropagation(); }
  TRAGAR = 0;
}, true);
addEventListener('keydown', popKey, true);
addEventListener('resize', () => closePop());
document.addEventListener('scroll', ev => { if (POP && !POP.el.contains(ev.target)) closePop(); }, true);

/* ---- Escribir: la hoja libre ---- */
const ESTADO = {
  nueva:  e => ['pend', 'Sin organizar'],
  cambio: e => ['pend', e.org === hash(e.borrador) ? 'Cambiaste la imagen' : 'Cambiaste el texto'],
  ok:     e => ['ok', `Organizada · ${e.tomas.length} ${e.tomas.length === 1 ? 'toma' : 'tomas'}`],
  vacia:  e => ['', ''],
};
function estadoHTML(e){
  const [c, t] = ESTADO[escState(e)](e);
  return t ? `<span class="estado ${c}">${esc(t)}</span>` : '';
}
function hojaHTML(g, e, i){
  const ph = i === 0
    ? 'Escribí como te salga: qué se ve, qué se dice, cómo va la cámara.\n\nEj.: Arranca con un detalle de la mano del cadete tocando el timbre, cámara fija.\nVO Sergio: ¿Cuántas puertas nos habrán abierto este año?\nFundido a negro.'
    : 'Seguí escribiendo…';
  return `<section class="hoja" id="esc-${e.id}" data-esc="${e.id}">
    <header class="hoja__head">
      <span class="hoja__n">${pad(i + 1)}</span>
      <input class="in hoja__t" data-bind="e:${e.id}:titulo" value="${esc(e.titulo)}" placeholder="Escena ${i + 1}" autocomplete="off" aria-label="Nombre de la escena">
      <span class="hoja__st" data-st="${e.id}">${estadoHTML(e)}</span>
      <button class="tbtn" data-act="esc-menu" data-esc="${e.id}" aria-label="Opciones de la escena">${ico(UI.more)}</button>
    </header>
    <div class="hoja__body">
      <textarea class="borrador" data-bind="e:${e.id}:borrador" placeholder="${esc(ph)}" spellcheck="true" aria-label="Texto de la escena ${i + 1}">${esc(e.borrador)}</textarea>
      <aside class="hoja__img bk-${fmtBk(g.formato)}">
        <label class="lbl" for="img-${e.id}">Imagen</label>
        ${bkMiniDe(g, e)}
        <textarea class="hoja__ii" id="img-${e.id}" rows="3" data-bind="e:${e.id}:imagen" spellcheck="true" placeholder="${i === 0 ? 'Cómo te imaginás el dibujo. Ej.: Dos chicos sentados en un banco de plaza, de perfil.' : 'Ej.: Igual a la escena 1.'}" aria-label="Imagen de la escena ${i + 1}: cómo querés el dibujo">${esc(e.imagen || '')}</textarea>
      </aside>
    </div>
  </section>`;
}
// El dibujito de la escena en Escribir: aparece apenas hay algo para dibujar (organizada o con su Imagen escrita)
const bkMiniDe = (g, e) => e.tomas.length || e.bkIgual || String(e.imagen || '').trim() ? bocetoHTML(g, e, {mini: true}) : '';
// Mientras escribís la Imagen, los dibujitos se rehacen solos: ves al instante lo que entendió, sin organizar
let BKV = 0;
function bkVivo(){
  clearTimeout(BKV);
  BKV = setTimeout(() => {
    const g = cur(); if (!g) return;
    g.escenas.forEach(e => {
      const a = $(`.hoja[data-esc="${e.id}"] .hoja__img`); if (!a) return;
      const html = bkMiniDe(g, e), old = $('.bk', a);
      if (html) { if (old) old.outerHTML = html; else $('.lbl', a).insertAdjacentHTML('afterend', html); }
      else if (old) old.remove();
    });
  }, 250);
}
function ayudaHTML(){
  return `<details class="ayuda"><summary>¿Cómo escribo?</summary>
    <p>Escribí libre, como en una hoja. Cuando termines, tocá <b>Organizar</b> y queda armado en tomas, con su plano y su cámara. Si querés, podés ayudarte con esto:</p>
    <ul>
      <li><code>Sergio: Hola</code><span>Lo que dice un personaje.</span></li>
      <li><code>VO Sergio: …</code><span>Voz en off.</span></li>
      <li><code>(sonriendo)</code><span>Cómo lo dice o qué hace.</span></li>
      <li><code>[nota]</code><span>Nota para vos: el cliente no la ve.</span></li>
      <li><code>*importante*</code><span>Resaltado.</span></li>
      <li><code>Música: · SFX: · Texto:</code><span>Música, sonidos y textos en pantalla.</span></li>
      <li><code>Plano A: …</code><span>Volver a un plano que ya usaste.</span></li>
      <li><code>Imagen</code><span>Cómo querés el dibujo de la escena. Se dibuja al instante y lo que escribas ahí manda. Entiende: cuántos son y si son nenes o grandes («dos nenes», «una mamá y su hijo») · parados, sentados, sentados en el piso o en la vereda, caminando · qué tienen en la mano («con una lata») · lo que no querés («sin sillas, sin edificios») · plano amplio, plano medio, primer plano, detalle · de frente, de perfil, sobre el hombro de…, de espaldas, desde arriba · ojo de pez (cámara de timbre) · la cámara se acerca, se aleja o acompaña. «Igual a la escena 1» repite ese dibujo y «Sin imagen» lo deja en blanco.</span></li>
      <li><span class="ayuda__blank">Línea en blanco</span><span>Separa una toma de la otra.</span></li>
    </ul></details>`;
}
function vEscribir(g){
  return `<article class="doc doc--write">
    <header class="cab">
      <input class="in cab__cli" data-bind="g.cliente" value="${esc(g.cliente)}" placeholder="Cliente" autocomplete="off" spellcheck="false" aria-label="Cliente">
      <textarea class="in cab__tit" rows="1" data-bind="g.titulo" placeholder="Título del video" aria-label="Título del video">${esc(g.titulo)}</textarea>
      <div class="datos">
        <label class="dato"><span>Tipo</span>${selectHTML('g.tipo', TIPOS, g.tipo)}</label>
        <label class="dato"><span>Formato</span>${selectHTML('g.formato', FORMATOS, g.formato, f => `${f} · ${FMT_WORD[f]}`, f => ({ar: f.replace(':', '/')}))}</label>
        ${durDato(g)}
        <label class="dato"><span>Rodaje</span>${fechaHTML('data-bind="g.fecha"', g.fecha, 'Día de rodaje', 'data-bind="g.hora"', g.hora)}</label>
      </div>
      <label class="idea"><span>La idea</span><textarea class="in" rows="1" data-bind="g.idea" placeholder="¿De qué va? Contalo en una o dos frases.">${esc(g.idea)}</textarea></label>
    </header>
    <section class="hojas">${g.escenas.map((e, i) => hojaHTML(g, e, i)).join('')}
      <button class="add-escena" data-act="add-escena">${ico(UI.plus)} Agregar escena</button>
    </section>
    ${ayudaHTML()}
  </article>
  <div class="orgbar" id="orgbar">${orgbarHTML(g)}</div>`;
}
/* Duración: la que buscás, o si no pusiste ninguna, la estimada del guion organizado */
function durDato(g){
  const est = nTomas(g) ? Math.max(1, Math.round(totSecs(g))) : 0, auto = !String(g.duracion).trim() && est;
  return `<label class="dato${auto ? ' dato--est' : ''}" id="dato-dur"><span>${auto ? 'Duración · estimada' : 'Duración'}</span><input data-bind="g.duracion" value="${esc(g.duracion)}" inputmode="decimal" autocomplete="off" placeholder="${auto ? est : '—'}" aria-label="Duración buscada en segundos${auto ? `. Estimada: ${est}` : ''}"><em>seg</em></label>`;
}
function orgbarHTML(g){
  const p = pendientes(g).length, total = g.escenas.filter(e => e.borrador.trim()).length;
  if (p) return `<div class="orgbar__in"><span class="orgbar__txt">${p === 1 ? '1 escena para organizar' : `${p} escenas para organizar`}</span>
    <button class="btn-y btn-org" data-act="organizar">${ico(UI.spark)} Organizar</button></div>`;
  if (total) return `<div class="orgbar__in ok"><span class="orgbar__txt">Todo organizado</span>
    <button class="btn-g orgbar__ver" data-act="view" data-v="guion">Ver el guion</button>
    <button class="btn-y btn-org" data-act="organizar-todo" title="Vuelve a ordenar todas las escenas">${ico(UI.spark)} Organizar de nuevo</button></div>`;
  return `<div class="orgbar__in"><span class="orgbar__txt">Escribí y después tocá Organizar</span>
    <button class="btn-y btn-org" data-act="organizar" disabled>${ico(UI.spark)} Organizar</button></div>`;
}
function refreshEstado(e){
  const st = $(`[data-st="${e.id}"]`); if (st) st.innerHTML = estadoHTML(e);
  const ob = $('#orgbar'); if (ob) ob.innerHTML = orgbarHTML(cur());
}

/* ---- Guion organizado (y lo que ve el cliente) ---- */
function timelineHTML(g){
  const segs = g.escenas.map((e, i) => ({e, i, s: escSecs(e)}));
  const tot = segs.reduce((a, x) => a + x.s, 0);
  const target = num(g.duracion);
  const span = Math.max(tot, target, 1);
  const pct = v => (v / span * 100).toFixed(3) + '%';
  let st = '';
  if (target && tot) {
    const diff = tot - target;
    st = Math.abs(diff) <= Math.max(2, target * .08) ? '<span class="tl__st ok">Justo en el objetivo</span>'
      : diff > 0 ? `<span class="tl__st over">Te pasás ≈ ${fmtS(diff)}</span>` : `<span class="tl__st under">Sobran ≈ ${fmtS(-diff)}</span>`;
  }
  return `<div class="tl">
    <div class="tl__head"><span class="tl__k">Dura</span><b>≈ ${fmtS(tot)}</b>${target ? `<span class="tl__obj">Buscamos ${fmtS(target)}</span>` : ''}${st}</div>
    <div class="tl__bar">
      <div class="tl__fill" style="width:${pct(tot)}">${segs.map(x => `<button class="tl__seg" data-act="goto" data-id="${x.e.id}" style="flex:${Math.max(x.s, .01).toFixed(2)} 1 0" title="Escena ${x.i + 1}${x.e.titulo ? ': ' + esc(x.e.titulo) : ''} · ≈ ${fmtS(x.s)}">${x.i + 1}</button>`).join('')}</div>
      ${target && tot > target ? `<div class="tl__over" style="left:${pct(target)};width:${pct(tot - target)}"></div>` : ''}
      ${target ? `<div class="tl__target" style="left:${pct(target)}"></div>` : ''}
    </div>
  </div>`;
}
function coverRead(g, o){
  const est = totSecs(g), target = num(g.duracion);
  const meta = [
    ['Pieza', esc(g.tipo)],
    ['Formato', `${esc(g.formato)} <small>${FMT_WORD[g.formato] || ''}</small>`],
    ['Duración', target ? `${fmtS(target)}` : `≈ ${fmtS(est)}`],
    g.fecha || okHora(g.hora) ? ['Rodaje', esc(diaHora(g.fecha, g.hora))] : null,
    ['Versión', `${esc(g.version || 1)} <small>· ${fmtDate(g.editado)}</small>`],
  ].filter(Boolean);
  return `<header class="cover">
    <div class="cover__eyebrow"><span class="g">Gui<i>on</i></span>${g.cliente ? `<span class="c">${esc(g.cliente)}</span>` : ''}</div>
    <h1 class="cover__title">${titleMix(g.titulo)}</h1>
    <dl class="cover__meta">${meta.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${fmtPara(g.idea, o) ? `<div class="cover__idea"><span class="lbl">La idea</span>${fmtPara(g.idea, o)}</div>` : ''}
    <div class="cover__by"><span>Dirección y edición: <b>${NOMBRE}</b></span><span>chrismihura.com</span></div>
  </header>`;
}
function necRead(g, o){
  const cols = NEC.map(n => ({n, items: g.necesitamos[n.id].map(it => inl(it.t, o.int)).filter(Boolean)})).filter(c => c.items.length);
  if (!cols.length && !o.edit) return '';
  return `<section class="nec">
    <div class="sec__h"><h2 class="h2">Lo que <i>necesitamos</i></h2>${o.edit ? `<button class="btn-g btn-sm" data-act="nec-edit">${ico(UI.edit)} Editar</button>` : ''}</div>
    ${cols.length ? `<div class="nec__grid">${cols.map(c => `<div class="nec__col"><span class="lbl">${c.n.n}</span><ul>${c.items.map(h => `<li>${h}</li>`).join('')}</ul></div>`).join('')}</div>`
      : '<p class="empty">Todavía no anotaste qué hace falta para grabar. Al organizar se completa solo, o tocá Editar.</p>'}
  </section>`;
}
function transRO(t){
  if (!t || t.trans === 'corte') return '<div class="trans"></div>';
  return `<div class="trans set"><span>${esc((TRm[t.trans] || TRm.corte).n)}</span></div>`;
}
/* Lo que se ve y lo que se escucha, bien separado aunque el organizador haya mezclado algo
   (sirve para los guiones viejos sin tener que organizarlos de nuevo) */
const vaDe = t => fixVA(t.video, t.audio);
// Quién habla en la escena, en orden de aparición
function quienes(e, tv){
  const out = new Map();
  tv.forEach(va => String(va.audio || '').split('\n').map(parseLine).forEach(l => {
    if ((l.k === 'dlg' || l.k === 'vo') && String(l.body).trim()) { const n = l.who || 'Voz en off'; if (!out.has(n.toLowerCase())) out.set(n.toLowerCase(), n); }
  }));
  return [...out.values()];
}
function escenaRead(g, e, i, o){
  if (o.cli) return escenaCli(g, e, i, o);
  const w = lugarOf(e);
  const tag = o.edit ? 'button' : 'div';
  const tv = e.tomas.map(vaDe), who = quienes(e, tv);
  return `<section class="esc" id="esc-${e.id}">
    <header class="esc__head">
      <div class="esc__num"><span class="lbl">Escena</span><b>${pad(i + 1)}</b></div>
      <div class="esc__titles"><h3 class="esc__t">${esc(e.titulo) || `Escena ${i + 1}`}</h3>${w ? `<div class="esc__w">${esc(w)}</div>` : ''}${who.length ? `<div class="esc__quien"><span class="lbl">Hablan</span>${who.map(n => `<span class="esc__p" style="--c:${spkC(n)}">${esc(n)}</span>`).join('')}</div>` : ''}</div>
      <div class="esc__side"><span class="esc__dur">≈ ${fmtS(escSecs(e))}</span>${o.edit ? `<button class="tbtn" data-act="esc-edit" data-esc="${e.id}" aria-label="Editar la escena">${ico(UI.edit)}</button>` : ''}</div>
    </header>
    ${e.tomas.length ? `<div class="tomas">
      <div class="tomas__head"><span class="lbl">Plano</span><span class="lbl">Lo que se ve</span><span class="lbl">Lo que se escucha</span></div>
      ${e.tomas.map((t, j) => `<${tag} class="toma"${o.edit ? ` data-act="toma-edit" data-esc="${e.id}" data-toma="${t.id}"` : ''}><div class="toma__pl">${chip(g, t, o)}<span class="toma__s${num(t.dur) ? ' mano' : ''}" title="Toma ${i + 1}.${j + 1} · ${num(t.dur) ? 'duración que pusiste vos' : 'duración estimada'}"><b class="toma__n">Toma ${i + 1}.${j + 1}</b>${num(t.dur) ? '' : '≈ '}${fmtS(tomaSecs(t))}</span></div>
        <div class="cell v"><span class="cell__k">Se ve</span>${fmtVideo(tv[j].video, o) || '<span class="dash">—</span>'}</div>
        <div class="cell a"><span class="cell__k">Se escucha</span>${fmtAudio(tv[j].audio, o) || '<span class="dash">—</span>'}</div></${tag}>${j < e.tomas.length - 1 ? transRO(t) : ''}`).join('')}
    </div>` : `<p class="empty">${o.edit ? 'Esta escena todavía no tiene tomas. Escribila en <b>Escribir</b> y tocá <b>Organizar</b>.' : '—'}</p>`}
    ${o.edit ? `<button class="add-toma" data-act="add-toma" data-esc="${e.id}">${ico(UI.plus)} Toma</button>` : ''}
    ${i < g.escenas.length - 1 && e.tomas.length && e.tomas[e.tomas.length - 1].trans !== 'corte' ? transRO(e.tomas[e.tomas.length - 1]) : ''}
  </section>`;
}
/* ---- Guion para el cliente ----
   La escena contada como un cuento: qué pasa y qué se dice, en orden. Sin planos, cámaras, letras
   ni segundos (eso queda en el guion del equipo). */
const sinPlano = s => String(s || '').replace(/^\s*plano\s+[A-Z]{1,2}\b[^:\n]*:\s*/, '').replace(/^\s*(plano|primer plano)\b[^:\n]*·[^:\n]*:\s*/i, '');
function pasosCli(e){
  if (e.tomas.length) return e.tomas.map(vaDe);
  // Escena que todavía no se organizó: sale de lo que escribiste
  return String(e.borrador || '').split(/\n\s*\n/).map(b => {
    const v = [], a = [];
    b.split('\n').forEach(l => { const d = dashLine(l), p = parseLine(d); if (['dlg', 'vo', 'q', 'tag'].includes(p.k)) a.push(d); else if (l.trim()) v.push(l); });
    return fixVA(v.join('\n'), a.join('\n'));
  });
}
/* ---- Boceto de cada escena ----
   Un dibujo simple de lo que ve la cámara en la escena, para que el cliente la entienda de un vistazo:
   dónde pasa, las cosas que importan, quién está y desde dónde mira la cámara (qué tan cerca, de perfil,
   sobre el hombro de alguien, desde arriba, quién está en foco, si se mueve). Lo arma el organizador
   (e.boceto), leyendo el guion, sus planos y la "Imagen" que escribiste, y después mira el dibujo hecho
   para ver si tiene sentido. Si no lo hay, sale de lo que dice la escena y de su primer plano.
   Siempre en el formato del video: vertical, horizontal o cuadrado. Las personas van sin color: son
   personitas, no hace falta saber quién es quién. "Igual a la escena 1" repite ese mismo dibujo. */
const FONDOS = ['plaza', 'calle', 'playa', 'campo', 'casa', 'oficina', 'cocina', 'bar', 'fiesta', 'local', 'auto', 'estudio', 'escenario'];
const COSAS = ['banco', 'mesa', 'silla', 'sillon', 'cama', 'escritorio', 'barra', 'mostrador', 'puerta', 'ventana', 'auto', 'bici', 'arbol', 'farol',
  'planta', 'tele', 'cuadro', 'lampara', 'heladera', 'estante', 'notebook', 'celular', 'copa', 'taza', 'botella', 'lata', 'plato', 'papel', 'regalo', 'caja', 'bolsa',
  'microfono', 'pelota', 'perro'];
// piso: sentado en el piso, en el cordón de la vereda, en una escalera, en el pasto o en la arena
const POSES = ['parado', 'sentado', 'piso', 'caminando', 'saludando', 'bailando', 'celular'];
// Lo que se puede pedir que NO esté: cualquier cosa, y lo que el lugar trae solo (los edificios de la calle, los árboles de la plaza…)
const BK_SIN = [...COSAS, 'edificio', 'fondo', 'gente', 'sol', 'luna', 'luces'];
// La cámara del dibujo: qué tan cerca, desde dónde y si se mueve
const BK_PLANO = {amplio: 'amplio', general: 'amplio', 'plano amplio': 'amplio', 'plano general': 'amplio', medio: 'medio', 'plano medio': 'medio',
  primer: 'primer', 'primer plano': 'primer', cerrado: 'primer', 'muy cerrado': 'primer', detalle: 'detalle', inserto: 'detalle'};
const BK_DESDE = {frente: 'frente', 'de frente': 'frente', perfil: 'perfil', 'de perfil': 'perfil', hombro: 'hombro', 'sobre el hombro': 'hombro',
  atras: 'atras', 'desde atras': 'atras', espalda: 'atras', 'de espaldas': 'atras', arriba: 'arriba', 'desde arriba': 'arriba', cenital: 'arriba'};
const BK_MUEVE = ['izq', 'der', 'acerca', 'aleja'];
// Lente ojo de pez: una cámara de timbre o de portero, una mirilla, una cámara de seguridad (en texto sin tildes)
const BK_OJO = /\b(ojos? de pez|fish ?eye|mirilla|video ?portero|portero (electrico|visor)|camaras? de seguridad|cctv)\b|\bcamara (?:como |tipo |de |del |estilo |modo |en el |en la |al |pegada al )?(?:si fuera |si fuese )?(?:un |una |el |la )?timbre\b|\btimbre (?:con|de) camara\b|\b(?:vista|pov|punto de vista|desde) (?:de |del )?(?:un |el )?timbre\b/;
const BK_OJO_NO = /\b(sin|no es|nada de) (ojo de pez|fish ?eye|lente ojo de pez)\b|\blente normal\b/;
const BK_ANCLA = ['banco', 'sillon', 'cama', 'mesa', 'escritorio', 'barra', 'mostrador'];
const BK_MANO = ['celular', 'copa', 'taza', 'botella', 'lata', 'papel', 'regalo', 'caja', 'bolsa', 'microfono', 'pelota'];
const BK_PARED = ['ventana', 'cuadro', 'tele'];
const BK_AFUERA = ['plaza', 'calle', 'playa', 'campo'];
const BK_DIM = {'16:9': [320, 180], '9:16': [180, 320], '1:1': [240, 240], '4:5': [224, 280]};
// Lo que dice la escena (ya sin tildes ni mayúsculas) → dónde pasa y qué cosas hay
const KW_FONDO = [
  [/\b(escenario|recital|concierto|show en vivo)\b/, 'escenario'],
  [/\b(en|dentro del|adentro del|arriba del) auto\b|\bmanejando\b|\bmaneja\b|\bal volante\b/, 'auto'],
  [/\b(playa|mar|costa|orilla|arena)\b/, 'playa'],
  [/\b(plaza|parque|pasto|cesped)s?\b/, 'plaza'],
  [/\b(campo|quinta|chacra|ruta)s?\b/, 'campo'],
  [/\bcocinas?\b/, 'cocina'],
  [/\b(bar|cerveceria|boliche|pub)\b/, 'bar'],
  [/\b(fiesta|cumple|cumpleanos|evento|salon|casamiento|brindis)s?\b/, 'fiesta'],
  [/\b(oficina|empresa|coworking)s?\b/, 'oficina'],
  [/\b(local|tienda|negocio|comercio|store|vidriera|showroom|sucursal|deposito|galpon|fabrica|taller)s?\b/, 'local'],
  [/\b(estudio|croma)\b|\bfondo (blanco|negro|liso)\b/, 'estudio'],
  [/\b(calle|vereda|esquina|ciudad|avenida|barrio)s?\b/, 'calle'],
  [/\b(casa|living|comedor|dormitorio|habitacion|departamento|depto)s?\b/, 'casa']
];
const KW_COSA = [
  [/\b(banco|banquito)s?\b/, 'banco'], [/\b(mesa|mesita)s?\b/, 'mesa'], [/\bsillas?\b/, 'silla'], [/\b(sillon|sillones|sofa)s?\b/, 'sillon'],
  [/\bcamas?\b/, 'cama'], [/\bescritorios?\b/, 'escritorio'], [/\bbarras?\b/, 'barra'], [/\bmostrador(es)?\b/, 'mostrador'],
  [/\b(puerta|entrada|timbre)s?\b/, 'puerta'], [/\bventanas?\b/, 'ventana'], [/\b(auto|coche|camioneta)s?\b/, 'auto'], [/\b(bici|bicicleta)s?\b/, 'bici'],
  [/\b(arbol|arboles)\b/, 'arbol'], [/\bfarol(es)?\b/, 'farol'], [/\b(planta|maceta)s?\b/, 'planta'], [/\b(tele|televisor|tv)\b/, 'tele'],
  [/\bcuadros?\b/, 'cuadro'], [/\b(lampara|velador)(s|es)?\b/, 'lampara'], [/\bheladeras?\b/, 'heladera'], [/\b(estante|estanteria|gondola|biblioteca)s?\b/, 'estante'],
  [/\b(notebook|computadora|laptop|compu)s?\b/, 'notebook'], [/\b(celular|telefono|cel|whatsapp)(es|s)?\b/, 'celular'],
  [/\b(lata|latita)s?\b/, 'lata'],   // "una lata de gaseosa" es una lata, no una botella
  [/(?<!\blatas? de )\b(copa|vaso|trago|cerveza|fernet|vino|brindis|brindan|brindando|champagne|champan)s?\b/, 'copa'], [/\b(taza|mate|cafe|cafecito)s?\b/, 'taza'],
  [/(?<!\blatas? de )\b(botella|gaseosa)s?\b/, 'botella'], [/\b(pelota|pelotita|balon)s?\b/, 'pelota'], [/\b(perr[oa]|perrit[oa]|cachorr[oa]|mascota)s?\b/, 'perro'],
  [/\b(plato|comida|factura|torta|pizza|bandeja|medialuna|empanada|merienda|desayuno|almuerzo)s?\b/, 'plato'],
  [/\b(invitacion|carta|papel|hoja|tarjeta|libreta|folleto|cuaderno|libro|revista|diario|menu)(es|s)?\b/, 'papel'], [/\b(regalo|paquete)s?\b/, 'regalo'],
  [/\b(caja|producto|unboxing|envio|encomienda)s?\b/, 'caja'], [/\bbolsas?\b/, 'bolsa'], [/\bmicrofonos?\b/, 'microfono']
];

const bkUno = (v, m) => m[kNom(str(v))] || '';
function limpiaBoceto(x){
  if (!x || typeof x !== 'object') return null;
  const fondo = FONDOS.includes(kNom(x.fondo)) ? kNom(x.fondo) : '';
  const sin = [...new Set((Array.isArray(x.sin) ? x.sin : []).map(c => (bkSinUno(kNom(c)) || {}).k).filter(Boolean))];
  const cosas = [...new Set((Array.isArray(x.cosas) ? x.cosas : []).map(kNom).filter(c => COSAS.includes(c) && !sin.includes(c)))].slice(0, 5);
  const gente = (Array.isArray(x.gente) ? x.gente : []).filter(p => p && typeof p === 'object').map(p => {
    const q = {n: cap(str(p.nombre != null ? p.nombre : p.n)).slice(0, 40), pose: POSES.includes(kNom(p.pose)) ? kNom(p.pose) : 'parado'};
    if (/^(nene|nena|nino|nina|chico|chica|chiquito|chiquita|bebe|infantil|menor|hijo|hija|kid|child)$/.test(kNom(p.edad))) q.edad = 'nene';
    const tt = normTxt(p.tiene || p.it), t = BK_MANO.includes(tt) ? tt : (KW_COSA.find(([re, c]) => BK_MANO.includes(c) && re.test(tt)) || [])[1];
    if (t) q.tiene = t;   // "lata", "una lata de gaseosa"…
    return q;
  }).slice(0, 6);
  const extras = sin.includes('gente') ? 0 : Math.max(0, Math.min(6, Math.round(num(x.extras)) || 0));
  if (!(fondo || cosas.length || gente.length || extras)) return null;
  const quien = v => {
    const k = kNom(str(v)); if (!k) return '';
    const p = gente.find(q => kNom(q.n) === k) || gente.find(q => q.n && kNom(q.n).split(' ')[0] === k.split(' ')[0]);
    return p ? p.n : '';
  };
  const b = {fondo: sin.includes('fondo') ? '' : fondo, cosas, sin, gente, extras, plano: bkUno(x.plano, BK_PLANO) || 'amplio', desde: bkUno(x.desde, BK_DESDE) || 'frente',
    adelante: quien(x.adelante), foco: quien(x.foco), detalle: COSAS.includes(kNom(x.detalle)) ? kNom(x.detalle) : '',
    mueve: BK_MUEVE.includes(kNom(x.mueve)) ? kNom(x.mueve) : '', lente: /^(ojo|ojo de pez|fisheye|fish eye|timbre|mirilla)$/.test(kNom(x.lente)) ? 'ojo' : ''};
  if (b.foco === b.adelante) b.foco = '';
  if (gente.length < 2) b.adelante = '';
  return b;
}
// "Igual a la escena 1", "misma imagen que la escena 2", "como la 3" → el número de esa escena
function igualNum(txt){
  const t = normTxt(txt); if (!t) return 0;
  const m = t.match(/\b(?:igual|mism[oa]s?|idem|identic[oa]|como)\b[^.]{0,30}?\bescena (\d{1,2})\b/) || t.match(/\b(?:igual|mism[oa])\b (?:a|que) (?:la )?(\d{1,2})\b/);
  return m ? +m[1] : 0;
}
// Lo mismo, dicho en el texto de la escena ("Igual a la escena 1"). "Misma cámara que la escena 1" habla de la cámara, no del dibujo
function igualEnTexto(e){
  for (const l of [e.titulo, ...String(e.borrador || '').split('\n')]) {
    if (['dlg', 'vo', 'q'].includes(parseLine(l).k)) continue;
    const n = igualNum(l);
    if (n && !/\b(camara|plano|encuadre|toma|angulo|lente|luz|lugar|fondo|ropa|vestuario|musica|audio|voz)\b/.test(normTxt(l))) return n;
  }
  return 0;
}
// Si la "Imagen" de la escena pide la de otra, queda unida a esa escena (aunque después las muevas)
function igualDeImagen(g, e){
  const k = igualNum(e.imagen), r = k && g.escenas[k - 1];
  if (r && r !== e) { e.bkIgual = r.id; e.bkIgualTxt = 1; }
  else if (e.bkIgualTxt) { delete e.bkIgual; delete e.bkIgualTxt; }
}
// Quién se ve en la escena: los que hablan (no las voces en off) y los que aparecen en lo que se ve
function genteDe(e, tv){
  const out = new Map();
  const add = n => { n = String(n || '').trim(); const k = kNom(n); if (k && !out.has(k) && !/^(voz en off|pregunta|vo|off)$/.test(k)) out.set(k, n); };
  tv.forEach(va => String(va.audio || '').split('\n').forEach(l => { const p = parseLine(l); if (p.k === 'dlg' && p.who) add(p.who); }));
  if (CAST_RE) (tv.map(va => va.video).join('\n').match(new RegExp(CAST_RE.source, 'giu')) || []).forEach(add);
  return [...out.values()];
}
// La cámara, cuando el organizador no la dijo: el primer plano que se graba de la escena, su nombre y lo que escribiste
function camAuto(g, e, nombres){
  const tk = e.tomas.find(t => seGraba(byId(g.planos, t.plano))), p = tk ? byId(g.planos, tk.plano) : null;
  const txt = normTxt([e.imagen, e.titulo, camEscena(e), p ? p.det : '', tk ? tk.video : ''].join('\n'));
  const enc = (p && p.enc) || pick(KW.enc, [e.titulo, camEscena(e)].join('\n'));
  let plano = {gpg: 'amplio', pg: 'amplio', pm: 'medio', sh: 'medio', pov: 'medio', pp: 'primer', ppp: 'primer', det: 'detalle'}[enc] || 'amplio';
  if (/\bclose ?up de (una|la|el|las|los|un) (mano|manos|celular|telefono|producto|bolsa|caja|taza|plato)\b/.test(txt)) plano = 'detalle';
  const ang = (p && p.ang) || pick(KW.ang, txt);
  const desde = ang === 'cenital' || /\b(cenital|desde arriba|vista de arriba)\b/.test(txt) ? 'arriba'
    : enc === 'sh' || /\bhombros?\b/.test(txt) ? 'hombro' : /\bperfil\b/.test(txt) ? 'perfil'
    : /\b(de espaldas|desde atras|por detras|de atras)\b/.test(txt) ? 'atras' : 'frente';
  const {adelante, foco} = bkQuien(txt, nombres);
  const mov = p ? p.mov : '';
  const mueve = mov === 'zoom' ? 'acerca' : bkMueveDe(txt) || (['trav', 'seg', 'paneo', 'orbital'].includes(mov) || /\ben movimiento\b/.test(txt) ? 'der' : '');
  return {plano, desde, adelante: adelante !== foco ? adelante : '', foco, detalle: '', mueve, lente: BK_OJO.test(txt) && !BK_OJO_NO.test(txt) ? 'ojo' : ''};
}
// Quién queda adelante (de perfil, de espaldas o desenfocado, cerca de la cámara) y quién está en foco
function bkQuien(txt, nombres){
  let adelante = '', foco = '';
  nombres.forEach(n => {
    const q = reEsc(normTxt(n)); if (!q) return;
    if (!adelante && new RegExp(`\\b(perfil|hombros?|espaldas?|nuca) de(l| la)? ${q}\\b|\\bdesenfoc\\w*( a| al| de| del)?( la| el)? ${q}\\b|\\b${q} (desenfocad\\w*|fuera de foco|de espaldas)\\b`).test(txt)) adelante = n;
    if (!foco && new RegExp(`(^| )(foco|enfoque|enfocad\\w*|enfoca|enfocamos)( en| a| sobre)?( la| el)? ${q}\\b|\\b${q} (en foco|enfocad\\w*)\\b`).test(txt)) foco = n;
  });
  return {adelante, foco};
}
// Si la cámara se mueve. "Anita se acerca a la cámara" es ella la que se mueve: la cámara se acerca solo si lo dice
function bkMueveDe(t){
  return /\b(camara (\w+ )?se acerca|acercamiento|zoom in|push in)\b/.test(t) ? 'acerca' : /\b(camara (\w+ )?se aleja|alejamiento|zoom out)\b/.test(t) ? 'aleja'
    : /\b(camara|paneo|se mueve|movimiento) (\w+ ){0,3}hacia la izquierda\b/.test(t) ? 'izq'
    : /\b(camara en movimiento|travell?ing|seguimiento|la camara (se mueve|acompana|sigue))\b/.test(t) ? 'der' : '';
}
/* ---- Lo que dice la "Imagen", palabra por palabra ---- */
// Lo que se pide que NO esté: "sin sillas y sin edificios", "sin sillas ni árboles", "que no se vean autos"
const BK_SIN_OTRO = [[/^(edificios?|casas|construcciones|ciudad|negocios|vidrieras|edificacion\w*)\b/, 'edificio'], [/^(arboles?|arbustos?|vegetacion)\b/, 'arbol'],
  [/^(fondo|decorado|escenografia|nada atras)\b/, 'fondo'], [/^(gente|personas|extras|nadie mas|publico|transeuntes|otras personas|mas gente)\b/, 'gente'],
  [/^sol\b/, 'sol'], [/^(luna|estrellas)\b/, 'luna'], [/^(luces|lucecitas|guirnaldas|banderines|adornos)\b/, 'luces']];
// Una palabra (con su artículo) → qué es, y cuántas letras ocupa
function bkSinUno(p){
  p = String(p || '');
  const a = p.match(/^\s*(?:(?:sin|ni|nada de|las?|los?|el|unas?|unos|ningun[ao]?|mas|tampoco)\s+)*/)[0].length, k = p.slice(a);
  for (const [re, v] of BK_SIN_OTRO) { const m = k.match(re); if (m) return {k: v, len: a + m[0].length}; }
  for (const [re, v] of KW_COSA) { const m = k.match(re); if (m && m.index === 0) return {k: v, len: a + m[0].length}; }
  const w = k.match(/^[a-z]+/);
  return w && BK_SIN.includes(w[0]) ? {k: w[0], len: a + w[0].length} : null;
}
const BK_NO = /\b(?:sin|nada de|que no (?:haya|hay|se vea|se vean|aparezca|aparezcan|tenga)|no (?:hay|haya|quiero|pongas|pongan|dibujes|dibujen|muestres|aparece|aparecen|se ven?|van?|lleva))\s+([^.;:()!?¿¡]+)/g;
// t: el texto en minúscula y sin tildes, con la puntuación. Devuelve lo que no va y el texto sin esas palabras
function bkSinDe(t){
  const sin = new Set(), r = t.split(''), re = new RegExp(BK_NO.source, 'g');
  let m;
  while ((m = re.exec(t))) {
    const ini = m.index + m[0].length - m[1].length, seg = m[1], partes = [], sep = /\s*,\s*|\s+(?:y|e|ni|o|tampoco)\s+/g;
    re.lastIndex = ini;   // el próximo "sin" de la misma frase también se busca
    let a = 0, s, alguna = false;
    while ((s = sep.exec(seg))) { partes.push([a, s.index]); a = s.index + s[0].length; }
    partes.push([a, seg.length]);
    for (const [x, y] of partes) {
      const u = bkSinUno(seg.slice(x, y)); if (!u) break;
      sin.add(u.k); alguna = true;
      for (let i = ini + x; i < ini + x + u.len; i++) r[i] = ' ';
      if (seg.slice(x + u.len, y).trim()) break;   // sigue otra cosa ("sin sillas en la vereda"): ahí termina lo que no va
    }
    if (alguna) for (let i = m.index; i < ini; i++) r[i] = ' ';
  }
  return {sin: [...sin], resto: r.join('')};
}
// "Sin imagen", "pantalla en negro", "solo el logo": la escena no lleva dibujo (queda el cuadro en blanco)
const BK_NADA_IMG = /\b(sin (imagen|imagenes|dibujo|boceto|foto)|no (lleva|va|tiene|hace falta|necesita|hay) (imagen|dibujo|boceto)|(imagen|dibujo|cuadro|pantalla) (vaci[oa]|en blanco)|en blanco(?! y negro)|pantalla (en |toda |completamente )?negr[ao]|negro (total|entero|con (un |el |la )?(texto|letras|titulo|logo|frase|leyenda))|placa( negra| de texto| final| con (el )?(texto|logo))?|solo (texto|letras|el logo|un logo|el titulo|una frase|grafica)|fundido a negro)\b|^(nada|ninguna|ninguno|vacio|vacia|negro|ninguna imagen|no|en negro|blur|desenfocado|logo|solo logo)$/;
const BK_NADA_ESC = /\b(pantalla (en |toda )?negr[ao]|negro con (texto|letras|titulo|logo|frase)|placa (negra|de texto|final|de cierre|con (el )?(texto|logo))|cierre con (el )?logo|solo (texto|el logo)|fondo negro con (texto|letras|titulo|logo))\b/;
const BK_NADA_VID = /^(?:(?:aparece|aparecen|se lee|se leen|sobreimpres\w*|en pantalla)\b.*\b(?:texto|titulo|logo|frase|leyenda|placa|zocalo|cartel|grafica|letras)\b|(?:texto|titulo|logo|placa|zocalo|cartel|grafica|letras|fundido a negro|pantalla negra)\b)/;
function bkNadaPropia(g, e){
  const img = normTxt(e.imagen);
  if (img) return BK_NADA_IMG.test(img);   // lo que escribiste en la Imagen manda
  if (e.bkNada) return true;
  if (e.tomas.length && e.tomas.every(t => { const p = byId(g.planos, t.plano); return p && NO_SE_GRABA.includes(p.enc); })) return true;   // gráfica o archivo
  if (BK_NADA_ESC.test(normTxt([e.titulo, camEscena(e)].join('\n')))) return true;
  // Solo un texto o un logo en pantalla, sin nadie y sin ningún lugar
  const tv = e.tomas.length ? e.tomas.map(vaDe) : pasosCli(e), vid = tv.map(x => x.video).join('\n');
  const l1 = normTxt(vid.split('\n').find(l => l.trim()) || ''), todo = normTxt(vid);
  return !!l1 && BK_NADA_VID.test(l1) && !genteDe(e, tv).length && !pick(KW_FONDO, todo) && !bkGrupo(todo).length;
}
function bkNada(g, e){
  if (BK_NADA_IMG.test(normTxt(e.imagen))) return true;
  const r = bkRef(g, e);
  return bkNadaPropia(g, r);
}
// Nenes y grandes: "dos nenes", "una mamá y su hijo", "un chico de 8 años", "una familia"
const BK_W_NENE = 'nen[ea]s?|nin[oa]s?|chiquit[oa]s?|chiquilin(?:es)?|bebes?|hij[oa]s?|niet[oa]s?|criaturas?|pibit[oa]s?|nenit[oa]s?|infantes?|chic[oa]s? de (?:[1-9]|1[0-2]) anos';
const BK_W_GRANDE = 'personas?|hombres?|mujer(?:es)?|senor(?:a|as|es)?|chic[oa]s?|jovenes|joven|chabon(?:es)?|pib[ea]s?|amig[oa]s?|novi[oa]s?|mamas?|papas?|madres?|padres?|abuel[oa]s?|vecin[oa]s?|client[ea]s?|cadetes?|moz[oa]s?|actor(?:es)?|actriz|actrices|adult[oa]s?|emplead[oa]s?|vendedor(?:a|es|as)?|cociner[oa]s?|chefs?|doctor(?:a|es|as)?|profes?|profesor(?:a|es|as)?|tipos?|minas?|adolescentes?|companer[oa]s?|invitad[oa]s?|duen[oa]s?|recepcionistas?|modelos?|deportistas?|jugador(?:a|es|as)?|trabajador(?:a|es|as)?|herman[oa]s?|primos?|primas?|tios?|tias?|esposos?|esposas?|marido|turistas?|alumn[oa]s?|estudiantes?|socios?|socias?';
const BK_DET = {un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, su: 1, sus: 2, unos: 2, unas: 2, varios: 3, varias: 3, ambos: 2, ambas: 2,
  el: 1, la: 1, los: 2, las: 2, al: 1, del: 1, otro: 1, otra: 1, otros: 2, otras: 2, mi: 1, mis: 2};
const BK_NUMW = {dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6};
const BK_GRUPO_RE = new RegExp(`\\b(un|una|uno|dos|tres|cuatro|cinco|seis|[1-6]|su|sus|unos|unas|varios|varias|ambos|ambas|el|la|los|las|al|del|otro|otra|otros|otras|mi|mis)\\s+`
  + `(?:(dos|tres|cuatro|cinco|seis|[2-6])\\s+)?(?:(?!(?:y|e|o|con|de|en|que|a)\\b)[a-z]+\\s+)?(?:(${BK_W_NENE})|(${BK_W_GRANDE}))\\b`, 'g');
// t: texto normalizado (normTxt). Devuelve [{edad}] con una entrada por persona (hasta 5), o [] si no dice cuántos son
function bkGrupo(t){
  t = String(t || '').replace(/\b(?:una|la|su) familia\b/g, 'dos adultos y dos nenes').replace(/\b(?:una|la) pareja( de)?\b/g, 'dos personas')
    .replace(/\b(?:un|el) grupo de\b/g, 'tres').replace(/\b(los|las) (dos|tres|cuatro|cinco)\b/g, '$2');
  const out = [], vistos = new Set();
  let m; BK_GRUPO_RE.lastIndex = 0;
  while ((m = BK_GRUPO_RE.exec(t))) {
    const nene = !!m[3], palabra = (m[3] || m[4]).replace(/(es|s)$/, '');
    const def = ['el', 'la', 'los', 'las', 'al', 'del'].includes(m[1]);
    // "la mamá" ya contada como "una mamá"; "el nene" ya contado como "su hijo"; "los chicos" = los que ya nombró
    if (def && (vistos.has(palabra) || nene && out.some(x => x.edad) || /^(chic|pib|joven)/.test(palabra) && out.length)) continue;
    vistos.add(palabra);
    const k = m[2] ? (BK_NUMW[m[2]] || +m[2]) : BK_DET[m[1]] || +m[1] || 1;
    for (let i = 0; i < k && out.length < 5; i++) out.push(nene ? {edad: 'nene'} : {});
  }
  if (!out.length) {   // sin artículo: "Nenes jugando", "Amigos brindando"
    const mn = t.match(new RegExp(`\\b(nenes|nenas|ninos|ninas|chiquitos|chiquitas|hijos|nietos|criaturas)\\b`)), mg = t.match(/\b(personas|amigos|amigas|chicos|chicas|hombres|mujeres|pibes|jovenes|adultos)\b/);
    if (mn) out.push({edad: 'nene'}, {edad: 'nene'});
    else if (mg) out.push({}, {});
  }
  return out;
}
// Si alguien con nombre es un nene: "Tomi, el nene", "su hijo Tomi", "Tomi (8 años)"
const BK_NENE1 = 'nene|nena|nino|nina|chiquito|chiquita|bebe|hijo|hija|nieto|nieta|nenito|nenita|pibito|pibita|hijito|hijita';
function bkEsNene(n, t){
  const q = reEsc(normTxt(n)); if (!q) return false;
  return new RegExp(`\\b${q} (?:es |era |tiene |como |que es )?(?:un |una |el |la |su |mi )?(?:${BK_NENE1}|de (?:[1-9]|1[0-2]) anos|(?:[1-9]|1[0-2]) anos)\\b|\\b(?:${BK_NENE1}) ${q}\\b`).test(t);
}
// Cómo está la gente: parada, sentada (en una silla) o sentada en el piso, caminando…
const BK_PISO = /\b(?:sentad[oa]s?|se sientan?|sentandose|tirad[oa]s?|echad[oa]s?)\b(?: [a-z]+){0,4}? (?:en|sobre) (?:el |la |los |las |un |una )?(?:[a-z]+ )?(?:piso|suelo|vereda|cordon|pasto|cesped|arena|escalon\w*|escaleras?|alfombra|tierra|playa|muelle|calle)\b|\ben (?:el|la) (?:piso|suelo|cordon|vereda|pasto|arena) sentad/;
function bkPoseDe(t){
  return BK_PISO.test(t) ? 'piso' : /\b(sentad[oa]s?|se sientan?|sentandose)\b/.test(t) ? 'sentado'
    : /\bbaila\w*/.test(t) ? 'bailando' : /\b(camina\w*|pasea\w*|corre|corren|corriendo)\b/.test(t) ? 'caminando'
    : /\bsaluda\w*/.test(t) ? 'saludando' : /\b(mirando|mira|miran|usando|usa|usan|chequea\w*) (el |su |sus |los )?celular/.test(t) ? 'celular'
    : /\bparad[oa]s?\b/.test(t) ? 'parado' : '';
}
// Lo que dice el texto de una persona: desde su nombre hasta el punto o hasta el nombre de otra
function bkDeQuien(t, n, nombres){
  const k = kNom(n), i = t.search(new RegExp(`\\b${reEsc(k)}\\b`)); if (i < 0) return '';
  let f = t.slice(i + k.length).search(/[.;\n]/); f = f < 0 ? t.length : i + k.length + f;
  nombres.forEach(o => { if (o === n) return; const j = t.slice(i + k.length, f).search(new RegExp(`\\b${reEsc(kNom(o))}\\b`)); if (j >= 0) f = Math.min(f, i + k.length + j); });
  return normTxt(t.slice(i, f));
}
// De quién es una cosa cuando no hay nombres: lo último que dice antes de la cosa ("el nene con una pelota") → 'nene' o 'grande'
function bkEdadDe(t, c){
  const re = (KW_COSA.find(x => x[1] === c) || [])[0]; if (!re) return '';
  const m = new RegExp(re.source).exec(t); if (!m) return '';
  const antes = t.slice(0, m.index).split(/[,.;\n]| y | e /).pop();
  const ws = [...antes.matchAll(new RegExp(`\\b(?:(${BK_W_NENE})|(${BK_W_GRANDE}))\\b`, 'g'))].pop();
  return !ws ? '' : ws[1] ? 'nene' : 'grande';
}
// Qué tiene cada uno en la mano. "Dos nenes con una lata en la mano": cada uno tiene una
const BK_TIENE = /\b(?:con|tiene|tienen|toma|toman|tomando|sostiene|sostienen|sosteniendo|agarra|agarran|agarrando|lleva|llevan|llevando|muestra|muestran|mostrando|levanta|levantan|levantando|abre|abren|abriendo|come|comen|comiendo|usa|usan)\s+(?:un |una |su |sus |el |la |los |las |unas |unos |dos |tres )?(?:[a-z]+ )?([a-z]+)/g;
function bkItemDe(t){
  const out = []; let m; BK_TIENE.lastIndex = 0;
  while ((m = BK_TIENE.exec(t))) {
    for (const w of [m[0].split(' ').slice(-2)[0], m[1]]) {
      // "con dos latas" o "toman gaseosa" (lo hacen todos): una para cada uno
      const c = pick(KW_COSA, w); if (c && BK_MANO.includes(c)) { out.push({c, plural: /s$/.test(w) || /^[a-z]+(an|en)\b/.test(m[0])}); break; }
    }
  }
  if (/\b(brinda|brindan|brindando|brindis)\b/.test(t) && !out.some(x => x.c === 'copa')) out.push({c: 'copa', plural: true});
  return out;
}
/* Lo que escribiste manda. Si la "Imagen" dice la cámara (qué tan cerca, desde dónde, si se mueve), el lugar,
   cuántos son (nenes o grandes), cómo están, qué tienen en la mano, lo que NO tiene que estar ("sin sillas")
   o quién queda adelante, el dibujo lo respeta siempre, aunque el organizador haya entendido otra cosa; y se
   ve al instante, sin organizar de nuevo. El ojo de pez vale también si lo dice el nombre de la escena o su plano. */
function bkPide(g, e, b){
  const o = {}, raw = kNom(e.imagen), {sin, resto} = bkSinDe(raw), img = normTxt(resto);
  const det = e.tomas.map(t => { const p = byId(g.planos, t.plano); return p ? p.det : ''; }).join('\n');
  const todo = normTxt([e.imagen, e.titulo, camEscena(e), det].join('\n'));
  if (BK_OJO.test(todo) && !BK_OJO_NO.test(normTxt(e.imagen))) o.lente = 'ojo';
  else if (BK_OJO_NO.test(normTxt(e.imagen))) o.lente = '';
  if (!img && !sin.length) return o;
  const plano = /\b(detalle|inserto|macro)\b/.test(img) ? 'detalle'
    : /\b(primer plano|primerisimo|close ?up|muy cerca|bien cerca|pegad[oa] a la camara)\b/.test(img) ? 'primer'
    : /\b(plano medio|de la cintura)\b/.test(img) ? 'medio'
    : /\b(plano (amplio|general|abierto|entero)|cuerpo entero|de lejos)\b/.test(img) ? 'amplio' : '';
  if (plano) o.plano = plano;
  const desde = /\b(cenital|desde arriba|vista de arriba|vista aerea|desde el techo)\b/.test(img) ? 'arriba'
    : /\bhombros?\b/.test(img) ? 'hombro' : /\bperfil(es)?\b/.test(img) ? 'perfil'
    : /\b(de espaldas?|desde atras|por detras|de atras)\b/.test(img) ? 'atras'
    : /\b(de frente|a camara|mirando a (la )?camara)\b/.test(img) ? 'frente' : '';
  if (desde) o.desde = desde;
  const mueve = bkMueveDe(img);
  if (mueve) o.mueve = mueve; else if (/\b(camara (fija|quieta)|en tripode|sin movimiento)\b/.test(img)) o.mueve = '';
  const fondo = pick(KW_FONDO, img); if (fondo) o.fondo = fondo;
  const noVa = [...new Set([...(b.sin || []), ...sin])];
  if (sin.length) o.sin = noVa;
  // La gente: cuántos son y si son nenes o grandes
  let gente = b.gente.map(p => Object.assign({}, p));
  const grupo = bkGrupo(img);
  // Lo que pide la Imagen manda: si nombra a algunos personajes, van esos; si describe gente sin nombrar a nadie
  // ("dos nenes sentados"), van esos y no los personajes del texto
  const dice = n => new RegExp(`\\b${normTxt(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(img);
  const nombrados = gente.filter(p => p.n && dice(p.n));
  if (nombrados.length) gente = gente.filter(p => !p.n || dice(p.n));
  else if (grupo.length) gente = gente.filter(p => !p.n);
  const nombres = gente.map(p => p.n).filter(Boolean);
  if (grupo.length && !nombres.length) gente = grupo.map((x, i) => Object.assign({n: '', pose: (gente[i] || b.gente[i] || b.gente[0] || {}).pose || 'parado'}, x));
  else if (nombres.length) {
    gente.forEach(p => { if (p.n && bkEsNene(p.n, img)) p.edad = 'nene'; });
    const nenes = grupo.filter(x => x.edad).length;   // "Anita con su hijo": el hijo, sin nombre
    if (nenes && !gente.some(p => p.edad)) for (let i = 0; i < nenes && gente.length < 5; i++) gente.push({n: '', pose: 'parado', edad: 'nene'});
  }
  // "Sobre el hombro del papá" (sin nombres): el papá queda adelante, de espaldas y desenfocado; el otro, en foco
  const mh = !nombres.length && gente.length > 1 && img.match(/\b(?:hombros?|perfil|espaldas?|nuca) (?:del|de la|de los|de las|de un|de una|de) ([a-z]+)/);
  if (mh) {
    const nene = new RegExp(`^(?:${BK_W_NENE})$`).test(mh[1]), grande = new RegExp(`^(?:${BK_W_GRANDE})$`).test(mh[1]);
    const i = nene || grande ? gente.findIndex(p => !!p.edad === nene) : -1;
    if (i >= 0 && i !== 1) { const [x] = gente.splice(i, 1); gente.splice(1, 0, x); }
  }
  // Cómo están: lo que dice de cada uno, o de todos
  const pg = bkPoseDe(img);
  gente.forEach((p, i) => {
    const pp = p.n ? bkPoseDe(bkDeQuien(resto, p.n, nombres)) : '';
    if (pp) p.pose = pp;
    else if (pg && (pg !== 'saludando' || i === 0)) p.pose = pg;   // saluda uno solo
  });
  // Qué tienen en la mano: lo que dice de cada uno, y lo que dice de todos
  const libres = bkItemDe(img), todos = /\b(cada uno|cada una|los dos|las dos|ambos|ambas|todos|todas|en (la|las|sus) manos?)\b/.test(img);
  nombres.forEach(n => {
    const it = bkItemDe(bkDeQuien(resto, n, nombres))[0], p = gente.find(x => x.n === n);
    if (!it || !p) return;
    p.tiene = it.c;
    const k = libres.findIndex(x => x.c === it.c); if (k >= 0) libres.splice(k, 1);
  });
  libres.forEach(({c, plural}) => {
    let sueltos = gente.filter(p => !p.tiene && p.pose !== 'celular' && !['bailando', 'saludando'].includes(p.pose));
    // "La mamá y su hijo, el nene con una pelota": la pelota es del nene
    const de = bkEdadDe(img, c), suyos = de ? sueltos.filter(p => !!p.edad === (de === 'nene')) : [];
    if (suyos.length) sueltos = suyos;
    if (todos || plural) sueltos.forEach(p => { p.tiene = c; });
    else if (sueltos[0] && !gente.some(p => p.tiene === c)) sueltos[0].tiene = c;
  });
  o.gente = gente;
  // Las cosas que nombrás van primero; lo que pediste que no esté, no va
  const cosasImg = KW_COSA.filter(([re]) => re.test(img)).map(([, c]) => c);
  const enPiso = gente.some(p => p.pose === 'piso') && !cosasImg.includes('silla');   // sentados en el piso: la silla que había puesto el organizador sobra
  // Si la Imagen cambió a la gente, lo que tenían en la mano los personajes del texto ya no va
  const deOtros = c => !nombrados.length && grupo.length && BK_MANO.includes(c) && !cosasImg.includes(c);
  o.cosas = [...new Set([...cosasImg, ...b.cosas])].filter(c => !noVa.includes(c) && !(enPiso && c === 'silla') && !deOtros(c)).slice(0, 5);
  if (/\b(mucha gente|gente (de fondo|atras|pasando|alrededor)|lleno de gente|publico|multitud)\b/.test(img)) o.extras = 3;
  ['adelante', 'foco'].forEach(k => { if (b[k] && !gente.some(p => p.n === b[k])) o[k] = ''; });   // ya no está en el dibujo
  const q = bkQuien(img, gente.map(x => x.n).filter(Boolean));
  if (q.adelante) o.adelante = q.adelante;
  if (q.foco) o.foco = q.foco;
  return o;
}
// Los nenes del guion, aunque el organizador no lo haya dicho: "Tomi, el nene", "su hijo Tomi", "Tomi (8 años)",
// o "dos nenes" en lo que pasa. Vale para los guiones de antes, sin organizar de nuevo.
function bkEdades(g, e, b){
  const tv = e.tomas.length ? e.tomas.map(vaDe) : pasosCli(e);
  const ctx = normTxt([e.imagen, e.borrador, e.titulo, ...tv.map(x => x.video), ...((g.necesitamos || {}).personas || []).map(it => it.t)].join('\n'));
  b.gente.forEach(p => { if (p.n && !p.edad && bkEsNene(p.n, ctx)) p.edad = 'nene'; });
  const anon = b.gente.filter(p => !p.n);
  if (anon.length && !anon.some(p => p.edad)) {
    const gr = bkGrupo(normTxt([e.imagen, ...tv.map(x => x.video)].join('\n')));
    if (gr.length === anon.length) anon.forEach((p, i) => { if (gr[i].edad) p.edad = 'nene'; });
    else if (gr.length && gr.every(x => x.edad)) anon.forEach(p => { p.edad = 'nene'; });
  }
  return b;
}
// Con ojo de pez (cámara de timbre), alguien solo queda pegado a la cámara: de la cintura para arriba
const bkOjoCerca = (b, img) => b.lente === 'ojo' && b.plano === 'amplio' && b.gente.length === 1
  && !/\b(plano (amplio|general|abierto|entero)|cuerpo entero|de lejos)\b/.test(img) ? Object.assign(b, {plano: 'medio'}) : b;
function bocetoAuto(g, e){
  const tv = e.tomas.length ? e.tomas.map(vaDe) : pasosCli(e);
  const vid = tv.map(x => x.video).join('\n'), img = normTxt(bkSinDe(kNom(e.imagen)).resto), v = normTxt(vid) + ' ' + img;
  const t = normTxt([e.lugar, e.titulo, vid].join('\n'));
  let fondo = pick(KW_FONDO, img) || pick(KW_FONDO, t) || (e.ie === 'EXT' ? 'calle' : e.ie === 'INT' ? 'casa' : '');
  if (!pick(KW_FONDO, img) && e.ie === 'EXT' && !BK_AFUERA.includes(fondo) && !['escenario', 'auto'].includes(fondo)) fondo = 'calle';   // afuera de una casa: la vereda
  // Si tu Imagen dice dónde pasa, las cosas salen de la Imagen y de lo que pasa (no del lugar escrito arriba)
  const cosas = [...new Set(KW_COSA.filter(([re]) => re.test(img + ' ' + (pick(KW_FONDO, img) ? normTxt(vid) : t))).map(([, c]) => c))].filter(c => !(fondo === 'auto' && c === 'auto')).slice(0, 5);
  const nombres = genteDe(e, tv);
  // Sin nombres: "dos nenes sentados…", "una mamá y su hijo" (en la Imagen, o en lo que pasa)
  const grupo = nombres.length ? [] : bkGrupo(img).length ? bkGrupo(img) : bkGrupo(normTxt(vid));
  const pose = bkPoseDe(v) || 'parado';
  const gente = (nombres.length ? nombres.map(n => ({n})) : grupo.map(x => Object.assign({n: ''}, x))).slice(0, 5)
    .map((p, i) => Object.assign(p, {pose: pose === 'saludando' && i > 0 ? 'parado' : pose}));
  const extras = /\b(gente|invitad\w*|publico|multitud|clientes|equipo|integrantes|empleados)\b/.test(v) || !gente.length && /\b(amigos|grupo|familia)\b/.test(v) ? 3 : Math.min(4, Math.max(0, nombres.length - 5));
  if (!(fondo || cosas.length || gente.length || extras)) return null;
  return Object.assign({fondo, cosas, gente, extras}, camAuto(g, e, nombres));
}
// Lo que falta se completa: si la cámara está al lado de alguien, ese queda adelante y desenfocado, y el otro en foco
function bkListo(b){
  b = Object.assign({plano: 'amplio', desde: 'frente', adelante: '', foco: '', detalle: '', mueve: ''}, b);
  const G = b.gente;
  if (G.length >= 2 && !b.adelante && (b.desde === 'hombro' || b.desde === 'perfil' && b.plano !== 'amplio')) {
    const x = b.foco ? G.find(p => p.n !== b.foco) : G[1]; b.adelante = x ? x.n : '';
  }
  if (b.adelante && !b.foco) { const f = G.find(p => p.n !== b.adelante); b.foco = f ? f.n : ''; }
  return b;
}

/* El dibujo: trazos simples, como un boceto a mano. Todo se mide con P, el alto de una persona. */
const r1 = n => Math.round(n * 10) / 10;
const bkL = (...ps) => 'M' + ps.map(p => r1(p[0]) + ' ' + r1(p[1])).join('L');
const bkR = (x, y, w, h) => `M${r1(x)} ${r1(y)}h${r1(w)}v${r1(h)}h${r1(-w)}z`;
const bkC = (x, y, r) => `M${r1(x - r)} ${r1(y)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(2 * r)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-2 * r)} 0z`;
const bkRR = (x, y, w, h, r) => `M${r1(x + r)} ${r1(y)}H${r1(x + w - r)}Q${r1(x + w)} ${r1(y)} ${r1(x + w)} ${r1(y + r)}V${r1(y + h - r)}Q${r1(x + w)} ${r1(y + h)} ${r1(x + w - r)} ${r1(y + h)}H${r1(x + r)}Q${r1(x)} ${r1(y + h)} ${r1(x)} ${r1(y + h - r)}V${r1(y + r)}Q${r1(x)} ${r1(y)} ${r1(x + r)} ${r1(y)}Z`;
const bkLn = d => d ? `<path d="${d}"/>` : '';
const bkKn = d => d ? `<path class="k" d="${d}"/>` : '';   // tapa lo que queda atrás

/* Una persona con los pies en (x, y) y alto P. mano: '' | 'tener' | 'cara' | 'arriba'. sx = -1 la da vuelta.
   nene: la cabeza más grande para su cuerpo (el alto más chico lo da P). piso: sentado en el piso, con las rodillas arriba. */
function bkPersona(x, y, P, pose, mano, sx = 1, nene = false){
  const p = (a, b) => [x + a * P * sx, y + b * P];
  const L = (...ps) => bkL(...ps.map(q => p(q[0], q[1])));
  const rr = nene ? .145 : .105;
  let d, head, R;
  if (pose === 'sentado' || pose === 'piso') {
    const o = pose === 'piso' ? .22 : 0, q = ([a, b]) => [a, b + o];   // en el piso, todo el cuerpo más abajo
    const hp = q([0, -.27]), sh = q([0, -.555]);
    head = p(0, -.61 + o - rr);
    d = L(q([0, -.61]), hp) + (o ? L(hp, [-.15, -.2], [-.11, 0]) + L(hp, [.15, -.2], [.11, 0]) + L(sh, [-.1, -.25], [-.15, -.22])
      : L(hp, [-.1, -.25], [-.1, 0]) + L(hp, [.1, -.25], [.1, 0]) + L(sh, [-.1, -.42], [-.075, -.31]));
    const M = {tener: [[.11, -.42], [.075, -.49]], cara: [[.12, -.45], [.065, -.64]], arriba: [[.14, -.63], [.17, -.8]]}[mano];
    R = M ? M.map(q) : o ? [[.1, -.25], [.15, -.22]] : [[.1, -.42], [.075, -.31]];   // en el piso, las manos sobre las rodillas
    d += L(sh, ...R);
  } else {
    head = p(0, -.78 - rr);
    const hp = [0, -.42], sh = [0, -.715];
    d = L([0, -.78], hp);
    if (pose === 'caminando') d += L(hp, [.08, -.22], [.15, 0]) + L(hp, [-.03, -.21], [-.12, 0]);
    else if (pose === 'bailando') d += L(hp, [-.05, -.21], [-.08, 0]) + L(hp, [.13, -.27], [.07, -.08]);
    else d += L(hp, [-.05, -.21], [-.07, 0]) + L(hp, [.05, -.21], [.07, 0]);
    if (pose === 'bailando') { d += L(sh, [-.13, -.82], [-.12, -1]); R = [[.13, -.82], [.12, -1]]; }
    else {
      d += pose === 'caminando' ? L(sh, [-.06, -.58], [-.12, -.47]) : L(sh, [-.1, -.57], [-.14, -.44]);
      R = {tener: [[.13, -.56], [.09, -.64]], cara: [[.13, -.61], [.065, -.82]], arriba: [[.15, -.82], [.19, -1]]}[mano]
        || (pose === 'caminando' ? [[.07, -.58], [.13, -.48]] : [[.1, -.57], [.14, -.44]]);
    }
    d += L(sh, ...R);
  }
  return {d, head, r: P * rr, hand: p(...R[1])};
}
// Lo que alguien tiene en la mano
function bkItem(k, x, y, P){
  const u = P / 100;
  switch (k) {
    case 'celular': return bkR(x - 2.6 * u, y - 7 * u, 5.2 * u, 9 * u);
    case 'lata': return bkRR(x - 2.8 * u, y - 8 * u, 5.6 * u, 10 * u, 1.2 * u) + bkL([x - 2.8 * u, y - 6.4 * u], [x + 2.8 * u, y - 6.4 * u]) + bkL([x - 2.8 * u, y + .4 * u], [x + 2.8 * u, y + .4 * u]);
    case 'pelota': return bkC(x, y - 4 * u, 6 * u) + `M${r1(x - 6 * u)} ${r1(y - 4 * u)}Q${r1(x)} ${r1(y - 8 * u)} ${r1(x + 6 * u)} ${r1(y - 4 * u)}`
      + `M${r1(x - 1 * u)} ${r1(y - 10 * u)}Q${r1(x + 3.5 * u)} ${r1(y - 4 * u)} ${r1(x - 1 * u)} ${r1(y + 2 * u)}`;
    case 'copa': return `M${r1(x - 3.6 * u)} ${r1(y - 12 * u)}q0 ${r1(7 * u)} ${r1(3.6 * u)} ${r1(7 * u)}q${r1(3.6 * u)} 0 ${r1(3.6 * u)} ${r1(-7 * u)}z`
      + bkL([x, y - 5 * u], [x, y + 2 * u]) + bkL([x - 2.5 * u, y + 2 * u], [x + 2.5 * u, y + 2 * u]);
    case 'papel': return bkR(x - 5 * u, y - 12 * u, 10 * u, 13 * u) + bkL([x - 3 * u, y - 8 * u], [x + 3 * u, y - 8 * u]) + bkL([x - 3 * u, y - 5 * u], [x + 2 * u, y - 5 * u]);
    case 'regalo': return bkR(x - 7 * u, y - 6 * u, 14 * u, 12 * u) + bkL([x, y - 6 * u], [x, y + 6 * u]) + bkL([x - 7 * u, y - 1 * u], [x + 7 * u, y - 1 * u])
      + `M${r1(x)} ${r1(y - 6 * u)}q${r1(-5 * u)} ${r1(-6 * u)} ${r1(-5 * u)} 0M${r1(x)} ${r1(y - 6 * u)}q${r1(5 * u)} ${r1(-6 * u)} ${r1(5 * u)} 0`;
    case 'microfono': return bkL([x, y + 1 * u], [x + 2 * u, y - 9 * u]) + bkC(x + 2.4 * u, y - 11.5 * u, 2.6 * u);
    case 'notebook': return bkR(x - 13 * u, y - 18 * u, 26 * u, 16 * u) + bkL([x - 16 * u, y - 1 * u], [x + 16 * u, y - 1 * u]);
    case 'taza': return bkRR(x - 3.5 * u, y - 8 * u, 7 * u, 8 * u, 1.2 * u) + `M${r1(x + 3.5 * u)} ${r1(y - 6.5 * u)}q${r1(3 * u)} 0 ${r1(3 * u)} ${r1(2.5 * u)}t${r1(-3 * u)} ${r1(2.5 * u)}`;
    case 'botella': return `M${r1(x - 2.6 * u)} ${r1(y + 2 * u)}V${r1(y - 7 * u)}Q${r1(x - 2.6 * u)} ${r1(y - 10 * u)} ${r1(x - 1.2 * u)} ${r1(y - 11 * u)}V${r1(y - 15 * u)}H${r1(x + 1.2 * u)}V${r1(y - 11 * u)}Q${r1(x + 2.6 * u)} ${r1(y - 10 * u)} ${r1(x + 2.6 * u)} ${r1(y - 7 * u)}V${r1(y + 2 * u)}Z`;
    case 'caja': return bkR(x - 8 * u, y - 7 * u, 16 * u, 12 * u) + bkL([x - 8 * u, y - 3.5 * u], [x + 8 * u, y - 3.5 * u]) + bkL([x - 2 * u, y - 7 * u], [x - 2 * u, y - 3.5 * u]) + bkL([x + 2 * u, y - 7 * u], [x + 2 * u, y - 3.5 * u]);
    case 'bolsa': return bkR(x - 6.5 * u, y + 1 * u, 13 * u, 15 * u) + `M${r1(x - 3 * u)} ${r1(y + 1 * u)}Q${r1(x)} ${r1(y - 6 * u)} ${r1(x + 3 * u)} ${r1(y + 1 * u)}`;
    case 'plato': return `M${r1(x - 9 * u)} ${r1(y)}Q${r1(x)} ${r1(y + 3 * u)} ${r1(x + 9 * u)} ${r1(y)}Q${r1(x)} ${r1(y - 2.5 * u)} ${r1(x - 9 * u)} ${r1(y)}Z`
      + `M${r1(x - 5 * u)} ${r1(y - 1 * u)}Q${r1(x - 4 * u)} ${r1(y - 6 * u)} ${r1(x)} ${r1(y - 5.5 * u)}Q${r1(x + 4 * u)} ${r1(y - 6 * u)} ${r1(x + 5 * u)} ${r1(y - 1 * u)}Z`;
  }
  return '';
}
function bkArbol(x, y, h){
  const t = y - h * .42;
  return bkLn(bkL([x, y], [x, t]) + bkL([x, y - h * .3], [x + h * .09, y - h * .4]))
    + bkKn(`M${r1(x)} ${r1(t)}C${r1(x - h * .36)} ${r1(t + h * .02)} ${r1(x - h * .4)} ${r1(t - h * .36)} ${r1(x - h * .16)} ${r1(t - h * .4)}`
      + `C${r1(x - h * .12)} ${r1(t - h * .6)} ${r1(x + h * .18)} ${r1(t - h * .6)} ${r1(x + h * .2)} ${r1(t - h * .42)}`
      + `C${r1(x + h * .42)} ${r1(t - h * .38)} ${r1(x + h * .38)} ${r1(t + h * .02)} ${r1(x)} ${r1(t)}`);
}
function bkFarol(x, y, P){
  const u = P / 100, t = y - 150 * u;
  return bkLn(bkL([x, y], [x, t]) + bkL([x - 6 * u, y], [x + 6 * u, y]) + bkL([x - 10 * u, t - 16 * u], [x, t - 22 * u], [x + 10 * u, t - 16 * u]))
    + bkKn(`M${r1(x - 6 * u)} ${r1(t)}H${r1(x + 6 * u)}L${r1(x + 8 * u)} ${r1(t - 16 * u)}H${r1(x - 8 * u)}Z`);
}
const bkSilla = (x, y, P) => { const u = P / 100, s = y - 27 * u;
  return bkLn(bkR(x - 13 * u, s - 34 * u, 26 * u, 14 * u) + bkL([x - 12 * u, s - 20 * u], [x - 12 * u, s]) + bkL([x + 12 * u, s - 20 * u], [x + 12 * u, s])
    + bkL([x - 15 * u, s], [x + 15 * u, s]) + bkL([x - 13 * u, s], [x - 13 * u, y]) + bkL([x + 13 * u, s], [x + 13 * u, y])); };
const BK_MEDIO = {puerta: 27, auto: 75, bici: 36, arbol: 64, farol: 10, planta: 20, lampara: 15, heladera: 22, estante: 32, silla: 15, ventana: 38, cuadro: 18, tele: 30, pelota: 8, perro: 25};
// Cosas que están en el lugar (paradas en el piso o colgadas en la pared)
function bkCosa(k, x, y, P){
  const u = P / 100;
  switch (k) {
    case 'arbol': return bkArbol(x, y, P * 1.6);
    case 'farol': return bkFarol(x, y, P);
    case 'silla': return bkSilla(x, y, P);
    case 'pelota': return bkKn(bkC(x, y - 8 * u, 8 * u)) + bkLn(`M${r1(x - 8 * u)} ${r1(y - 8 * u)}Q${r1(x)} ${r1(y - 13 * u)} ${r1(x + 8 * u)} ${r1(y - 8 * u)}`
      + `M${r1(x - 1.5 * u)} ${r1(y - 16 * u)}Q${r1(x + 4.5 * u)} ${r1(y - 8 * u)} ${r1(x - 1.5 * u)} ${r1(y)}`);
    case 'perro': { const u = P / 140, b = y - 20 * u;   // de costado, mirando a la derecha (un perro mediano): b es la panza
      return bkLn(bkL([x - 17 * u, b - 2 * u], [x - 19 * u, y]) + bkL([x - 10 * u, b - 2 * u], [x - 8 * u, y]) + bkL([x + 9 * u, b - 2 * u], [x + 7 * u, y]) + bkL([x + 16 * u, b - 2 * u], [x + 18 * u, y])
          + `M${r1(x - 20 * u)} ${r1(b - 12 * u)}Q${r1(x - 30 * u)} ${r1(b - 16 * u)} ${r1(x - 28 * u)} ${r1(b - 28 * u)}`)
        + bkKn(bkRR(x - 23 * u, b - 16 * u, 44 * u, 16 * u, 8 * u))
        + bkKn(`M${r1(x + 12 * u)} ${r1(b - 10 * u)}L${r1(x + 16 * u)} ${r1(b - 26 * u)}L${r1(x + 26 * u)} ${r1(b - 24 * u)}L${r1(x + 22 * u)} ${r1(b - 8 * u)}Z`)
        + bkKn(bkC(x + 22 * u, b - 30 * u, 8.5 * u)) + bkKn(bkRR(x + 25 * u, b - 32 * u, 11 * u, 7.5 * u, 3.5 * u))
        + bkKn(`M${r1(x + 16 * u)} ${r1(b - 36 * u)}Q${r1(x + 11 * u)} ${r1(b - 28 * u)} ${r1(x + 15 * u)} ${r1(b - 22 * u)}Q${r1(x + 19 * u)} ${r1(b - 28 * u)} ${r1(x + 19 * u)} ${r1(b - 35 * u)}Z`)
        + `<circle class="o" cx="${r1(x + 35 * u)}" cy="${r1(b - 30.5 * u)}" r="${r1(1.6 * u)}"/><circle class="o" cx="${r1(x + 24 * u)}" cy="${r1(b - 33 * u)}" r="${r1(1.1 * u)}"/>`; }
    case 'puerta': return bkKn(bkR(x - 27 * u, y - 128 * u, 54 * u, 128 * u)) + bkLn(bkR(x - 22 * u, y - 123 * u, 44 * u, 123 * u) + bkC(x + 14 * u, y - 62 * u, 2.2 * u));
    case 'auto': { const a = x - 75 * u, b = x + 75 * u, w1 = a + 30 * u, w2 = b - 30 * u, wy = y - 10 * u;
      return bkKn(`M${r1(a)} ${r1(wy)}V${r1(y - 30 * u)}Q${r1(a)} ${r1(y - 38 * u)} ${r1(a + 12 * u)} ${r1(y - 39 * u)}L${r1(a + 40 * u)} ${r1(y - 41 * u)}L${r1(a + 57 * u)} ${r1(y - 60 * u)}`
        + `H${r1(a + 100 * u)}L${r1(a + 120 * u)} ${r1(y - 41 * u)}L${r1(b - 6 * u)} ${r1(y - 37 * u)}Q${r1(b)} ${r1(y - 35 * u)} ${r1(b)} ${r1(y - 27 * u)}V${r1(wy)}Z`)
        + bkLn(`M${r1(a + 44 * u)} ${r1(y - 41 * u)}L${r1(a + 59 * u)} ${r1(y - 56 * u)}H${r1(a + 77 * u)}V${r1(y - 41 * u)}Z`
          + `M${r1(a + 81 * u)} ${r1(y - 41 * u)}V${r1(y - 56 * u)}H${r1(a + 98 * u)}L${r1(a + 114 * u)} ${r1(y - 41 * u)}Z`)
        + bkKn(bkC(w1, wy, 10 * u) + bkC(w2, wy, 10 * u)) + bkLn(bkC(w1, wy, 3 * u) + bkC(w2, wy, 3 * u)); }
    case 'bici': { const r = 14 * u, A = [x - 22 * u, y - r], B = [x + 22 * u, y - r], C = [x - 3 * u, y - r], S = [x - 9 * u, y - 38 * u], Hd = [x + 15 * u, y - 40 * u];
      return bkLn(bkC(A[0], A[1], r) + bkC(B[0], B[1], r) + bkL(A, C, S, A) + bkL(S, Hd, C) + bkL(Hd, B)
        + bkL([S[0] - 5 * u, S[1] - 2 * u], [S[0] + 5 * u, S[1] - 2 * u]) + bkL(Hd, [Hd[0] + 2 * u, Hd[1] - 6 * u], [Hd[0] + 8 * u, Hd[1] - 7 * u])); }
    case 'planta': return bkLn(`M${r1(x)} ${r1(y - 22 * u)}Q${r1(x - 20 * u)} ${r1(y - 34 * u)} ${r1(x - 19 * u)} ${r1(y - 54 * u)}M${r1(x)} ${r1(y - 22 * u)}Q${r1(x + 3 * u)} ${r1(y - 44 * u)} ${r1(x - 2 * u)} ${r1(y - 64 * u)}`
        + `M${r1(x)} ${r1(y - 22 * u)}Q${r1(x + 18 * u)} ${r1(y - 32 * u)} ${r1(x + 20 * u)} ${r1(y - 50 * u)}`)
      + bkKn(`M${r1(x - 12 * u)} ${r1(y - 22 * u)}H${r1(x + 12 * u)}L${r1(x + 9 * u)} ${r1(y)}H${r1(x - 9 * u)}Z`);
    case 'lampara': return bkLn(bkL([x - 10 * u, y], [x + 10 * u, y]) + bkL([x, y], [x, y - 100 * u]))
      + bkKn(`M${r1(x - 15 * u)} ${r1(y - 100 * u)}H${r1(x + 15 * u)}L${r1(x + 9 * u)} ${r1(y - 124 * u)}H${r1(x - 9 * u)}Z`);
    case 'heladera': return bkKn(bkR(x - 22 * u, y - 120 * u, 44 * u, 120 * u))
      + bkLn(bkL([x - 22 * u, y - 82 * u], [x + 22 * u, y - 82 * u]) + bkL([x + 15 * u, y - 112 * u], [x + 15 * u, y - 92 * u]) + bkL([x + 15 * u, y - 74 * u], [x + 15 * u, y - 50 * u]));
    case 'estante': { let d = '';
      [y - 75 * u, y - 40 * u, y - 5 * u].forEach((s, r) => {
        d += bkL([x - 32 * u, s], [x + 32 * u, s]);
        for (let k = 0, bx = x - 27 * u; bx < x + 26 * u; k++) { const bh = (20 + (k * 7 + r * 5) % 11) * u; d += bkL([bx, s], [bx, s - bh]); bx += (4 + (k + r) % 3 * 2) * u; }
      });
      return bkKn(bkR(x - 32 * u, y - 112 * u, 64 * u, 112 * u)) + bkLn(d); }
    case 'ventana': return bkKn(bkR(x - 32 * u, y - 152 * u, 64 * u, 54 * u))
      + bkLn(bkL([x, y - 152 * u], [x, y - 98 * u]) + bkL([x - 32 * u, y - 125 * u], [x + 32 * u, y - 125 * u]) + bkL([x - 38 * u, y - 98 * u], [x + 38 * u, y - 98 * u]));
    case 'cuadro': return bkKn(bkR(x - 18 * u, y - 150 * u, 36 * u, 28 * u))
      + bkLn(bkL([x - 14 * u, y - 126 * u], [x - 5 * u, y - 138 * u], [x + 1 * u, y - 131 * u], [x + 5 * u, y - 135 * u], [x + 14 * u, y - 126 * u]) + bkC(x + 8 * u, y - 143 * u, 2.4 * u));
    case 'tele': return bkKn(bkR(x - 30 * u, y - 150 * u, 60 * u, 36 * u)) + bkLn(bkR(x - 26 * u, y - 146 * u, 52 * u, 28 * u));
  }
  return '';
}
// Lo grande de la escena (donde se sientan o se apoyan). x = centro, y = piso, w = ancho
function bkAncla(k, x, y, P, w){
  const u = P / 100, a = x - w / 2, b = x + w / 2, s = y - 27 * u;
  switch (k) {
    case 'banco': return bkLn(bkL([a + 4 * u, s], [a + 4 * u, s - 33 * u]) + bkL([b - 4 * u, s], [b - 4 * u, s - 33 * u]) + bkL([a, s - 18 * u], [b, s - 18 * u])
      + bkL([a, s - 30 * u], [b, s - 30 * u]) + bkL([a + 7 * u, s + 4 * u], [a + 7 * u, y]) + bkL([b - 7 * u, s + 4 * u], [b - 7 * u, y])) + bkKn(bkR(a, s, w, 4 * u));
    case 'sillon': return bkKn(bkR(a + 8 * u, s - 32 * u, w - 16 * u, 32 * u)) + bkKn(bkR(a, s, w, 20 * u)) + bkKn(bkR(a - 3 * u, s - 14 * u, 13 * u, 34 * u))
      + bkKn(bkR(b - 10 * u, s - 14 * u, 13 * u, 34 * u)) + bkLn(bkL([a + 4 * u, s + 20 * u], [a + 4 * u, y]) + bkL([b - 4 * u, s + 20 * u], [b - 4 * u, y]));
    case 'cama': return bkKn(bkR(a - 5 * u, y - 58 * u, 7 * u, 58 * u)) + bkKn(bkR(a, s, w, 16 * u))
      + bkLn(bkL([a + 3 * u, s + 16 * u], [a + 3 * u, y]) + bkL([b - 3 * u, s + 16 * u], [b - 3 * u, y])) + bkKn(bkR(a + 4 * u, s - 7 * u, 22 * u, 7 * u)) + bkKn(bkR(a + 32 * u, s - 4 * u, w - 32 * u, 20 * u));
    case 'barra': case 'mostrador': { const t = y - 55 * u; let d = '';
      for (let px = a + 28 * u; px < b - 10 * u; px += 28 * u) d += bkL([px, t + 9 * u], [px, y]);
      return bkKn(bkR(a + 3 * u, t + 5 * u, w - 6 * u, y - t - 5 * u)) + bkLn(d) + bkKn(bkR(a, t, w, 5 * u))
        + (k === 'mostrador' ? bkKn(bkR(b - 30 * u, t - 15 * u, 18 * u, 15 * u)) + bkLn(bkL([b - 27 * u, t - 11 * u], [b - 15 * u, t - 11 * u])) : ''); }
    case 'mesa': { const t = y - 42 * u;
      return bkLn(bkL([a + 7 * u, t + 20 * u], [a + 7 * u, y]) + bkL([b - 7 * u, t + 20 * u], [b - 7 * u, y]))
        + bkKn(`M${r1(a)} ${r1(t)}H${r1(b)}L${r1(b + 3 * u)} ${r1(t + 20 * u)}H${r1(a - 3 * u)}Z`)
        + bkLn(bkL([a + w * .33, t + 3 * u], [a + w * .31, t + 20 * u]) + bkL([a + w * .67, t + 3 * u], [a + w * .69, t + 20 * u])); }
    case 'escritorio': { const t = y - 42 * u;
      return bkLn(bkL([a + 5 * u, t + 26 * u], [a + 5 * u, y]) + bkL([b - 5 * u, t + 26 * u], [b - 5 * u, y])) + bkKn(bkR(a + 3 * u, t + 4 * u, w - 6 * u, 22 * u)) + bkKn(bkR(a, t, w, 4.5 * u)); }
  }
  return '';
}
const bkSol = (x, y, r) => { let d = bkC(x, y, r);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a); d += bkL([x + c * r * 1.5, y + s * r * 1.5], [x + c * r * 1.95, y + s * r * 1.95]); }
  return bkLn(d); };
function bkNoche(W, H, u){
  const mx = W * .82, my = H * .12, r = 8 * u;
  let d = `M${r1(mx)} ${r1(my - r)}A${r1(r)} ${r1(r)} 0 1 0 ${r1(mx)} ${r1(my + r)}A${r1(r * .75)} ${r1(r)} 0 1 1 ${r1(mx)} ${r1(my - r)}Z`;
  [[.16, .09], [.36, .19], [.58, .07], [.68, .22]].forEach(([a, b]) => { const x = W * a, y = H * b; d += bkL([x - 2.5 * u, y], [x + 2.5 * u, y]) + bkL([x, y - 2.5 * u], [x, y + 2.5 * u]); });
  return bkLn(d);
}
// El lugar, de fondo
function bkFondo(f, W, H, gy, P, noche, denso, sin = []){
  const u = P / 100, vert = H > W, o = [], no = k => sin.includes(k);   // no('edificio'): pediste que no esté
  const piso = bkL([0, gy], [W, gy]), zocalo = bkL([0, gy - 5 * u], [W, gy - 5 * u]);
  switch (f) {
    case 'plaza': {
      if (no('arbol')) { if (!vert && !no('farol')) o.push(bkFarol(W * .82, gy, P)); }
      else if (denso) [[-.02, 1.75], [.3, 1.5], [.63, 1.65], [.97, 1.55]].forEach(([fx, h]) => o.push(bkArbol(W * fx, gy, P * h)));
      else {
        o.push(bkArbol(W * .04, gy, P * (vert ? 2 : 1.75)), bkArbol(W * .97, gy, P * (vert ? 1.8 : 1.6)));
        if (!vert && !no('farol')) o.push(bkFarol(W * .82, gy, P));
      }
      break;
    }
    case 'calle': {
      if (no('edificio')) { o.push(bkLn(bkL([0, gy + 7 * u], [W, gy + 7 * u]))); break; }   // solo la vereda y el cordón
      const hs = [.62, .78, .68, .8, .58, .74, .7], ws = [64, 52, 72, 56, 66, 50, 60];   // alto de cada edificio, según el piso: arriba queda cielo
      let d = '', v = '';
      for (let x = -8 * u, i = 0; x < W; i++) {
        const w = ws[i % ws.length] * u, h = hs[i % hs.length] * gy;
        d += bkR(x, gy - h, w, h);
        for (let y = gy - h + 10 * u; y < gy - 36 * u; y += 22 * u) for (let wx = x + 9 * u; wx < x + w - 14 * u; wx += 17 * u) v += bkR(wx, y, 8 * u, 10 * u);
        x += w + 5 * u;
      }
      o.push(bkKn(d), `<path class="t2" d="${v}"/>`, bkLn(bkL([0, gy + 7 * u], [W, gy + 7 * u]))); break;
    }
    case 'playa': {
      const hy = gy - 55 * u; let d = bkL([0, hy], [W, hy]);
      for (let x = 14 * u, k = 0; x < W; x += 46 * u, k++) { const y = hy + (k % 2 ? 10 : 18) * u; d += `M${r1(x)} ${r1(y)}q${r1(4 * u)} ${r1(-3.5 * u)} ${r1(8 * u)} 0t${r1(8 * u)} 0`; }
      o.push(bkLn(d)); if (!noche && !no('sol')) o.push(bkSol(W * .8, H * .15, 9 * u)); break;
    }
    case 'campo': {
      o.push(bkLn(`M0 ${r1(gy - 48 * u)}Q${r1(W * .3)} ${r1(gy - 92 * u)} ${r1(W * .6)} ${r1(gy - 52 * u)}T${r1(W)} ${r1(gy - 58 * u)}`));
      let d = bkL([0, gy - 24 * u], [W, gy - 24 * u]) + bkL([0, gy - 12 * u], [W, gy - 12 * u]);
      for (let x = 6 * u; x < W; x += 34 * u) d += bkL([x, gy], [x, gy - 30 * u]);
      o.push(bkLn(d)); if (!noche && !no('sol')) o.push(bkSol(W * .8, H * .14, 9 * u)); break;
    }
    case 'casa': {
      o.push(bkLn(zocalo));
      if (vert && !no('lampara') && !no('luces')) { const x = W * .5, t = gy - 192 * u; o.push(bkLn(bkL([x, 0], [x, t])) + bkKn(`M${r1(x - 6 * u)} ${r1(t)}H${r1(x + 6 * u)}L${r1(x + 13 * u)} ${r1(t + 11 * u)}H${r1(x - 13 * u)}Z`)); }
      break;
    }
    case 'oficina': {
      const top = Math.max(H * .06, gy - 165 * u), bot = gy - 62 * u;
      let d = bkR(W * .05, top, W * .9, bot - top);
      for (let x = W * .05 + 40 * u; x < W * .95 - 10 * u; x += 40 * u) d += bkL([x, top], [x, bot]);
      o.push(bkLn(d + zocalo)); break;
    }
    case 'cocina': {
      const t = gy - 170 * u, cw = 34 * u; let d = '';
      for (let x = W * .03; x + cw <= W * .97 + 1; x += cw) d += bkR(x, t, cw, 40 * u) + bkL([x + cw - 6 * u, t + 30 * u], [x + cw - 6 * u, t + 35 * u]);
      d += bkL([0, gy - 50 * u], [W, gy - 50 * u]) + bkL([0, gy - 46 * u], [W, gy - 46 * u]);
      for (let x = W * .03; x <= W * .97; x += cw) d += bkL([x, gy - 46 * u], [x, gy]);
      o.push(bkLn(d)); break;
    }
    case 'bar': {
      let d = '';
      [gy - 135 * u, gy - 100 * u].forEach((y, r) => {
        d += bkL([W * .04, y], [W * .96, y]);
        for (let x = W * .07 + r * 7 * u, k = 0; x < W * .94; x += 15 * u, k++) { const bh = (k % 3 === 1 ? 21 : 16) * u; d += bkR(x - 3.5 * u, y - bh + 6 * u, 7 * u, bh - 6 * u) + bkL([x, y - bh + 6 * u], [x, y - bh]); }
      });
      if (!no('lampara') && !no('luces')) [W * .3, W * .7].forEach(x => { d += bkL([x, 0], [x, gy - 175 * u]) + `M${r1(x - 9 * u)} ${r1(gy - 165 * u)}L${r1(x - 5 * u)} ${r1(gy - 175 * u)}H${r1(x + 5 * u)}L${r1(x + 9 * u)} ${r1(gy - 165 * u)}Z`; });
      o.push(bkLn(d + zocalo)); break;
    }
    case 'fiesta': {
      if (no('luces')) break;
      let d = '', c = '';
      [[H * .07, H * .2], [H * .15, H * .29]].forEach(([y0, yc], r) => {
        const yq = yc * 2 - y0;
        d += `M0 ${r1(y0)}Q${r1(W / 2)} ${r1(yq)} ${r1(W)} ${r1(y0)}`;
        for (let i = 1; i < 10; i++) {
          const t = i / 10, x = W * t, y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * yq + t * t * y0;
          if (r === 0) c += bkC(x, y + 3 * u, 2.6 * u); else d += bkL([x - 4 * u, y], [x, y + 9 * u], [x + 4 * u, y]);
        }
      });
      o.push(bkLn(d), `<path class="luz" d="${c}"/>`); break;
    }
    case 'local': {
      let d = '';
      [gy - 150 * u, gy - 115 * u, gy - 80 * u].forEach((y, r) => {
        d += bkL([W * .04, y], [W * .96, y]);
        for (let x = W * .05 + r * 5 * u, k = 0; x < W * .9; k++) { const bw = (10 + (k * 7 + r * 3) % 9) * u, bh = (10 + (k * 5 + r) % 8) * u; d += bkR(x, y - bh, bw, bh); x += bw + 4 * u; }
      });
      o.push(bkLn(d + zocalo)); break;
    }
    case 'estudio': {
      const a = W * .14, b = W * .86, t = Math.max(H * .06, gy - 175 * u), lx = W * .07, ly = gy - 120 * u;
      o.push(bkLn(bkL([a - 6 * u, t], [b + 6 * u, t]) + `M${r1(a)} ${r1(t)}V${r1(gy - 26 * u)}Q${r1(a)} ${r1(gy + 4 * u)} ${r1(a - 14 * u)} ${r1(gy + 10 * u)}`
        + `M${r1(b)} ${r1(t)}V${r1(gy - 26 * u)}Q${r1(b)} ${r1(gy + 4 * u)} ${r1(b + 14 * u)} ${r1(gy + 10 * u)}`
        + bkL([lx, gy], [lx, ly]) + bkL([lx - 9 * u, gy], [lx, gy - 14 * u], [lx + 9 * u, gy])));
      o.push(bkKn(`M${r1(lx - 4 * u)} ${r1(ly - 16 * u)}L${r1(lx + 18 * u)} ${r1(ly - 8 * u)}V${r1(ly + 14 * u)}L${r1(lx - 4 * u)} ${r1(ly + 16 * u)}Z`));
      break;
    }
    case 'escenario': {
      let t = '';
      [W * .25, W * .75].forEach(x => { t += bkL([x, 8], [x + (W / 2 - x) * .3, gy]) + bkL([x, 8], [x + (W / 2 - x) * .95, gy]); });
      o.push(`<path class="haz" d="${t}"/>`);
      let d = bkL([0, gy + 16 * u], [W, gy + 16 * u]); for (let x = 20 * u; x < W; x += 40 * u) d += bkL([x, gy], [x, gy + 16 * u]);
      o.push(bkLn(d));
      [W * .25, W * .75].forEach(x => o.push(bkKn(bkR(x - 6 * u, 1, 12 * u, 9 * u))));
      [W * .02, W * .98 - 26 * u].forEach(x => o.push(bkKn(bkR(x, gy - 62 * u, 26 * u, 62 * u)) + bkLn(bkC(x + 13 * u, gy - 42 * u, 8 * u) + bkC(x + 13 * u, gy - 16 * u, 6 * u))));
      break;
    }
  }
  if (noche && BK_AFUERA.includes(f) && !no('luna')) o.unshift(bkNoche(W, H, u));
  if (f !== 'auto') o.push(bkLn(piso));
  return o.join('');
}

/* La escena entera vista de frente, en un cuadro de W × H. Para ver más de cerca se dibuja en un cuadro
   más grande y se recorta: así el lugar, el banco o la mesa quedan donde tienen que estar. */
function bkEscena(b, W, H, noche, denso){
  const vert = H / W > 1.5, cuad = !vert && W / H < 1.5;   // 4:5 y 1:1 se dibujan como cuadrados
  const gy = r1(H * (vert ? .8 : cuad ? .8 : .83));
  let P = vert ? W * .6 : cuad ? Math.min(W, H) * .42 : H * .47;
  const enAuto = b.fondo === 'auto', sin = b.sin || [];
  const cosas = b.cosas.filter(c => !(enAuto && c === 'auto') && !sin.includes(c));
  const ancla = enAuto ? '' : cosas.find(c => BK_ANCLA.includes(c)) || '';
  // Sentados sin banco, sillón, cama ni mesa: en una silla. Afuera (la vereda, la playa…) o si pediste "sin sillas": en el piso
  const alPiso = !enAuto && !['banco', 'sillon', 'cama', 'mesa', 'escritorio'].includes(ancla) && (sin.includes('silla') || BK_AFUERA.includes(b.fondo) && !cosas.includes('silla'));
  const gente = b.gente.slice(0, enAuto ? 2 : 5).map(p => ({n: p.n, pose: enAuto ? 'sentado' : p.pose === 'sentado' && alPiso ? 'piso' : p.pose, nene: p.edad === 'nene', tiene: p.tiene || ''}));
  const n = gente.length;
  // Separación entre personas; si no entran todas, se achican
  const gap = enAuto ? .62 : n > 1 ? Math.max(...gente.map(p => p.pose === 'sentado' ? .36 : ['caminando', 'bailando'].includes(p.pose) ? .44 : .4)) : 0;
  const need = (n - 1) * gap * P + .5 * P, avail = W * .88;
  if (need > avail) P *= avail / need;
  const u = P / 100, span = (n - 1) * gap * P;
  const xs = gente.map((_, i) => W / 2 - span / 2 + i * gap * P);
  const Pq = p => p.nene ? P * .64 : P;   // un nene, más bajo
  // Quién tiene qué en la mano (lo que dice cada uno, y lo demás a quien tenga las manos libres; la pelota va en el piso)
  const lleva = gente.map(p => p.pose === 'celular' ? 'celular' : p.tiene);
  const sobra = [];
  cosas.filter(c => BK_MANO.includes(c) && c !== 'pelota').forEach(c => {
    if (lleva.includes(c)) return;
    const i = lleva.findIndex((x, j) => !x && !['bailando', 'saludando'].includes(gente[j].pose));
    if (i >= 0) lleva[i] = c; else sobra.push(c);
  });
  // Dónde va lo grande (banco, mesa, barra…) y qué tan ancho es
  const sentados = xs.filter((_, i) => gente[i].pose === 'sentado');
  let ax = W / 2, aw = 0;
  if (['banco', 'sillon', 'cama'].includes(ancla)) {
    const ref = sentados.length ? sentados : xs;
    if (ref.length) ax = (ref[0] + ref[ref.length - 1]) / 2;
    aw = Math.max(ancla === 'cama' ? 1.15 * P : .9 * P, (ref.length ? ref[ref.length - 1] - ref[0] : 0) + (ancla === 'sillon' ? .72 : .56) * P);
  } else if (ancla === 'mesa' || ancla === 'escritorio') aw = Math.max(.95 * P, span + .62 * P);
  else if (ancla) aw = Math.max(W * .7, span + 1.3 * P);
  aw = Math.min(aw, W * .96);
  const atras = ['banco', 'sillon', 'cama', 'barra', 'mostrador'].includes(ancla), adelante = ancla === 'mesa' || ancla === 'escritorio';
  const conSillas = !enAuto && sentados.length && !['banco', 'sillon', 'cama', 'mesa', 'escritorio'].includes(ancla);

  const F = [bkFondo(b.fondo, W, H, gy, P, noche, denso, sin)], Pa = [], S = [], X = [], A = [], D = [], Sol = [];
  // En la pared (de cerca, repartidas en toda la pared para que se vean)
  let pared = cosas.filter(c => BK_PARED.includes(c));
  if (b.fondo === 'casa' && !pared.length) pared = ['ventana', 'cuadro'].filter(c => !sin.includes(c));
  if (denso && pared.length) [.14, .38, .62, .86].forEach((fx, i) => Pa.push(bkCosa(pared[i % pared.length], W * fx, gy, P)));
  else (vert ? [W * .3, W * .76] : [W * .2, W * .8]).forEach((x, i) => { if (pared[i]) Pa.push(bkCosa(pared[i], x, gy, P)); });
  // A los costados de la gente
  const ya = b.fondo === 'plaza' ? ['arbol', 'farol'] : [];
  const lados = cosas.filter(c => BK_MEDIO[c] && !BK_PARED.includes(c) && !ya.includes(c) && !(c === 'silla' && conSillas) && !(c === 'pelota' && (n || lleva.includes('pelota')))).slice(0, 2);
  const izq = Math.min(n ? xs[0] - .3 * P : W / 2, ancla ? ax - aw / 2 : W / 2), der = Math.max(n ? xs[n - 1] + .3 * P : W / 2, ancla ? ax + aw / 2 : W / 2);
  lados.forEach((k, i) => {
    const hw = BK_MEDIO[k] * u;
    const x = i === 0 ? Math.max(izq - hw - 4 * u, hw * .5) : Math.min(der + hw + 4 * u, W - hw * .5);
    S.push(bkCosa(k, x, gy, P));
  });
  // Gente de fondo, sin nombre
  const m = Math.min(b.extras || 0, n ? 6 : vert ? 3 : 4), solos = !n;
  for (let k = 0; k < m; k++) {
    const x = solos ? W / 2 + (k - (m - 1) / 2) * .42 * P : W * (k + .5) / m + (k % 2 ? 5 : -5) * u;
    const fg = bkPersona(x, solos ? gy : gy - 9 * u, solos ? P : P * .72, ['fiesta', 'escenario'].includes(b.fondo) && k % 2 === 0 ? 'bailando' : 'parado', '', k % 2 ? -1 : 1);
    (solos ? Sol : X).push(`<path class="h" d="${fg.d}"/><path d="${fg.d}"/><circle class="h" cx="${r1(fg.head[0])}" cy="${r1(fg.head[1])}" r="${r1(fg.r)}"/><circle class="k" cx="${r1(fg.head[0])}" cy="${r1(fg.head[1])}" r="${r1(fg.r)}"/>`);
  }
  // Adentro de un auto: los asientos atrás, el tablero y el volante adelante
  if (enAuto) {
    xs.forEach(x => A.push(bkKn(bkRR(x - 22 * u, gy - 86 * u, 44 * u, 64 * u, 9 * u)) + bkKn(bkRR(x - 12 * u, gy - 103 * u, 24 * u, 15 * u, 5 * u))));
    const top = Math.max(H * .06, gy - 160 * u), xd = n ? xs[n - 1] : W * .62, wd = bkC(xd, gy - 40 * u, 21 * u) + bkC(xd, gy - 40 * u, 4 * u) + bkL([xd - 21 * u, gy - 40 * u], [xd - 4 * u, gy - 40 * u]) + bkL([xd + 4 * u, gy - 40 * u], [xd + 21 * u, gy - 40 * u]);
    D.push(bkKn(`M0 ${r1(gy - 30 * u)}Q${r1(W / 2)} ${r1(gy - 48 * u)} ${r1(W)} ${r1(gy - 30 * u)}V${r1(H)}H0Z`), `<path class="h" d="${wd}"/>`, bkLn(wd),
      bkLn(`M${r1(W * .03)} ${r1(gy - 32 * u)}L${r1(W * .13)} ${r1(top)}Q${r1(W / 2)} ${r1(top - 12 * u)} ${r1(W * .87)} ${r1(top)}L${r1(W * .97)} ${r1(gy - 32 * u)}`
        + bkL([W / 2, top - 6 * u], [W / 2, top + 6 * u])), bkKn(bkRR(W / 2 - 16 * u, top + 6 * u, 32 * u, 9 * u, 4 * u)));
  }
  if (conSillas) xs.forEach((x, i) => { if (gente[i].pose === 'sentado') A.push(bkSilla(x, gy, P)); });
  if (atras) A.push(bkAncla(ancla, ax, gy, P, aw));
  const gen = gente.map((p, i) => {
    const it = lleva[i], mano = it === 'celular' ? 'cara' : p.pose === 'saludando' ? 'arriba' : it ? 'tener' : '';
    const sx = n > 1 && i === n - 1 && p.pose !== 'caminando' ? -1 : 1, Pp = Pq(p);
    const y = p.pose === 'sentado' ? gy - .27 * (P - Pp) : gy;   // un nene sentado en una silla o un banco de grandes: los pies no llegan al piso
    return {n: p.n, pose: p.pose, it, mano, sx, x: xs[i], P: Pp, nene: p.nene, fg: bkPersona(xs[i], y, Pp, p.pose, mano, sx, p.nene)};
  });
  // La pelota, en el piso al lado del primero
  if (n && cosas.includes('pelota') && !lleva.includes('pelota')) D.push(bkCosa('pelota', xs[0] + (gen[0].sx > 0 ? .24 : -.24) * P, gy, P));
  if (adelante) {
    D.push(bkAncla(ancla, W / 2, gy, P, aw));
    const t = gy - 42 * u, sobre = [cosas.includes('notebook') ? 'notebook' : '', cosas.includes('plato') ? 'plato' : '', ...sobra].filter(Boolean).slice(0, 3);
    sobre.forEach((k, i) => {
      const x = n ? xs[i % n] + (i % 2 ? -1 : 1) * (i >= n ? 30 : 17) * u : W / 2 + (i - (sobre.length - 1) / 2) * 30 * u;
      D.push(bkKn(bkItem(k, x, ['notebook', 'plato'].includes(k) ? t : t - 2 * u, P)));
    });
  }
  return {F: F.join(''), Pa: Pa.join(''), S: S.join(''), X: X.join(''), A: A.join(''), D: D.join(''), solos: Sol.join(''), gen, P, gy, u, ancla, W, H};
}
const bkFondoCapas = E => `<g class="f">${E.F}</g><g class="pa">${E.Pa}</g><g class="s">${E.S}</g><g class="x">${E.X}</g>`;
const bkTr = (x, y, s) => `<g transform="translate(${r1(-x)} ${r1(-y)})">${s}</g>`;
// Una personita de cuerpo entero. dir: hacia dónde mira (una nariz chiquita), solo si se ve de perfil
function bkPalito(p, o = {}){
  const fg = p.fg, hc = `cx="${r1(fg.head[0])}" cy="${r1(fg.head[1])}" r="${r1(fg.r)}"`;
  let s = `<path class="h" d="${fg.d}"/><path d="${fg.d}"/><circle class="h" ${hc}/><circle class="k" ${hc}/>`;
  if (o.dir) { const [x, y] = fg.head, r = fg.r, d = o.dir; s += bkLn(bkL([x + d * r * .95, y - r * .25], [x + d * r * 1.32, y + r * .14], [x + d * r * .92, y + r * .3])); }
  if (p.it) { const d = bkItem(p.it, fg.hand[0], fg.hand[1], p.P || o.P); s += `<path class="h2" d="${d}"/>` + bkKn(d); }
  return o.blur ? `<g class="dz" filter="url(#${o.blur})">${s}</g>` : `<g>${s}</g>`;
}
/* Una persona de la cintura (o de los hombros) para arriba: la cabeza en (x, y) con radio s, cortada en yb.
   cara: frente (los dos ojos) | 34 (mira hacia dir) | perfil (un ojo y la nariz, hacia dir) | atras (la nuca) */
function bkBusto(x, y, s, yb, o = {}){
  const dir = o.dir || 1, cara = o.cara || 'frente', pf = cara === 'perfil';
  const hw = (pf ? 1.45 : 2.1) * (o.nene ? .78 : 1) * s, sy = y + (o.nene ? 1.42 : 1.62) * s, bx = pf ? x - dir * .3 * s : x;   // de perfil, el cuerpo queda un poco atrás
  const L = bx - hw, R = bx + hw, bot = Math.max(yb, sy + 1.2 * s);
  let out = bkKn(`M${r1(L + .1 * s)} ${r1(bot)}L${r1(L)} ${r1(sy + .9 * s)}Q${r1(L)} ${r1(sy)} ${r1(bx - hw * .5)} ${r1(sy - .06 * s)}L${r1(x - .36 * s)} ${r1(sy - .2 * s)}V${r1(y + .7 * s)}`
    + `H${r1(x + .36 * s)}V${r1(sy - .2 * s)}L${r1(bx + hw * .5)} ${r1(sy - .06 * s)}Q${r1(R)} ${r1(sy)} ${r1(R)} ${r1(sy + .9 * s)}L${r1(R - .1 * s)} ${r1(bot)}Z`);
  if (!pf && bot - sy > 1.8 * s) out += bkLn(bkL([L + .62 * s, sy + 1.05 * s], [L + .68 * s, bot]) + bkL([R - .62 * s, sy + 1.05 * s], [R - .68 * s, bot]));
  out += bkKn(bkC(x, y, s));
  const ojo = (cx, cy) => `<circle class="o" cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(s * .09)}"/>`;
  if (cara === 'frente') out += ojo(x - .34 * s, y - .02 * s) + ojo(x + .34 * s, y - .02 * s);
  else if (cara === '34') out += ojo(x + dir * .3 * s - .27 * s, y - .02 * s) + ojo(x + dir * .3 * s + .27 * s, y - .02 * s);
  else if (pf) out += ojo(x + dir * .55 * s, y - .1 * s) + bkLn(bkL([x + dir * .97 * s, y - .24 * s], [x + dir * 1.24 * s, y + .15 * s], [x + dir * .93 * s, y + .3 * s]));
  else out += bkLn(`M${r1(x - .8 * s)} ${r1(y + .58 * s)}Q${r1(x)} ${r1(y + .22 * s)} ${r1(x + .8 * s)} ${r1(y + .58 * s)}`);
  // Las manos: saludando, o con lo que tiene (el celular, mirándolo)
  const md = cara === 'frente' ? 1 : dir;
  if (o.mano === 'arriba') {
    const hx = bx + md * (hw + .25 * s), hy = y - .45 * s;
    out += bkLn(bkL([bx + md * hw * .82, sy + .55 * s], [hx, hy])) + bkKn(bkC(hx, hy, .3 * s));
  } else if (o.it) {
    const hx = x + md * (o.mano === 'cara' ? .55 : .95) * s, hy = o.mano === 'cara' ? y + 1.7 * s : sy + 1.3 * s;
    const d = bkItem(o.it, hx, hy, 14 * s);   // del tamaño que corresponde a su cabeza
    out += bkLn(bkL([bx + md * hw * .7, sy + 2.4 * s], [hx, hy + .25 * s])) + `<path class="h2" d="${d}"/>` + bkKn(d) + bkKn(bkC(hx, hy + .1 * s, .3 * s));
  }
  return out;
}
// Plano amplio: toda la escena, de frente
function bkAmplio(b, W, H, noche, id, E){
  E = E || bkEscena(b, W, H, noche);
  const n = E.gen.length;
  const Q = E.gen.map(p => bkPalito(p, {P: E.P, dir: b.desde !== 'perfil' ? 0 : n > 1 ? (p.x < W / 2 ? 1 : -1) : 1, blur: p.n && p.n === b.adelante ? id + '-d' : ''}));
  return {s: bkFondoCapas(E) + E.A + E.solos + Q.join('') + E.D, et: E.gen.map(p => [p.fg.head[0], p.fg.head[1] - p.fg.r - 4, p.n])};
}
// Plano medio o primer plano, de frente (o de perfil, o de espaldas): la misma escena, más cerca
function bkCerca(b, W, H, noche, id){
  const E1 = bkEscena(b, W, H, noche);
  if (!E1.gen.length) return bkAmplio(b, W, H, noche, id, E1);
  const prim = b.plano !== 'medio', vert = H / W > 1.5;
  const foco = E1.gen.find(p => b.foco && p.n === b.foco) || (prim ? E1.gen[0] : null), set = foco ? [foco] : E1.gen;
  const r0 = Math.max(...set.map(p => p.fg.r)), x0 = Math.min(...set.map(p => p.x)), x1 = Math.max(...set.map(p => p.x));
  let z = (prim ? (vert ? W : H) * .2 : (vert ? W * .155 : H * .11)) / r0;   // plano medio: de la cintura para arriba
  if (!foco) z = Math.min(z, W * .96 / (x1 - x0 + 4.6 * r0));
  if (z < 1.3) return bkAmplio(b, W, H, noche, id, E1);
  const E = bkEscena(b, W * z, H * z, noche, true), fp = set.map(p => E.gen[E1.gen.indexOf(p)]);
  const ox = (Math.min(...fp.map(p => p.x)) + Math.max(...fp.map(p => p.x))) / 2 - W / 2, oy = Math.min(...fp.map(p => p.fg.head[1])) - H * (prim ? .42 : vert ? .4 : .33);
  const enteros = E.gy - oy < H - 4;   // si se les ven los pies, van de cuerpo entero
  const cara = b.desde === 'atras' ? 'atras' : b.desde === 'perfil' ? 'perfil' : 'frente', n = E.gen.length;
  const Q = E.gen.map((p, i) => enteros ? bkPalito(p, {P: E.P, dir: cara === 'perfil' ? (n > 1 && i >= n / 2 ? -1 : 1) : 0})
    : `<g>${bkBusto(p.fg.head[0], p.fg.head[1], p.fg.r, oy + H + 4, {cara, dir: n > 1 && i >= n / 2 ? -1 : 1, it: p.it, mano: p.mano, nene: p.nene})}</g>`);
  const fondo = prim ? `<g filter="url(#${id}-f)">${bkFondoCapas(E)}</g>` : bkFondoCapas(E);   // de muy cerca, el fondo se ve borroso
  return {s: bkTr(ox, oy, fondo + E.A + E.solos + Q.join('') + E.D), et: E.gen.map(p => [p.fg.head[0] - ox, p.fg.head[1] - p.fg.r - 4 - oy, p.n])};
}
// Desde el perfil o sobre el hombro de alguien: esa persona adelante, grande y desenfocada; la otra, en foco
function bkHombro(b, W, H, noche, id){
  const E1 = bkEscena(b, W, H, noche), G = E1.gen, n = G.length;
  let iX = G.findIndex(p => p.n && p.n === b.adelante);
  if (iX < 0) iX = b.foco ? G.findIndex(p => p.n !== b.foco) : 1;
  let iY = G.findIndex((p, i) => i !== iX && p.n && p.n === b.foco);
  if (iY < 0) iY = G.findIndex((p, i) => i !== iX);
  const vert = H / W > 1.5, prim = b.plano === 'primer' || b.plano === 'detalle';
  const sY = (prim ? 1.55 : 1) * (vert ? W * .13 : H * .12), sX = sY * (prim ? 1.9 : 2.4);   // el de adelante, mucho más cerca
  const z = Math.max(1.6, sY / G[0].fg.r * .9), E = bkEscena(b, W * z, H * z, noche, true);
  const ox = (E.gen[iX].x + E.gen[iY].x) / 2 - W / 2, oy = E.gen[iY].fg.head[1] - H * .36;
  const xY = W * (vert ? .4 : .37), yY = H * (prim ? .4 : .36), xX = W - sX * (vert ? .15 : .35), yX = H * (vert ? .5 : .56);
  const resto = G.map((p, i) => i === iX || i === iY ? '' : bkBusto(W * (.62 + .1 * ((i % 3) - 1)), yY + sY * .2, sY * .8, H + 4, {cara: '34', dir: -1})).join('');
  const mesa = ['mesa', 'escritorio', 'barra', 'mostrador'].includes(E1.ancla) ? bkKn(`M-2 ${r1(H * .86)}H${r1(W + 2)}V${r1(H + 2)}H-2Z`) : '';
  const pY = G[iY], pX = G[iX];
  const kY = pY.nene && !pX.nene ? .8 : 1, kX = pX.nene && !pY.nene ? .8 : 1;   // un nene al lado de un grande: más chico y más abajo
  const sY2 = sY * kY, yY2 = yY + (1 - kY) * 4 * sY, sX2 = sX * kX, yX2 = yX + (1 - kX) * 3 * sX;
  return {s: `<g filter="url(#${id}-f)">${bkTr(ox, oy, bkFondoCapas(E))}</g><g class="x">${resto}</g>`
      + bkBusto(xY, yY2, sY2, H + 4, {cara: '34', dir: 1, it: pY.it, mano: pY.mano, nene: pY.nene}) + mesa
      + `<g class="dz" filter="url(#${id}-d)">${bkBusto(xX, yX2, sX2, H + 4, {cara: b.desde === 'perfil' ? 'perfil' : 'atras', dir: -1, nene: pX.nene})}</g>`,
    et: [[xY, yY2 - sY2 - 4, pY.n], [xX - sX2 * .3, yX2 - sX2 - 4, pX.n]]};
}
// Detalle: la cosa bien de cerca (en la mano, en la mesa, o el timbre de una puerta) y el lugar borroso atrás
const BK_ALTO = {celular: [9, -2.5], copa: [14, -5], taza: [9, -4], botella: [17, -6.5], lata: [10, -3], papel: [13, -5.5], regalo: [17, -2.3], caja: [12, -1], bolsa: [19, 6.8], microfono: [15, -6.5], pelota: [12, -4]};
function bkDetalle(b, W, H, noche, id){
  const k = b.detalle || b.cosas.find(c => BK_MANO.includes(c)) || (b.cosas.includes('puerta') ? 'puerta' : '') || b.cosas.find(c => c === 'plato' || c === 'notebook') || '';
  if (!k || !(BK_ALTO[k] || ['puerta', 'plato', 'notebook'].includes(k))) return null;
  const m = Math.min(W, H), cx = W / 2, E = bkEscena(b, W * 3, H * 3, noche, true);
  const fondo = `<g filter="url(#${id}-f)">${bkTr(E.W / 2 - W / 2, E.gy - E.P * .55 - H / 2, bkFondoCapas(E))}</g>`;
  if (k === 'puerta') {   // un dedo tocando el timbre
    const v = m / 100, y = H * .5, jx = W * (W > H ? .26 : .14);
    return {s: fondo + bkKn(bkR(-2, -2, jx, H + 4)) + bkLn(bkL([jx - 5 * v, -2], [jx - 5 * v, H + 2]))
      + bkKn(bkRR(cx - 9 * v, y - 15 * v, 18 * v, 30 * v, 3 * v)) + bkLn(bkC(cx, y - 4 * v, 5 * v) + bkC(cx, y - 4 * v, 2.6 * v) + bkL([cx - 4 * v, y + 6 * v], [cx + 4 * v, y + 6 * v]) + bkL([cx - 4 * v, y + 9 * v], [cx + 4 * v, y + 9 * v]))
      + bkKn(`M${r1(cx + 36 * v)} ${r1(y - 9 * v)}L${r1(W + 4)} ${r1(y + 6 * v)}V${r1(y + 40 * v)}L${r1(cx + 32 * v)} ${r1(y + 11 * v)}Z`)
      + bkKn(bkRR(cx + 14 * v, y - 10 * v, 25 * v, 21 * v, 7 * v)) + bkKn(bkRR(cx + 2 * v, y - 7 * v, 19 * v, 6.4 * v, 3.2 * v))
      + bkLn(bkL([cx + 22 * v, y + 1 * v], [cx + 34 * v, y + 1 * v]) + bkL([cx + 22 * v, y + 5.5 * v], [cx + 34 * v, y + 5.5 * v])), et: []};
  }
  if (k === 'plato' || k === 'notebook') {   // sobre la mesa
    const P = m * .44 / (k === 'plato' ? 9 : 19) * 100, ty = H * (k === 'plato' ? .6 : .7);
    return {s: fondo + bkKn(`M-2 ${r1(ty)}H${r1(W + 2)}V${r1(H + 2)}H-2Z`) + bkKn(bkItem(k, cx, ty, P)), et: []};
  }
  const [alto, cen] = BK_ALTO[k], P = m * .44 / alto * 100, u = P / 100, gx = cx, gy = H * .47 - cen * u;
  const brazo = `M${r1(gx - 4 * u)} ${r1(gy + 3 * u)}L${r1(gx - 8 * u)} ${r1(H + 4)}H${r1(gx + 3.5 * u)}L${r1(gx + 4 * u)} ${r1(gy + 3 * u)}Z`;
  return {s: fondo + bkKn(bkItem(k, gx, gy, P)) + bkKn(brazo) + bkKn(bkRR(gx - 4.6 * u, gy - 2.2 * u, 9.2 * u, 6.6 * u, 2.6 * u))
    + bkLn(bkL([gx - 2.6 * u, gy - 2.2 * u], [gx - 2.6 * u, gy + .2 * u]) + bkL([gx - .2 * u, gy - 2.2 * u], [gx - .2 * u, gy + .2 * u]) + bkL([gx + 2.2 * u, gy - 2.2 * u], [gx + 2.2 * u, gy + .2 * u])), et: []};
}
// Vistas desde arriba
function bkArriba(k, x, y, s){
  switch (k) {
    case 'copa': case 'botella': return bkKn(bkC(x, y, 3.6 * s)) + bkLn(bkC(x, y, 2.2 * s));
    case 'lata': return bkKn(bkC(x, y, 2.8 * s)) + bkLn(bkC(x, y, 1.8 * s) + bkL([x - .6 * s, y - 1 * s], [x + .6 * s, y - 1 * s]));
    case 'pelota': return bkKn(bkC(x, y, 4.5 * s)) + bkLn(`M${r1(x - 4.5 * s)} ${r1(y)}Q${r1(x)} ${r1(y - 2.5 * s)} ${r1(x + 4.5 * s)} ${r1(y)}`);
    case 'taza': return bkLn(bkL([x + 3.4 * s, y - 1.2 * s], [x + 5.6 * s, y - 1.2 * s], [x + 5.6 * s, y + 1.2 * s], [x + 3.4 * s, y + 1.2 * s])) + bkKn(bkC(x, y, 3.6 * s)) + bkLn(bkC(x, y, 2.6 * s));
    case 'plato': return bkKn(bkC(x, y, 7 * s)) + bkLn(bkC(x, y, 5 * s) + bkC(x - 1.6 * s, y - 1 * s, 1.3 * s) + bkC(x + 1.8 * s, y + .4 * s, 1.3 * s) + bkC(x - .2 * s, y + 2 * s, 1.3 * s));
    case 'celular': return bkKn(bkRR(x - 2.8 * s, y - 5 * s, 5.6 * s, 10 * s, 1.2 * s)) + bkLn(bkR(x - 2 * s, y - 3.8 * s, 4 * s, 7.6 * s));
    case 'notebook': return bkKn(bkR(x - 9 * s, y - 8 * s, 18 * s, 2.2 * s)) + bkKn(bkR(x - 9 * s, y - 5.8 * s, 18 * s, 12 * s)) + bkLn(bkR(x - 7 * s, y - 4 * s, 14 * s, 5 * s) + bkR(x - 3 * s, y + 2 * s, 6 * s, 3 * s));
    case 'papel': return bkKn(bkR(x - 4.5 * s, y - 6 * s, 9 * s, 12 * s)) + bkLn(bkL([x - 3 * s, y - 3 * s], [x + 3 * s, y - 3 * s]) + bkL([x - 3 * s, y], [x + 3 * s, y]) + bkL([x - 3 * s, y + 3 * s], [x + 1 * s, y + 3 * s]));
    case 'regalo': return bkKn(bkR(x - 5 * s, y - 5 * s, 10 * s, 10 * s)) + bkLn(bkL([x, y - 5 * s], [x, y + 5 * s]) + bkL([x - 5 * s, y], [x + 5 * s, y]) + bkC(x - 1.3 * s, y - 1.3 * s, 1.3 * s) + bkC(x + 1.3 * s, y - 1.3 * s, 1.3 * s));
    case 'caja': return bkKn(bkR(x - 6 * s, y - 5 * s, 12 * s, 10 * s)) + bkLn(bkL([x, y - 5 * s], [x, y + 5 * s]));
    case 'bolsa': return bkKn(bkR(x - 6 * s, y - 3.5 * s, 12 * s, 7 * s)) + bkLn(`M${r1(x - 3 * s)} ${r1(y - 3.5 * s)}q${r1(3 * s)} ${r1(-4 * s)} ${r1(6 * s)} 0`);
    case 'microfono': return bkLn(bkL([x, y], [x + 4 * s, y + 6 * s])) + bkKn(bkC(x, y, 2 * s));
  }
  return '';
}
// Una persona vista desde arriba: los hombros, la cabeza y los brazos hacia adelante. rot: hacia dónde mira, en grados
function bkDesdeArriba(x, y, s, rot){
  const brazos = bkL([-3.7 * s, -.6 * s], [-3.1 * s, -6.2 * s]) + bkL([3.7 * s, -.6 * s], [3.1 * s, -6.2 * s]);
  return `<g transform="translate(${r1(x)} ${r1(y)}) rotate(${rot})">${bkLn(brazos)}${bkKn(bkC(-3.1 * s, -6.6 * s, .9 * s) + bkC(3.1 * s, -6.6 * s, .9 * s))}`
    + `${bkKn(`M${r1(-4.6 * s)} 0a${r1(4.6 * s)} ${r1(2.3 * s)} 0 1 0 ${r1(9.2 * s)} 0a${r1(4.6 * s)} ${r1(2.3 * s)} 0 1 0 ${r1(-9.2 * s)} 0z`)}${bkKn(bkC(0, .3 * s, 2.4 * s))}</g>`;
}
// Desde arriba (cenital): la mesa con lo que hay encima y la gente alrededor, o la gente en el piso
function bkCenital(b, W, H){
  const vert = H / W > 1.5, s = Math.min(W, H) / 60, et = [];
  const items = b.cosas.filter(c => BK_MANO.includes(c) || c === 'plato' || c === 'notebook').slice(0, 4);
  const mesa = items.length || b.cosas.some(c => ['mesa', 'escritorio', 'barra', 'mostrador'].includes(c));
  const G = b.gente.slice(0, 4), n = G.length;
  let out = '';
  if (mesa) {
    const tx = W * .12, ty = H * (vert ? .22 : .16), tw = W * .76, th = H * (vert ? .56 : .68);
    out += bkKn(bkRR(tx, ty, tw, th, 3 * s)) + `<g class="f">${bkLn(bkL([tx + tw * .1, ty + th * .25], [tx + tw * .42, ty + th * .25]) + bkL([tx + tw * .58, ty + th * .78], [tx + tw * .9, ty + th * .78]))}</g>`;
    const lug = [[[.5, 1]], [[.5, 1], [.5, 0]], [[.3, 1], [.7, 1], [.5, 0]], [[.3, 1], [.7, 1], [.3, 0], [.7, 0]]][n - 1] || [];
    // lo que hay en la mesa, repartido (si hay gente, cerca de sus manos)
    items.forEach((k, i) => {
      const fx = items.length === 1 ? .5 : .22 + .56 * i / (items.length - 1), fy = items.length > 2 ? (i % 2 ? .38 : .62) : .5;
      out += bkArriba(k, tx + tw * fx, ty + th * fy, s);
    });
    lug.forEach(([fx, abajo], i) => {
      const x = tx + tw * fx, y = abajo ? ty + th + 1.2 * s : ty - 1.2 * s;
      out += bkDesdeArriba(x, y, s * (G[i].edad === 'nene' ? .8 : 1.1), abajo ? 0 : 180); et.push([x, abajo ? y - 4 * s : y - 4 * s, G[i].n]);
    });
  } else {
    out += `<g class="f">${bkLn([.2, .5, .8].map((f, i) => bkL([W * .08 + i * 7 * s, H * f], [W * .08 + i * 7 * s + 14 * s, H * f])).join('') + bkL([W * .7, H * .3], [W * .86, H * .3]))}</g>`;
    G.forEach((p, i) => { const x = W / 2 + (i - (n - 1) / 2) * 13 * s, y = H * .52 + (i % 2 ? 5 * s : -5 * s); out += bkDesdeArriba(x, y, s * (p.edad === 'nene' ? .95 : 1.3), 0); et.push([x, y - 6 * s, p.n]); });
  }
  for (let k = 0; k < Math.min(b.extras || 0, 4); k++) out += `<g class="x">${bkDesdeArriba(W * (k % 2 ? .9 : .1), H * (.15 + .7 * (k >> 1)), s * .9, k % 2 ? -90 : 90)}</g>`;
  return {s: out, et};
}
// La cámara se mueve: una flecha de costado, o hacia adentro / afuera desde las esquinas
function bkMueve(m, W, H){
  if (!m) return '';
  const s = Math.min(W, H) / 100;
  const flecha = (x1, y1, x2, y2) => { const a = Math.atan2(y2 - y1, x2 - x1), l = 5 * s;
    return bkL([x1, y1], [x2, y2]) + bkL([x2 - l * Math.cos(a - .5), y2 - l * Math.sin(a - .5)], [x2, y2], [x2 - l * Math.cos(a + .5), y2 - l * Math.sin(a + .5)]); };
  let d = '';
  if (m === 'izq' || m === 'der') { const y = H - 7 * s, a = W / 2 - 14 * s, c = W / 2 + 14 * s; d = m === 'der' ? flecha(a, y, c, y) : flecha(c, y, a, y); }
  else [[0, 0], [W, 0], [0, H], [W, H]].forEach(([x, y]) => {
    const dx = x ? -1 : 1, dy = y ? -1 : 1, p = [x + dx * 6 * s, y + dy * 6 * s], q = [x + dx * 15 * s, y + dy * 15 * s];
    d += m === 'acerca' ? flecha(p[0], p[1], q[0], q[1]) : flecha(q[0], q[1], p[0], p[1]);
  });
  return `<path class="h" d="${d}"/><path class="mva" d="${d}"/>`;
}
/* Lente ojo de pez (cámara de timbre, mirilla, cámara de seguridad). La escena se dibuja más grande y se
   curva adentro de un círculo: lo del centro se agranda (la persona pegada a la cámara), lo de los bordes
   se achica y las rectas se doblan hacia afuera. Las esquinas, fuera del círculo, quedan rayadas (oscuras). */
const BK_OJO_K = 1.45, BK_OJO_A = 1.6;   // cuánto más se ve que con una cámara normal, y cuánto se curva
function bkOjoMapa(W, H, W0, H0){
  const R = Math.hypot(W, H) / 2 * .8, rc = Math.max(W0, H0) / 2, th = Math.tanh(BK_OJO_A);
  return {R, cx: W / 2, cy: H / 2, f: (x, y) => {
    const dx = x - W0 / 2, dy = y - H0 / 2, d = Math.hypot(dx, dy);
    if (d < 1e-6) return [W / 2, H / 2];
    const k = R * Math.tanh(BK_OJO_A * d / rc) / th / d;
    return [W / 2 + dx * k, H / 2 + dy * k];
  }};
}
// Un arco de un trazo SVG, en puntos
function bkArco(x1, y1, rx, ry, phi, fa, fs, x2, y2, paso){
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry) return [[x2, y2]];
  const cp = Math.cos(phi), sp = Math.sin(phi), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const xp = cp * dx + sp * dy, yp = -sp * dx + cp * dy, L = xp * xp / (rx * rx) + yp * yp / (ry * ry);
  if (L > 1) { rx *= Math.sqrt(L); ry *= Math.sqrt(L); }
  const den = rx * rx * yp * yp + ry * ry * xp * xp;
  let co = den ? Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den)) : 0;
  if (fa === fs) co = -co;
  const cxp = co * rx * yp / ry, cyp = -co * ry * xp / rx;
  const cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const ux = (xp - cxp) / rx, uy = (yp - cyp) / ry, t1 = ang(1, 0, ux, uy);
  let dt = ang(ux, uy, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
  const m = Math.max(2, Math.ceil(Math.abs(dt) * Math.max(rx, ry) / paso)), out = [];
  for (let k = 1; k <= m; k++) { const t = t1 + dt * k / m, ex = rx * Math.cos(t), ey = ry * Math.sin(t); out.push([cp * ex - sp * ey + cx, sp * ex + cp * ey + cy]); }
  return out;
}
// Un trazo SVG pasado a puntos (rectas, curvas y arcos en tramitos), movido con P y vuelto a escribir
function bkCurvaD(d, P, paso){
  const tk = String(d).match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) || [];
  const subs = [];
  let s = null, i = 0, c = '', x = 0, y = 0, x0 = 0, y0 = 0, px = 0, py = 0, pc = '';
  const num = () => +tk[i++] || 0;
  const nuevo = () => { if (!s || s.z) { s = {p: [[x, y]], z: false}; subs.push(s); } };
  const linea = (x1, y1) => { nuevo(); const m = Math.max(1, Math.ceil(Math.hypot(x1 - x, y1 - y) / paso)); for (let k = 1; k <= m; k++) s.p.push([x + (x1 - x) * k / m, y + (y1 - y) * k / m]); x = x1; y = y1; };
  const curva = Q => {
    nuevo(); const A = [[x, y], ...Q]; let L = 0;
    for (let k = 1; k < A.length; k++) L += Math.hypot(A[k][0] - A[k - 1][0], A[k][1] - A[k - 1][1]);
    const m = Math.max(2, Math.ceil(L / paso));
    for (let k = 1; k <= m; k++) {
      const t = k / m, u = 1 - t;
      s.p.push(A.length === 3 ? [u * u * A[0][0] + 2 * u * t * A[1][0] + t * t * A[2][0], u * u * A[0][1] + 2 * u * t * A[1][1] + t * t * A[2][1]]
        : [u * u * u * A[0][0] + 3 * u * u * t * A[1][0] + 3 * u * t * t * A[2][0] + t * t * t * A[3][0], u * u * u * A[0][1] + 3 * u * u * t * A[1][1] + 3 * u * t * t * A[2][1] + t * t * t * A[3][1]]);
    }
    [x, y] = A[A.length - 1];
  };
  while (i < tk.length) {
    if (/^[A-Za-z]$/.test(tk[i])) c = tk[i++]; else if (!c) { i++; continue; }
    const C = c.toUpperCase(), ox = c === C ? 0 : x, oy = c === C ? 0 : y;
    if (C === 'M') { x = x0 = num() + ox; y = y0 = num() + oy; s = {p: [[x, y]], z: false}; subs.push(s); c = c === 'm' ? 'l' : 'L'; pc = 'M'; continue; }
    if (C === 'Z') { if (s && !s.z) { if (x !== x0 || y !== y0) linea(x0, y0); s.z = true; } x = x0; y = y0; pc = 'Z'; continue; }
    if (C === 'L') linea(num() + ox, num() + oy);
    else if (C === 'H') linea(num() + ox, y);
    else if (C === 'V') linea(x, num() + oy);
    else if (C === 'Q' || C === 'T') {
      const q = C === 'Q' ? [num() + ox, num() + oy] : pc === 'Q' ? [2 * x - px, 2 * y - py] : [x, y], e = [num() + ox, num() + oy];
      [px, py] = q; curva([q, e]); pc = 'Q'; continue;
    } else if (C === 'C' || C === 'S') {
      const c1 = C === 'C' ? [num() + ox, num() + oy] : pc === 'C' ? [2 * x - px, 2 * y - py] : [x, y], c2 = [num() + ox, num() + oy], e = [num() + ox, num() + oy];
      [px, py] = c2; curva([c1, c2, e]); pc = 'C'; continue;
    } else if (C === 'A') {
      const rx = num(), ry = num(), ph = num(), fa = num(), fs = num(), ex = num() + ox, ey = num() + oy;
      nuevo(); bkArco(x, y, rx, ry, ph * Math.PI / 180, fa, fs, ex, ey, paso).forEach(q => s.p.push(q)); x = ex; y = ey;
    } else { i++; continue; }
    pc = C;
  }
  return subs.filter(q => q.p.length > 1).map(q => 'M' + q.p.map(([a, b]) => { const [u, v] = P(a, b); return r1(u) + ' ' + r1(v); }).join('L') + (q.z ? 'Z' : '')).join('');
}
// Todo el dibujo curvado con F: cada trazo y cada círculo, teniendo en cuenta los grupos movidos o girados
function bkCurvar(svg, F, paso){
  const st = [[1, 0, 0, 1, 0, 0]];
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const trDe = t => {
    let M = [1, 0, 0, 1, 0, 0];
    for (const [, f, a] of t.matchAll(/(translate|rotate|scale)\(([^)]*)\)/g)) {
      const v = a.split(/[\s,]+/).filter(Boolean).map(Number);
      if (f === 'translate') M = mul(M, [1, 0, 0, 1, v[0] || 0, v[1] || 0]);
      else if (f === 'scale') M = mul(M, [v[0], 0, 0, v.length > 1 ? v[1] : v[0], 0, 0]);
      else { const r = (v[0] || 0) * Math.PI / 180; M = mul(M, [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]); }
    }
    return M;
  };
  return svg.replace(/<(\/?)(g|path|circle)\b([^>]*?)(\/?)>/g, (all, cierra, tag, at) => {
    if (tag === 'g') {
      if (cierra) { if (st.length > 1) st.pop(); return all; }
      const t = at.match(/\stransform="([^"]*)"/), M = st[st.length - 1];
      st.push(t ? mul(M, trDe(t[1])) : M);
      return t ? `<g${at.replace(t[0], '')}>` : all;
    }
    const M = st[st.length - 1], P = (a, b) => F(M[0] * a + M[2] * b + M[4], M[1] * a + M[3] * b + M[5]);
    if (tag === 'circle') {
      const v = k => +((at.match(new RegExp(`\\s${k}="([^"]*)"`)) || [])[1] || 0);
      return `<path${at.replace(/\s(cx|cy|r)="[^"]*"/g, '')} d="${bkCurvaD(bkC(v('cx'), v('cy'), v('r')), P, paso)}"/>`;
    }
    return all.replace(/\sd="([^"]*)"/, (_, d) => ` d="${bkCurvaD(d, P, paso)}"`);
  });
}
// La composición de siempre (amplio, medio, primer plano, detalle, sobre el hombro, desde arriba)
function bkComponer(b, W, H, noche, id){
  const n = b.gente.length;
  let r = null;
  if (b.desde === 'arriba') r = bkCenital(b, W, H);
  else if (b.plano === 'detalle') r = bkDetalle(b, W, H, noche, id);
  if (!r && n >= 2 && (b.adelante || b.desde === 'hombro' || b.desde === 'perfil' && b.plano !== 'amplio')) r = bkHombro(b, W, H, noche, id);
  if (!r && b.plano !== 'amplio') r = bkCerca(b, W, H, noche, id);
  if (!r) r = bkAmplio(b, W, H, noche, id);
  return r;
}
let BKN = 0;
function bocetoSVG(g, b, noche, o = {}){
  const [W, H] = BK_DIM[g.formato] || BK_DIM['9:16'];
  const id = 'bk' + (++BKN);
  let r, defs = '';
  if (b.lente === 'ojo') {
    // Con ojo de pez no hay detalle de una cosa sola: la persona, pegada a la cámara
    const bo = b.plano === 'detalle' && b.gente.length ? Object.assign({}, b, {plano: 'primer'}) : b;
    const W0 = W * BK_OJO_K, H0 = H * BK_OJO_K, O = bkOjoMapa(W, H, W0, H0), r0 = bkComponer(bo, W0, H0, noche, id);
    const circ = bkC(O.cx, O.cy, O.R), sp = Math.min(W, H) / 34;
    let rayas = '';
    for (let t = sp / 2; t < W + H; t += sp) rayas += bkL([t, 0], [t - H, H]);
    r = {s: `<g clip-path="url(#${id}-o)">${bkCurvar(r0.s, O.f, 3)}</g><g class="vg" clip-path="url(#${id}-v)"><path d="${rayas}"/></g><path class="ojo" d="${circ}"/>`,
      et: r0.et.map(([x, y, t]) => [...O.f(x, y), t])};
    defs = `<clipPath id="${id}-o"><path d="${circ}"/></clipPath><clipPath id="${id}-v"><path clip-rule="evenodd" d="M0 0H${W}V${H}H0Z${circ}"/></clipPath>`;
  } else r = bkComponer(b, W, H, noche, id);
  const m = Math.min(W, H);
  // Con o.etiquetas, el nombre arriba de cada persona: para que el organizador revise el dibujo
  let et = '';
  if (o.etiquetas) {   // si dos nombres quedan muy juntos, uno va más arriba para que no se pisen
    const L = r.et.filter(x => x[2]).map(([x, y, t]) => ({x: Math.min(W - 26, Math.max(26, x)), y: Math.max(12, y), t})).sort((a, c) => a.x - c.x);
    L.forEach((l, i) => { const a = L[i - 1]; if (a && l.x - a.x < (a.t.length + l.t.length) * 3.4 + 6 && Math.abs(l.y - a.y) < 12) l.y = Math.max(12, a.y - 13) === a.y ? a.y + 13 : a.y - 13; });
    et = L.map(l => `<text class="et" x="${r1(l.x)}" y="${r1(l.y)}" text-anchor="middle">${esc(l.t)}</text>`).join('');
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Boceto de la escena"><defs><filter id="${id}-d" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${r1(m / 110)}"/></filter>`
    + `<filter id="${id}-f" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="${r1(m / 260)}"/></filter>${defs}</defs>${r.s}${bkMueve(b.mueve, W, H)}${et}</svg>`;
}
// "Igual a la escena 1": el dibujo es el de esa escena
function bkRef(g, e){
  let r = e;
  if (!e.bkIgual && igualNum(e.imagen)) { const x = g.escenas[igualNum(e.imagen) - 1]; if (x && x !== e) r = x; }
  for (let k = 0; k < 4 && r.bkIgual; k++) { const x = byId(g.escenas, r.bkIgual); if (!x || x === r || x === e) break; r = x; }
  return r;
}
const BK_ADENTRO = ['casa', 'oficina', 'cocina', 'bar', 'local'];
const BK_SOLO_ADENTRO = ['cuadro', 'tele', 'lampara', 'heladera', 'estante', 'cama', 'sillon', 'escritorio'];
function bkDe(g, e){
  if (bkNada(g, e)) return null;   // pantalla en negro, un texto, un logo, o "sin imagen": no lleva dibujo
  const r = bkRef(g, e);
  let b = limpiaBoceto(r.boceto);
  if (!b) b = bocetoAuto(g, r);
  // Dibujos de antes, sin cámara: la cámara sale del plano de la escena
  else if (r.boceto.plano == null) Object.assign(b, camAuto(g, r, b.gente.map(p => p.n).filter(Boolean)));
  if (!b) return null;
  b.sin = b.sin || [];
  // Una escena en exterior pasa afuera: en la vereda, no en el living (salvo que tu Imagen diga otra cosa)
  if (r.ie === 'EXT' && BK_ADENTRO.includes(b.fondo) && !pick(KW_FONDO, normTxt(r.imagen))) {
    b.fondo = 'calle'; b.cosas = b.cosas.filter(c => !BK_SOLO_ADENTRO.includes(c));
  }
  bkEdades(g, r, b);
  Object.assign(b, bkPide(g, r, b));
  // Lo que pediste que no esté, no está
  b.cosas = b.cosas.filter(c => !b.sin.includes(c));
  if (b.sin.includes('gente')) b.extras = 0;
  if (b.sin.includes('fondo')) b.fondo = '';
  // Solo una cosa en la mano, sin nadie y sin lugar ("la pantalla del celular"): esa cosa de cerca
  if (!b.gente.length && !b.extras && !b.fondo && b.plano === 'amplio' && b.desde !== 'arriba' && b.cosas.some(c => BK_MANO.includes(c))) b.plano = 'detalle';
  return bkOjoCerca(b, normTxt(r.imagen));
}
// De noche: si la escena es de noche, o si tu Imagen lo dice ("de noche"); "de día" en la Imagen gana
function bkEsNoche(e){
  const t = normTxt(e.imagen);
  return /\b(de dia|a la manana|al mediodia|a la tarde)\b/.test(t) ? false : e.dn === 'NOCHE' || /\b(de noche|a la noche|noche|nocturn\w*)\b/.test(t);
}
const fmtBk = f => f === '16:9' ? 'h' : f === '9:16' ? 'v' : 's';
function bocetoHTML(g, e, o = {}){
  const r = bkRef(g, e);
  if (bkNada(g, e)) {   // no lleva dibujo: el cuadro queda en blanco, del formato del video
    const [W, H] = BK_DIM[g.formato] || BK_DIM['9:16'], svg = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"></svg>`;
    return o.mini ? `<div class="bk bk--mini bk--nada" aria-hidden="true"><div class="bk__fr">${svg}</div></div>` : `<figure class="bk bk--nada"><div class="bk__fr">${svg}</div></figure>`;
  }
  let b = bkDe(g, e);
  if (!b) return '';
  b = bkListo(b);
  const svg = bocetoSVG(g, b, bkEsNoche(r));
  if (o.mini) return `<div class="bk bk--mini" aria-hidden="true"><div class="bk__fr">${svg}</div></div>`;
  return `<figure class="bk"><div class="bk__fr">${svg}</div></figure>`;   // sin texto abajo: el cliente ve solo el dibujo
}
// El dibujo como imagen (fondo blanco, con los nombres), para que el organizador lo mire y diga si tiene sentido
const BK_CSS_PNG = 'svg{fill:none;stroke:#111;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}.k{fill:#fff}.o{fill:#111;stroke:none}.h{stroke:#fff;stroke-width:5}'
  + '.h2{stroke:#fff;stroke-width:3.5}.f{opacity:.45}.f .t2{opacity:.6}.f .luz{fill:#c90;stroke:none}.f .haz{stroke-dasharray:2 4}.pa{opacity:.6}.s{opacity:.8}.x{opacity:.45}'
  + '.dz{opacity:.6}.dz path,.dz circle{stroke-width:2.6}.mva{stroke:#c90;stroke-width:2}.et{fill:#d00;stroke:#fff;stroke-width:3;paint-order:stroke;font:700 11px sans-serif}.vg{opacity:.4}.ojo{stroke-width:2.2}';
function bkPNG(g, e){
  return new Promise(res => {
    try {
      const b = bkDe(g, e); if (!b) return res('');
      const [W, H] = BK_DIM[g.formato] || BK_DIM['9:16'], k = 2;
      const svg = bocetoSVG(g, bkListo(b), bkEsNoche(bkRef(g, e)), {etiquetas: true})
        .replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${W * k}" height="${H * k}" `)
        .replace(/<defs>/, `<style>${BK_CSS_PNG}</style><rect x="0" y="0" width="${W}" height="${H}" fill="#fff" stroke="none"/><defs>`);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = W * k; c.height = H * k;
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/png').split(',')[1] || '');
      };
      img.onerror = () => res('');
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    } catch (err) { res(''); }
  });
}
function escenaCli(g, e, i, o){
  const w = lugarOf(e), out = [];
  let aud = [], ult = '';
  const soltar = () => { if (aud.length) { const h = fmtAudio(aud.join('\n'), o); if (h) out.push(`<div class="cu__dlg">${h}</div>`); aud = []; } };
  pasosCli(e).forEach(({video, audio}) => {
    String(video || '').split('\n').forEach(raw => {
      const l = sinPlano(raw).trim(); if (!l) return;
      const m = l.match(/^([^:\[\]()*]{1,22}?)\s*:\s*(.*)$/), tg = m && TAGS.find(([re]) => re.test(m[1].trim()));
      const h = tg ? inl(m[2], o.int) : conPj(inl(l, o.int)); if (!h) return;
      const k = normTxt(l); if (k && k === ult) return;   // la misma acción en dos tomas seguidas: una sola vez
      ult = k; soltar();
      out.push(tg ? `<div class="ln tag"><span class="pill">${esc(tagN(tg[1], o))}</span><span class="say">${h}</span></div>` : `<p class="cu__acc">${h}</p>`);
    });
    String(audio || '').split('\n').forEach(l => { if (l.trim()) { aud.push(l); ult = ''; } });
  });
  soltar();
  const bk = bocetoHTML(g, e);
  return `<section class="esc esc--cli${bk ? ` esc--bk bk-${fmtBk(g.formato)}` : ''}" id="esc-${e.id}">
    <header class="esc__head">
      <div class="esc__num"><span class="lbl">Escena</span><b>${pad(i + 1)}</b></div>
      <div class="esc__titles"><h3 class="esc__t">${esc(e.titulo) || `Escena ${i + 1}`}</h3>${w ? `<div class="esc__w">${esc(w)}</div>` : ''}</div>
    </header>
    ${bk}
    ${out.length ? `<div class="cuento">${out.join('')}</div>` : ''}
  </section>`;
}
function firmaHTML(){
  return `<footer class="firma">${WM}<span>Edición y dirección audiovisual · chrismihura.com · @chrismihura</span></footer>`;
}
function readHTML(g, o){
  return `${coverRead(g, o)}${necRead(g, o)}
    <section class="escenas">${g.escenas.map((e, i) => escenaRead(g, e, i, o)).join('')}</section>
    ${firmaHTML()}`;
}
function vGuion(g){
  if (S.visor) return `<article class="doc doc--read">${readHTML(g, {int: S.visor.aud === 'e', cli: S.visor.aud !== 'e'})}</article>`;
  const vacio = !nTomas(g);
  const cli = S.verCliente;
  const bar = `<div class="note-bar">
      <p>${vacio ? '<b>Todavía no hay tomas.</b> Escribí en <b>Escribir</b> y tocá <b>Organizar</b>.'
        : cli ? '<b>Así lo ve tu cliente:</b> la historia contada simple, sin planos ni cámaras. Tus notas [entre corchetes] no aparecen.'
        : '<b>Así quedó tu guion.</b> Tocá cualquier toma para cambiarla.'}</p>
      ${vacio || cli ? '' : `<button class="btn-g btn-sm" data-act="organizar-todo" title="Vuelve a ordenar todas las escenas desde lo que escribiste">${ico(UI.spark)} Organizar de nuevo</button>`}
      <label class="switch"><input type="checkbox" data-act-change="ver-cliente" ${cli ? 'checked' : ''}><span></span>Ver como el cliente</label>
    </div>`;
  return `<article class="doc doc--read">${bar}${vacio || cli ? '' : timelineHTML(g)}${readHTML(g, {int: !cli, edit: !cli, cli})}</article>`;
}

/* ---- Plan de rodaje ----
   Como una lista de planos de rodaje: escena por escena y toma por toma, en el mismo orden del guion.
   En cada toma: con qué plano, cómo va la cámara, qué pasa y qué dicen. Nada más. */
const EDIT_ROD = () => !S.visor;
const lapiz = (act, attrs, label) => EDIT_ROD() ? `<button class="tbtn rod__ed" data-act="${act}" ${attrs} aria-label="${label}" title="${label}">${ico(UI.edit)}</button>` : '';
const seGraba = p => !!p && !NO_SE_GRABA.includes(p.enc);
function rodToma(g, e, ei, t, ti, ck){
  const p = byId(g.planos, t.plano), d = p ? planoTxt(p) : null, graba = seGraba(p);
  const tv = Object.assign({}, t, vaDe(t));
  const cam = graba ? [d.sop, d.mov, d.ang].filter(Boolean).join(SEP) : '';
  const donde = graba && p.lugar && p.lugar.trim() && normTxt(p.lugar) !== normTxt(e.lugar) ? p.lugar.trim() : '';
  const v = fmtVideo(tv.video, {int: true}), a = fmtAudio(tv.audio, {int: true});
  const on = graba && ck['t:' + t.id];
  const tg = EDIT_ROD() ? 'button' : 'div';
  return `<div class="rt${on ? ' done' : ''}" style="--pc:${p ? okColor(p.color) : 'var(--ink3)'}">
    <div class="rt__top"><span class="rt__n">Toma ${ei + 1}.${ti + 1}</span>${graba ? `<label class="rt__ck"><input class="cbx" type="checkbox" data-rod="t:${t.id}" ${on ? 'checked' : ''}><span>Grabada</span></label>` : p ? '<span class="rt__no">No se graba</span>' : ''}</div>
    <${tg} class="rt__in"${EDIT_ROD() ? ` data-act="toma-edit" data-esc="${e.id}" data-toma="${t.id}" title="Tocá para cambiar esta toma"` : ''}>
      <div class="rt__pl"><span class="rt__fr">${frameSVG(p ? p.enc : '', g.formato)}</span>
        <div class="rt__pt"><b>${p ? esc(pNom(p)) : 'Sin plano'}</b>${cam ? `<span>${esc(cam)}</span>` : ''}${p && !graba ? `<span>${p.enc === 'arch' ? 'Material que ya existe' : 'Se arma en edición'}</span>` : ''}${!p ? '<span>Tocá para elegirlo</span>' : ''}${p && p.det ? `<em>${inl(p.det, true)}</em>` : ''}${donde ? `<small>Se graba en: ${esc(donde)}</small>` : ''}</div></div>
      <div class="rt__body">${v ? `<div class="rt__v">${v}</div>` : ''}${a ? `<div class="rt__a">${a}</div>` : ''}${!v && !a ? '<div class="rt__v dash">Sin descripción todavía.</div>' : ''}</div>
    </${tg}>
  </div>`;
}
function rodEsc(g, e, ei, ck){
  const w = lugarOf(e), bk = bocetoHTML(g, e, {mini: true});
  return `<section class="rs" id="rod-${e.id}">
    <header class="rs__head${bk ? ` rs__head--bk bk-${fmtBk(g.formato)}` : ''}">${bk}<div class="rs__t"><span class="lbl">Escena ${ei + 1}</span><h3>${esc(e.titulo) || `Escena ${ei + 1}`}</h3>${w ? `<span class="rs__w">${esc(w)}</span>` : ''}</div>${lapiz('esc-edit', `data-esc="${e.id}"`, 'Editar la escena: nombre, lugar, interior o exterior')}</header>
    ${e.tomas.length ? e.tomas.map((t, ti) => rodToma(g, e, ei, t, ti, ck)).join('') : '<p class="rs__vacia">Esta escena todavía no está organizada.</p>'}
  </section>`;
}
function rodajeHTML(g){
  const ck = checks(g.id);
  const all = g.escenas.flatMap(e => e.tomas).filter(t => seGraba(byId(g.planos, t.plano)));
  const done = all.filter(t => ck['t:' + t.id]).length;
  const nec = NEC.flatMap(n => g.necesitamos[n.id].filter(it => it.t.trim()).map(it => ({n, it})));
  return `<div class="rod">
    <header class="rod__head"><span class="lbl">Plan de rodaje${g.fecha || okHora(g.hora) ? ' · ' + esc(diaHora(g.fecha, g.hora)) : ''}</span><h2 class="h2">${titleMix(g.titulo)}</h2>
      ${all.length ? `<div class="rod__prog"><div class="rod__bar"><i style="width:${(done / all.length * 100).toFixed(1)}%"></i></div><span>${done} de ${all.length} tomas grabadas</span></div>` : ''}
      <p class="rod__intro">Escena por escena, en el orden del guion. En cada toma: el plano, cómo va la cámara, qué pasa y qué dicen.${EDIT_ROD() ? ' Tocá una toma para corregirla.' : ''}</p>
    </header>
    ${nec.length ? `<section class="rod__nec"><h3 class="rod__h3">Antes de arrancar</h3><ul class="chk">${nec.map(({n, it}) => `<li><label><input class="cbx" type="checkbox" data-rod="n:${it.id}" ${ck['n:' + it.id] ? 'checked' : ''}><span><small>${n.n}</small>${inl(it.t, true)}</span></label></li>`).join('')}</ul></section>` : ''}
    ${g.escenas.some(e => e.tomas.length) ? g.escenas.map((e, ei) => rodEsc(g, e, ei, ck)).join('')
      : '<p class="empty">Todavía no hay tomas. Cuando organices el guion, el plan de rodaje se arma solo.</p>'}
  </div>`;
}
function vRodaje(g){ return `<article class="doc doc--narrow">${rodajeHTML(g)}</article>`; }

/* ---- Libretos ---- */
/* Todo lo que se dice, en orden, escena por escena: el machete para pasarle la letra a cada actor.
   Sale de las tomas; si una escena todavía no está organizada (o cambió el texto después), sale de
   lo que escribiste. También toma los diálogos que quedaron en "lo que se ve" por error. */
const NO_HABLA = /^(c[aá]mara|encuadre|plano|toma|tomas|escena|detalle|inserto|lugar|locaci[oó]n|luz|luces|foco|lente|[aá]ngulo|movimiento|transici[oó]n|corte|video|imagen|acci[oó]n|fondo|ambiente|gr[aá]fica|fin|final|inicio|nota|notas|ojo|exterior|interior|ext|int|d[ií]a|noche|primer plano|plano general|plano medio)\b/i;
const habla = l => (l.k === 'dlg' || l.k === 'vo' || l.k === 'q') && String(l.body).trim() && !(l.k === 'dlg' && NO_HABLA.test(String(l.who || '').trim()));
function dialogs(g){
  const out = [];
  const add = (e, ei, l) => out.push({e, ei, k: l.k, who: l.k === 'q' ? 'Pregunta' : (l.who || 'Voz en off'), body: l.body});
  g.escenas.forEach((e, ei) => {
    const viejo = !e.tomas.length || (e.org && e.org !== hash(e.borrador));
    if (viejo) { String(e.borrador || '').split('\n').map(parseLine).filter(habla).forEach(l => add(e, ei, l)); return; }
    e.tomas.forEach(t => {
      const au = String(t.audio || '').split('\n').map(parseLine).filter(habla);
      const ya = new Set(au.map(l => normTxt(unq(l.body))));
      String(t.video || '').split('\n').forEach(v => {
        const d = dashLine(v), l = parseLine(d);
        if (habla(l) && (d !== v.trim() || /^["“«]/.test(String(l.body).trim())) && !ya.has(normTxt(unq(l.body)))) add(e, ei, l);
      });
      au.forEach(l => add(e, ei, l));
    });
  });
  return out;
}
// En el libreto va solo lo que se dice: sin acotaciones, notas, escenas ni planos (es el machete para los actores)
const libTexto = body => unq(body).replace(/\[[^\]]*\]/g, ' ').replace(/\(([^()]+)\)/g, ' ').replace(/\s{2,}/g, ' ').replace(/\s+([.,;:!?…])/g, '$1').replace(COMI, '').trim();
function libLine(x, o, cont){
  const t = libTexto(x.body); if (!t) return '';
  return `<div class="lib__ln ${x.k === 'vo' ? 'vo' : ''}${cont ? ' cont' : ''}"><span class="who" style="--c:${x.k === 'q' ? 'transparent' : spkC(x.who)}">${esc(x.who)}${x.k === 'vo' ? '<em>VO</em>' : ''}</span><span class="say">“${inl(t, false)}”</span></div>`;
}
const libEsc = () => '';   // el libreto es solo lo que se dice: nada de escenas, lugares ni planos
function libretosHTML(g, o = {}){
  const ls = dialogs(g);
  const head = `<header class="lib__head"><span class="lbl">Libretos</span><h2 class="h2">${titleMix(g.titulo)}</h2></header>`;
  if (!ls.some(x => libTexto(x.body))) return `<div class="lib">${head}<p class="empty">Todavía no hay diálogos. Cuando el guion tenga líneas como <code>Sergio: Hola</code>, aparecen acá separadas por personaje.</p></div>`;
  const whos = []; const seen = new Set();
  ls.forEach(x => { const k = x.who.toLowerCase(); if (!seen.has(k)) { seen.add(k); whos.push({k, name: x.who, q: x.k === 'q'}); } });
  const sel = o.all ? 'todos' : (whos.some(w => w.k === S.lib) ? S.lib : 'todos');
  const pills = o.all ? '' : `<div class="lib__pills"><button class="lib__pill ${sel === 'todos' ? 'on' : ''}" data-act="lib" data-who="todos">Todo el diálogo</button>${whos.map(w => `<button class="lib__pill ${sel === w.k ? 'on' : ''}" data-act="lib" data-who="${esc(w.k)}" style="--c:${w.q ? 'transparent' : spkC(w.name)}"><i></i>${esc(w.name)}</button>`).join('')}</div>`;
  let body = '';
  if (sel === 'todos') {
    let last = null, prev = '';
    ls.forEach(x => {
      if (x.e !== last) { if (last) body += '</section>'; body += `<section class="lib__sc">${libEsc(x)}`; last = x.e; prev = ''; }
      const k = x.k + '|' + x.who.toLowerCase(), h = libLine(x, o, k === prev);
      if (h) { body += h; prev = k; }
    });
    if (last) body += '</section>';
  } else {
    let last = null;
    ls.forEach((x, i) => {
      if (x.who.toLowerCase() !== sel) return;
      const h = libLine(x, o); if (!h) return;
      if (x.e !== last) { if (last) body += '</section>'; body += `<section class="lib__sc">${libEsc(x)}`; last = x.e; }
      let cue = null;
      // la línea justo antes (si es tuya, no hace falta el pie)
      for (let j = i - 1; j >= 0 && ls[j].e === x.e; j--) { if (!libTexto(ls[j].body)) continue; if (ls[j].who.toLowerCase() !== sel) cue = ls[j]; break; }
      body += `<div class="lib__item">${cue ? `<div class="lib__cue"><span>Antes</span><span>${esc(cue.who)}: “${inl(libTexto(cue.body), false)}”</span></div>` : ''}${h}</div>`;
    });
    if (last) body += '</section>';
  }
  return `<div class="lib">${head}${pills}${body}</div>`;
}
function vLibretos(g){ return `<article class="doc doc--narrow">${libretosHTML(g, {int: !S.visor || S.visor.aud === 'e'})}</article>`; }

/* ---- Marco general ---- */
const VIEWS = [['escribir', 'Escribir'], ['guion', 'Guion'], ['rodaje', 'Rodaje'], ['libretos', 'Libretos']];
function listHTML(){
  const q = (S.q || '').toLowerCase().trim();
  const list = [...S.guiones].sort((a, b) => b.editado - a.editado).filter(g => !q || `${g.cliente} ${g.titulo} ${g.tipo}`.toLowerCase().includes(q));
  if (!S.guiones.length) return '<p class="side__empty">Todavía no tenés guiones.</p>';
  if (!list.length) return `<p class="side__empty">Nada con “${esc(S.q)}”.</p>`;
  return list.map(g => `<button class="gi ${g.id === S.cur ? 'on' : ''}" data-act="open" data-id="${g.id}"><span class="gi__cli">${esc(g.cliente || 'Sin cliente')}</span><span class="gi__tit">${esc(g.titulo || 'Sin título')}</span><span class="gi__meta">${esc(g.tipo)} · ${ago(g.editado)}</span></button>`).join('');
}
const SECC = {guiones: ['Guiones', 'guion', 'Nuevo guion'], pres: ['Presupuestos', 'presupuesto', 'Nuevo presupuesto'], fac: ['Facturas', 'factura', 'Nueva factura']};
function sideHTML(){
  const P = PM(), X = SECC[S.modo] || SECC.guiones;
  return `<div class="side__brand"><button class="side__home" data-act="inicio" title="Volver al inicio">${WM}<span class="side__app">${X[0]}</span></button>
      <button class="ico side__inicio" data-act="inicio" aria-label="Volver al inicio" title="Volver al inicio">${ico(UI.home)}</button></div>
    <nav class="seg side__modo" aria-label="Sección">${Object.entries(SECC).map(([m, x]) => `<button class="${S.modo === m ? 'on' : ''}" data-act="modo" data-m="${m}">${x[0]}</button>`).join('')}</nav>
    <button class="btn-y side__new" data-act="${P ? 'new-p' : 'new'}">${ico(UI.plus)} ${X[2]}</button>
    <input class="side__search" data-search placeholder="Buscar por cliente o ${P ? 'proyecto' : 'título'}" value="${esc(S.q)}" autocomplete="off" aria-label="Buscar">
    <nav class="side__list" id="side-list">${P ? listPHTML() : listHTML()}</nav>`;
}
function topHTML(g){
  return `<button class="ico top__back" data-act="lista" aria-label="Mis guiones">${ico(UI.back)}</button>
    <div class="top__crumb"><span>${esc(g.cliente || 'Sin cliente')}</span><b>${esc(g.titulo || 'Sin título')}</b></div>
    <nav class="seg">${VIEWS.map(([v, n]) => `<button class="${S.view === v ? 'on' : ''}" data-act="view" data-v="${v}">${n}</button>`).join('')}</nav>
    <div class="top__right"><span class="save" id="save">Guardado</span>
      <button class="ico" data-act="more" aria-label="Más opciones">${ico(UI.more)}</button>
      <button class="btn-y top__share" data-act="share" aria-label="Compartir">${ico(UI.share)}<span>Compartir</span></button></div>`;
}
function tabbarHTML(views){
  return `<nav class="tabbar">${views.map(([v, n]) => `<button class="${S.view === v ? 'on' : ''}" data-act="view" data-v="${v}">${ico(UI[v])}<span>${n}</span></button>`).join('')}</nav>`;
}
function mainHTML(g){
  if (S.view === 'guion') return vGuion(g);
  if (S.view === 'rodaje') return vRodaje(g);
  if (S.view === 'libretos') return vLibretos(g);
  return vEscribir(g);
}
function visorHTML(g){
  const aud = S.visor.aud;
  const views = aud === 'e' ? [['guion', 'Guion'], ['rodaje', 'Rodaje'], ['libretos', 'Libretos']] : [];
  return `<header class="vbar">${WM}
      ${views.length ? `<nav class="seg">${views.map(([v, n]) => `<button class="${S.view === v ? 'on' : ''}" data-act="view" data-v="${v}">${n}</button>`).join('')}</nav>` : ''}
      <div class="vbar__r"><button class="btn-y" data-act="pdf" data-aud="${aud}">Descargar PDF</button></div></header>
    <main id="main">${mainHTML(g)}</main>
    <footer class="vfoot">${WM}<span>Edición y dirección audiovisual</span><a href="https://chrismihura.com" target="_blank" rel="noopener">chrismihura.com</a></footer>
    ${views.length ? tabbarHTML(views) : ''}`;
}
function welcomeHTML(){
  return `<div class="welcome welcome--in"><span class="side__app">Guiones</span>
    <h1>Tu primer <i>guion</i></h1>
    <p>Escribí libre, tocá Organizar y queda armado en tomas, con su plano y su cámara. Después lo compartís con el cliente o con tu equipo.</p>
    <div class="welcome__row"><button class="btn-y" data-act="new">${ico(UI.plus)} Nuevo guion</button><button class="btn-g" data-act="import">Importar una copia</button></div></div>`;
}
/* Sección elegida pero nada abierto: en la compu se elige de la lista de la izquierda (en el celular se ve la lista) */
function pickHTML(P){
  if (!(P ? S.pres.filter(enModo) : S.guiones).length) return P ? presEmptyHTML() : welcomeHTML();
  const X = P ? SECC[S.modo] : SECC.guiones, F = S.modo === 'fac';
  return `<div class="welcome welcome--in"><span class="side__app">${X[0]}</span>
    <h1>Elegí ${F ? 'una' : 'un'} <i>${X[1]}</i></h1>
    <p>Abrila desde la lista de la izquierda, o empezá una nueva.</p>
    <div class="welcome__row"><button class="btn-y" data-act="${P ? 'new-p' : 'new'}">${ico(UI.plus)} ${X[2]}</button></div></div>`
    .replace('Abrila desde la lista de la izquierda, o empezá una nueva.', F ? 'Abrila desde la lista de la izquierda, o empezá una nueva.' : 'Abrilo desde la lista de la izquierda, o empezá uno nuevo.');
}
/* Inicio: lo primero que se ve al entrar */
function inicioHTML(){
  const card = (m, icon, t, txt, arr, varios) => {
    const u = newest(arr), k = arr.length;
    return `<button class="ini__card" data-act="modo" data-m="${m}">
      <span class="ini__top"><span class="ini__ico">${ico(icon)}</span><span class="ini__n">${k}</span></span>
      <b>${t}</b><span class="ini__txt">${txt}</span>
      <span class="ini__meta"><span>${k ? `${m === 'fac' ? 'Última' : 'Último'}: ${esc((m === 'guiones' ? u.cliente || u.titulo : u.cliente || u.proyecto) || 'Sin nombre')} · ${ago(u.editado)}` : `Todavía no hay ${varios}`}</span>${ico(UI.go)}</span></button>`;
  };
  return `<div class="welcome ini">${WM}<span class="side__app">Admin</span>
    <h1>Hola, <i>Christophe</i></h1>
    <p>¿Qué querés armar hoy?</p>
    <div class="ini__cards">
      ${card('guiones', UI.claq, 'Guiones', 'La idea, las tomas y el rodaje, listos para compartir.', S.guiones, 'guiones')}
      ${card('pres', UI.pres, 'Presupuestos', 'En dólares y en pesos con el dólar blue, en PDF.', S.pres.filter(p => !isF(p)), 'presupuestos')}
      ${card('fac', UI.fac, 'Facturas', 'Para cobrar un trabajo ya hecho. El total se calcula solo.', S.pres.filter(isF), 'facturas')}
    </div>
    <div class="ini__foot"><a class="lnk" href="https://chrismihura.com">Ir a chrismihura.com</a>${S.user ? '<button class="lnk" data-act="logout">Cerrar sesión</button>' : ''}</div></div>`;
}
function loadingHTML(){
  return `<div class="welcome">${WM}<span class="side__app">Admin</span><p class="loading">${esc(S.loadNote || (S.auth === 'dentro' ? 'Abriendo…' : 'Cargando…'))}</p></div>`;
}
function landingHTML(){
  return `<div class="welcome">${WM}<span class="side__app">Admin</span>
    <h1>Guiones y <i>presupuestos</i></h1>
    <p>Acá armo los guiones, presupuestos y facturas de mis trabajos. Si te pasaron el link de un guion, abrilo desde ahí.</p>
    <div class="welcome__row"><a class="btn-g" href="https://chrismihura.com">Ir a chrismihura.com</a></div>
    <button class="welcome__login" data-act="login">Entrar con Google</button></div>`;
}
function messageHTML(t){
  return `<div class="welcome">${WM}<span class="side__app">Guiones</span><p class="loading">${esc(t)}</p></div>`;
}

function render(){
  closePop();
  document.body.classList.toggle('paper', S.theme === 'papel');
  const app = $('#app');
  if (S.visor) {
    const g = cur(); prep(g); setFmt(g);
    document.body.classList.add('visor', 'has-tabs');
    document.body.classList.toggle('has-tabs', S.visor.aud === 'e');
    app.innerHTML = visorHTML(g); afterRender(); return;
  }
  if (S.auth === 'fuera') { document.body.classList.remove('has-tabs', 'show-list', 'pres'); app.innerHTML = landingHTML(); return; }
  if (!S.ready) { app.innerHTML = loadingHTML(); return; }
  if (S.modo === 'inicio') {
    document.body.classList.remove('has-tabs', 'show-list', 'pres', 'fmt-h', 'fmt-s', 'fmt-v'); document.body.dataset.view = '';
    app.innerHTML = inicioHTML(); return;
  }
  if (PM()) { renderPres(app); return; }
  document.body.classList.remove('pres');
  const g = cur();
  if (!g) {
    S.screen = 'lista';
    document.body.classList.remove('has-tabs', 'fmt-h', 'fmt-s', 'fmt-v'); document.body.classList.add('show-list'); document.body.dataset.view = '';
    app.innerHTML = `<div class="shell"><aside class="side" id="side">${sideHTML()}</aside><div class="main"><main id="main">${pickHTML(false)}</main></div></div>`;
    afterRender(); return;
  }
  prep(g); setFmt(g);
  document.body.classList.add('has-tabs');
  document.body.classList.toggle('show-list', S.screen === 'lista');
  document.body.dataset.view = S.view;
  app.innerHTML = `<div class="shell"><aside class="side" id="side">${sideHTML()}</aside>
    <div class="main"><header class="top" id="top">${topHTML(g)}</header><main id="main">${mainHTML(g)}</main>${tabbarHTML(VIEWS)}</div></div>`;
  afterRender();
}
function setFmt(g){ document.body.classList.remove('fmt-h', 'fmt-s', 'fmt-v'); document.body.classList.add(fmtClass(g.formato)); }
function renderMain(){
  if (PM() && !S.visor) return renderMainP();
  const g = cur(); if (!g || !$('#main')) return render();
  prep(g); setFmt(g);
  document.body.dataset.view = S.view;
  $('#main').innerHTML = mainHTML(g);
  $$('.tabbar button, .seg button').forEach(b => b.classList.toggle('on', b.dataset.v === S.view));
  afterRender();
}
function renderTop(){
  const t = $('#top'); if (!t) return;
  if (PM() && !S.visor) { const p = curP(); if (p) t.innerHTML = presTopHTML(p); return; }
  const g = cur(); if (g) t.innerHTML = topHTML(g);
}
function renderSideList(){ const l = $('#side-list'); if (l) l.innerHTML = PM() ? listPHTML() : listHTML(); }
function afterRender(){ $$('textarea').forEach(autosize); }
function autosize(ta){
  if (!ta || CSS.supports('field-sizing', 'content')) return;
  ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px';
}

function setBind(path, val){
  const g = cur(); if (!g) return;
  if (path.startsWith('g.')) {
    const f = path.slice(2); g[f] = val;
    if (f === 'titulo' || f === 'cliente') {
      const c = $('.top__crumb'); if (c) { $('span', c).textContent = g.cliente || 'Sin cliente'; $('b', c).textContent = g.titulo || 'Sin título'; }
      renderSideList();
    }
    if (f === 'formato') { touch(g); renderMain(); return; }
    if (f === 'tipo') renderSideList();
    if (f === 'duracion') {
      const d = $('#dato-dur'), auto = !String(val).trim() && nTomas(g);
      if (d) { d.classList.toggle('dato--est', !!auto); $('span', d).textContent = auto ? 'Duración · estimada' : 'Duración'; }
    }
  } else {
    const [k, a, b, c] = path.split(':');
    if (k === 'e') {
      const e = byId(g.escenas, a);
      if (e) { e[b] = val; if (b === 'imagen') igualDeImagen(g, e); if (b === 'imagen' || b === 'titulo') bkVivo(); if (b === 'borrador' || b === 'imagen') refreshEstado(e); }
    }
    else if (k === 't') {
      const e = byId(g.escenas, a), t = e && byId(e.tomas, b);
      if (t) {
        t[c] = val;
        if (c === 'audio' || c === 'video') delete t.est;   // cambió el texto: la estimada se vuelve a calcular
        if (SHEET && ['audio', 'video', 'dur'].includes(c)) refreshDurHint(t);
      }
    }
    else if (k === 'p') { const p = byId(g.planos, a); if (p) p[b] = val; }
    else if (k === 'n') { const it = byId(g.necesitamos[a], b); if (it) it.t = val; }
  }
  touch(g);
}

/* ================= Operaciones ================= */
const findEsc = (g, id) => byId(g.escenas, id);
function focusSoon(sel, block = 'center'){
  requestAnimationFrame(() => { const el = $(sel); if (!el) return; el.focus({preventScroll: true}); el.scrollIntoView({block, behavior: 'smooth'}); });
}
function addEscena(afterId){
  const g = cur(); snap();
  const e = mkEscena();
  const i = afterId ? g.escenas.findIndex(x => x.id === afterId) : -1;
  if (i >= 0) g.escenas.splice(i + 1, 0, e); else g.escenas.push(e);
  touch(g);
  if (S.view !== 'escribir') { S.view = 'escribir'; }
  renderMain();
  focusSoon(`#esc-${e.id} .borrador`);
}
function moveIn(arr, id, dir){
  const i = arr.findIndex(x => x.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= arr.length) return false;
  [arr[i], arr[j]] = [arr[j], arr[i]]; return true;
}
const necLi = (list, it) => `<li><input class="in2" data-bind="n:${list}:${it.id}" value="${esc(it.t)}" autocomplete="off" aria-label="Cambiar"><button class="tbtn" data-act="del-item" data-list="${list}" data-item="${it.id}" aria-label="Quitar">${ico(UI.close)}</button></li>`;
// Sin rearmar la ventana: así el botón Listo sigue en su lugar y el cursor queda donde estaba
function addItem(list, text, foco = true){
  const g = cur(); const t = cap(String(text || '').trim()); if (!g || !t || !g.necesitamos[list]) return;
  const it = {id: uid(), t}; g.necesitamos[list].push(it); touch(g);
  const inp = $(`#modal [data-add="${list}"]`);
  if (inp) { inp.value = ''; const ul = inp.parentElement.querySelector('ul'); if (ul) ul.insertAdjacentHTML('beforeend', necLi(list, it)); }
  if (foco && inp) inp.focus({preventScroll: true});
}
// Lo que quedó escrito en los "+ Agregar" al cerrar la ventana también se guarda
function flushAdds(){ $$('#modal [data-add]').forEach(i => { if (i.value.trim()) addItem(i.dataset.add, i.value, false); }); }

/* ================= Hojas (paneles), menú y avisos ================= */
let SHEET = null;   // {type:'toma'|'esc'|'nec'|'share'|'new'|'menu'|'pdf', ...}
function openSheet(html, info, cls = ''){
  const m = $('#modal');
  m.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  m.hidden = false; SHEET = info || {type: 'otro'};
  document.body.classList.add('sheet-open');
  afterRender();
}
function closeSheet(){
  closePop();
  const m = $('#modal'); if (m.hidden) return;
  if (SHEET && SHEET.type === 'nec') flushAdds();
  const was = SHEET; SHEET = null;
  m.hidden = true; m.innerHTML = '';
  document.body.classList.remove('sheet-open');
  if (was && ['toma', 'esc', 'nec'].includes(was.type)) {
    const g = cur();
    if (g) { pruneUnused(g); if (was.sigs) syncDrafts(g, was.sigs); renderMain(); }
  }
}
function refreshSheet(){
  if (!SHEET) return;
  const g = cur(), box = $('#modal .sheet'); if (!box) return;
  const st = box.scrollTop;
  prep(g);
  if (SHEET.type === 'toma') box.innerHTML = tomaSheetHTML(g, SHEET.esc, SHEET.toma);
  else if (SHEET.type === 'esc') box.innerHTML = escSheetHTML(g, SHEET.esc);
  else if (SHEET.type === 'nec') box.innerHTML = necSheetHTML(g);
  box.scrollTop = st; afterRender();
}
const sheetHead = (k, t) => `<div class="sh__head"><div><span class="lbl">${k}</span><h2>${t}</h2></div><button class="ico" data-act="close" aria-label="Cerrar">${ico(UI.close)}</button></div>`;
/* Plano de la toma: arriba el que tiene (o un aviso si no tiene), abajo los otros para cambiarlo,
   y los ajustes del plano (encuadre, cámara…) se abren solo si los pedís. */
function usosDe(g, id){
  const out = [];
  g.escenas.forEach((e, ei) => e.tomas.forEach((t, ti) => { if (t.plano === id) out.push({ei, ti}); }));
  return out;
}
function usosTxt(us, ei0){
  const porEsc = new Map(); us.forEach(u => { if (!porEsc.has(u.ei)) porEsc.set(u.ei, []); porEsc.get(u.ei).push(u.ti + 1); });
  const y = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1] : String(a[0]);
  return [...porEsc].map(([ei, ts]) => `${ts.length > 1 ? 'tomas' : 'toma'} ${y(ts)}${ei === ei0 ? '' : ` de la escena ${ei + 1}`}`).join(' · ');
}
function planoPicker(g, t){
  NOMP = nombresPlanos(g);
  const p = byId(g.planos, t.plano);
  const sorted = [...g.planos].sort((a, b) => (LET.get(a.id) || '').localeCompare(LET.get(b.id) || '', 'es', {numeric: true}));
  const L = p ? LET.get(p.id) : '';
  const graba = p && !NO_SE_GRABA.includes(p.enc);
  const abierto = p && (SHEET && SHEET.pkOpen || !p.enc);
  const opt = (k, list, withIco) => `<div class="pk__opts">${list.map(x => `<button class="pk__opt ${p[k] === x.id ? 'on' : ''}" data-act="pk-set" data-k="${k}" data-v="${x.id}">${withIco && SOPI[x.id] ? ico(SOPI[x.id]) : ''}${esc(x.n)}</button>`).join('')}</div>`;
  const linea = x => { const d = planoTxt(x); return [d.sop, d.mov, d.ang].filter(Boolean).join(SEP) || d.nota; };
  const otros = sorted.filter(x => !p || x.id !== p.id);
  let actual;
  if (p) {
    const d = planoTxt(p), us = usosDe(g, p.id).filter(u => g.escenas[u.ei].tomas[u.ti] !== t);
    actual = `<div class="pk__cur" style="--pc:${okColor(p.color)}">
      <span class="pk__fr">${frameSVG(p.enc, g.formato)}<b></b></span>
      <div class="pk__ct">
        <span class="pk__k">Esta toma se graba con el plano</span>
        <b class="pk__n">${esc(pNom(p))}</b>
        ${linea(p) ? `<span class="pk__l">${esc(linea(p))}</span>` : ''}
        ${p.det ? `<span class="pk__d">${inl(p.det, true)}</span>` : ''}
        <span class="pk__u">${us.length ? 'También en ' + esc(usosTxt(us, g.escenas.findIndex(e => e.tomas.includes(t)))) : 'Solo en esta toma'}</span>
      </div>
      <button class="pk__aj ${abierto ? 'on' : ''}" data-act="pk-ed" aria-expanded="${abierto ? 'true' : 'false'}">${ico(UI.edit)}<span>${abierto ? 'Listo' : 'Ajustar'}</span></button>
    </div>`;
  } else {
    actual = `<div class="pk__cur pk__cur--vacio">
      <span class="pk__fr">${frameSVG('', g.formato)}</span>
      <div class="pk__ct"><b class="pk__n">Sin plano</b><span class="pk__l">Elegí abajo desde dónde se graba esta toma.</span></div>
    </div>`;
  }
  const editor = p && abierto ? `<div class="pk__edit" style="--pc:${okColor(p.color)}">
      ${usosDe(g, p.id).length > 1 ? `<p class="pk__warn">El plano ${esc(pNom(p))} se usa en ${usosDe(g, p.id).length} tomas: si lo cambiás, cambia en todas.</p>` : ''}
      <div class="pk__row"><span class="lbl">Encuadre</span><div class="pk__enc">${ENC.map(x => `<button class="pk__opt pk__opt--enc ${p.enc === x.id ? 'on' : ''}" data-act="pk-set" data-k="enc" data-v="${x.id}">${frameSVG(x.id, g.formato)}<span>${esc(x.n)}</span></button>`).join('')}</div></div>
      ${graba ? `<div class="pk__row"><span class="lbl">Cámara</span>${opt('sop', SOP, true)}</div>
      <div class="pk__row"><span class="lbl">Movimiento</span>${opt('mov', MOV)}</div>
      <div class="pk__row"><span class="lbl">Ángulo</span>${opt('ang', ANG)}</div>` : p.enc ? `<p class="pk__note">${p.enc === 'arch' ? 'Material que ya existe: no hace falta grabarlo.' : 'Se arma en edición (textos, logo, pantalla): no hace falta grabarlo.'}</p>` : ''}
      <label class="fld"><span class="lbl">Qué encuadra</span><input class="in2" data-bind="p:${p.id}:det" value="${esc(p.det)}" placeholder="Ej.: Los dos sentados en el banco" autocomplete="off"></label>
      ${graba ? `<label class="fld"><span class="lbl">Dónde se graba</span><input class="in2" data-bind="p:${p.id}:lugar" value="${esc(p.lugar)}" placeholder="Igual que la escena" autocomplete="off"></label>` : ''}
      <button class="lnk" data-act="pk-none">Quitar el plano de esta toma</button>
    </div>` : '';
  return `<div class="pk">
    <div class="pk__top"><span class="lbl">Plano de cámara</span>
      <p class="pk__hint">Cada plano es una posición de cámara. Si otra toma se graba desde el mismo lugar, elegí ese mismo plano: en el rodaje se graban juntas.</p></div>
    ${actual}${editor}
    <div class="pk__lista">
      <span class="pk__lh">${p ? (otros.length ? 'Cambiar por otro plano' : 'Otro plano') : (otros.length ? 'Elegí un plano' : 'Todavía no hay planos')}</span>
      ${otros.map(x => `<button class="pk__p" data-act="pk-use" data-plano="${x.id}" style="--pc:${okColor(x.color)}">
        <span class="pk__fr pk__fr--s">${frameSVG(x.enc, g.formato)}<b></b></span>
        <span class="pk__pt"><b>${esc(pNom(x))}</b>${x.det ? `<small>${esc(x.det)}</small>` : linea(x) ? `<small>${esc(linea(x))}</small>` : ''}</span>
        <span class="pk__pu">${(n => n === 1 ? '1 toma' : `${n} tomas`)(usosDe(g, x.id).length)}</span>
      </button>`).join('')}
      <button class="pk__p pk__p--new" data-act="pk-new"><span class="pk__fr pk__fr--s pk__fr--new">${ico(UI.plus)}</span><span class="pk__pt"><b>Plano nuevo</b><small>Otra posición de cámara</small></span></button>
    </div>
  </div>`;
}
const durK = t => num(t.dur) ? `La pusiste vos. Borrala para volver a la estimada (≈ ${Math.round(autoSecs(t))} s).` : 'Estimada con las pausas. Si la cronometrás, escribí los segundos.';
function refreshDurHint(t){
  const i = $('#modal [data-dur]'); if (i) i.placeholder = Math.round(autoSecs(t));
  const k = $('#modal [data-durk]'); if (k) k.textContent = durK(t);
}
function tomaSheetHTML(g, escId, tomaId){
  const e = findEsc(g, escId), t = e && byId(e.tomas, tomaId); if (!t) return '';
  const i = g.escenas.indexOf(e), j = e.tomas.indexOf(t);
  return `${sheetHead(`Escena ${i + 1}${e.titulo ? ': ' + esc(e.titulo) : ''}`, `Toma ${j + 1}`)}
    <label class="fld"><span class="lbl">Lo que se ve</span><textarea class="in2" data-bind="t:${e.id}:${t.id}:video" placeholder="Qué se ve en esta toma.">${esc(t.video)}</textarea></label>
    <label class="fld"><span class="lbl">Lo que se escucha</span><textarea class="in2 serif" data-bind="t:${e.id}:${t.id}:audio" placeholder="Ej.: Sergio: Hola. Una línea por cosa.">${esc(t.audio)}</textarea></label>
    ${planoPicker(g, t)}
    <div class="fld-row">
      <label class="fld"><span class="lbl">Duración</span><span class="dur"><input data-dur data-bind="t:${e.id}:${t.id}:dur" value="${esc(t.dur)}" autocomplete="off" placeholder="${Math.round(autoSecs(t))}" inputmode="decimal" aria-label="Duración en segundos"> seg</span><span class="dur__k" data-durk>${durK(t)}</span></label>
      <label class="fld"><span class="lbl">Después de esta toma</span>${selectHTML(`t:${e.id}:${t.id}:trans`, TRANS.map(x => x.id), t.trans, v => TRm[v].n, v => ({d: TRm[v].d}))}</label>
    </div>
    <div class="sh__foot">
      <button class="lnk danger" data-act="toma-del">Borrar toma</button>
      <span class="sh__mid"><button class="tbtn" data-act="toma-move" data-dir="-1" aria-label="Subir toma">↑</button><button class="tbtn" data-act="toma-move" data-dir="1" aria-label="Bajar toma">↓</button><button class="btn-g btn-sm" data-act="toma-add-after">${ico(UI.plus)} Toma debajo</button></span>
      <button class="btn-y" data-act="close">Listo</button>
    </div>`;
}
function escSheetHTML(g, escId){
  const e = findEsc(g, escId); if (!e) return '';
  const i = g.escenas.indexOf(e);
  const tog = (k, v, n) => `<button class="pk__opt ${e[k] === v ? 'on' : ''}" data-act="esc-set" data-k="${k}" data-v="${v}">${n}</button>`;
  return `${sheetHead('Escena ' + (i + 1), esc(e.titulo) || 'Sin nombre')}
    <label class="fld"><span class="lbl">Nombre</span><input class="in2" data-bind="e:${e.id}:titulo" value="${esc(e.titulo)}" placeholder="Escena ${i + 1}" autocomplete="off"></label>
    <label class="fld"><span class="lbl">Dónde pasa</span><input class="in2" data-bind="e:${e.id}:lugar" value="${esc(e.lugar)}" placeholder="Ej.: Depósito de Alpaso" autocomplete="off"></label>
    <div class="fld"><span class="lbl">Interior o exterior</span><div class="pk__opts">${tog('ie', 'INT', 'Interior')}${tog('ie', 'EXT', 'Exterior')}</div></div>
    <div class="fld"><span class="lbl">Día o noche</span><div class="pk__opts">${tog('dn', 'DÍA', 'De día')}${tog('dn', 'NOCHE', 'De noche')}</div></div>
    <div class="sh__foot"><button class="lnk danger" data-act="esc-del" data-esc="${e.id}">Borrar escena</button><button class="btn-y" data-act="close">Listo</button></div>`;
}
// Escenas y planos que se graban en ese lugar (el del rodaje)
function lugarDe(g, nombre){
  const k = normTxt(nombre), escs = [], planos = [];
  g.escenas.forEach(e => {
    let usa = false;
    e.tomas.forEach(t => { const p = byId(g.planos, t.plano); if (!p) return; const own = (p.lugar || '').trim();
      if (own ? normTxt(own) === k : normTxt(e.lugar || 'Lugar sin definir') === k) { usa = true; if (own && !planos.includes(p)) planos.push(p); } });
    if (normTxt(e.lugar || 'Lugar sin definir') === k && (usa || !e.tomas.length)) escs.push(e);
  });
  return {escs, planos};
}
function lugSheetHTML(g){
  const L = SHEET && SHEET.lug, {escs} = lugarDe(g, L.orig);
  const e0 = escs[0] || {}, ie = L.ie ?? e0.ie ?? '', dn = L.dn ?? e0.dn ?? '';
  const tog = (k, v, n, cur) => `<button class="pk__opt ${cur === v ? 'on' : ''}" data-act="lug-set" data-k="${k}" data-v="${v}">${n}</button>`;
  return `${sheetHead('Lugar', esc(L.orig))}
    <label class="fld"><span class="lbl">Dónde se graba</span><input class="in2" id="lug-in" value="${esc(L.val ?? (L.orig === 'Lugar sin definir' || lugarVacio(L.orig) ? '' : L.orig))}" placeholder="Ej.: Plaza" autocomplete="off"></label>
    <div class="fld"><span class="lbl">Interior o exterior</span><div class="pk__opts">${tog('ie', 'INT', 'Interior', ie)}${tog('ie', 'EXT', 'Exterior', ie)}</div></div>
    <div class="fld"><span class="lbl">Día o noche</span><div class="pk__opts">${tog('dn', 'DÍA', 'De día', dn)}${tog('dn', 'NOCHE', 'De noche', dn)}</div></div>
    <p class="sh__nota">Se cambia en ${escs.length === 1 ? 'la escena' : 'las escenas'} ${escs.map(e => g.escenas.indexOf(e) + 1).join(', ')}. Si ponés un lugar que ya existe, se juntan en el rodaje.</p>
    <div class="sh__foot"><span></span><button class="btn-y" data-act="lug-ok">Listo</button></div>`;
}
function necSheetHTML(g){
  return `${sheetHead('Para grabar', 'Lo que <i>necesitamos</i>')}
    <div class="nec-e">${NEC.map(n => `<div class="nec-e__col"><span class="lbl">${n.n}</span>
      <ul>${g.necesitamos[n.id].map(it => necLi(n.id, it)).join('')}</ul>
      <input class="in2 nec-e__add" data-add="${n.id}" placeholder="+ ${esc(n.ph)}" autocomplete="off" enterkeyhint="done"></div>`).join('')}</div>
    <div class="sh__foot"><span></span><button class="btn-y" data-act="close">Listo</button></div>`;
}
function escMenuHTML(g, e){
  const i = g.escenas.indexOf(e);
  return `${sheetHead('Escena ' + (i + 1), esc(e.titulo) || 'Opciones')}
    <div class="menu">
      ${i > 0 ? `<button data-act="esc-move" data-dir="-1" data-esc="${e.id}">Subir escena</button>` : ''}
      ${i < g.escenas.length - 1 ? `<button data-act="esc-move" data-dir="1" data-esc="${e.id}">Bajar escena</button>` : ''}
      <button data-act="esc-dup" data-esc="${e.id}">Duplicar escena</button>
      <button data-act="esc-add-after" data-esc="${e.id}">Agregar escena debajo</button>
      <button class="danger" data-act="esc-del" data-esc="${e.id}">Borrar escena</button>
    </div>`;
}
function moreMenuHTML(g){
  return `${sheetHead('Opciones', esc(g.titulo || 'Sin título'))}
    <div class="menu">
      <button data-act="pdf" data-aud="c">Descargar PDF<span>La versión para el cliente.</span></button>
      <button data-act="pdf" data-aud="e">PDF para el equipo<span>Con notas internas, rodaje y libretos.</span></button>
      <hr>
      <button data-act="bump">Nueva versión<span>Pasa de la ${esc(g.version || 1)} a la ${(parseInt(g.version, 10) || 1) + 1}.</span></button>
      <button data-act="dup-guion">Duplicar guion<span>Para usarlo de base.</span></button>
      <button data-act="theme">${S.theme === 'papel' ? 'Modo oscuro' : 'Modo claro'}<span>${S.theme === 'papel' ? 'Fondo negro, como tu página.' : 'Fondo color papel.'}</span></button>
      <hr>
      <button data-act="backup">Copia de seguridad<span>Descarga un archivo con tus guiones, presupuestos y facturas.</span></button>
      <button data-act="import">Importar una copia<span>Suma lo que haya en un archivo de copia.</span></button>
      ${S.user ? `<button data-act="logout">Cerrar sesión<span>${esc(S.user.email || 'Tu cuenta de Google')}</span></button>` : ''}
      <hr>
      <button class="danger" data-act="del-guion">Borrar guion</button>
    </div>`;
}
function newHTML(){
  return `${sheetHead('Nuevo guion', '¿Qué vamos a <i>contar</i>?')}
    <p class="sh__sub">Elegí una base. Todo se puede cambiar después.</p>
    <div class="tpl-grid">${Object.entries(TPL).map(([k, t]) => `<button class="tpl ${k === 'blanco' ? 'tpl--main' : ''}" data-act="tpl" data-t="${k}"><span class="tpl__ico">${frameSVG(t.ico, '9:16')}</span><b>${esc(t.n)}</b><span>${esc(t.d)}</span></button>`).join('')}</div>`;
}
function shareHTML(g){
  const card = (aud, k, h, p) => {
    const id = g.links[aud];
    return `<div class="share-card"><span class="lbl">${k}</span><h3>${h}</h3><p>${p}</p>
      ${id ? `<div class="share-url">${esc(linkURL(id).replace(/^https?:\/\//, ''))}</div>` : ''}
      <div class="row"><button class="btn-y" data-act="copy-link" data-aud="${aud}">Copiar link</button>
        <button class="btn-g" data-act="open-link" data-aud="${aud}">Abrir</button>
        <button class="btn-g" data-act="pdf" data-aud="${aud}">PDF</button></div>
      ${id ? `<button class="share-off" data-act="unlink" data-aud="${aud}">Desactivar este link</button>` : ''}</div>`;
  };
  return `${sheetHead('Compartir', 'Mandalo <i>prolijo</i>')}
    <p class="sh__sub">Lo abren sin crear cuenta y no pueden cambiar nada. Si después editás el guion, el link se actualiza solo.</p>
    <div class="share-grid">
      ${card('c', 'Para el cliente', 'Guion limpio', 'Ve solo el guion: la portada, la idea, lo que necesitamos y las escenas. Sin tus notas internas ni el plan de rodaje.')}
      ${card('e', 'Para el equipo', 'Todo para grabar', 'El guion con tus notas, el plan de rodaje con tildes para marcar en el celular y los libretos de cada actor.')}
    </div>
    ${DEMO ? '<p class="share-note"><b>Ojo:</b> estás en el modo de prueba, así que estos links no abren el guion.</p>' : ''}
    <input class="share-raw" id="share-raw" readonly hidden aria-label="Link para copiar">`;
}
let toastT, TOASTFN = null;
function toast(msg, label, fn){
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${label ? `<button data-act="toast-act">${esc(label)}</button>` : ''}`;
  t.hidden = false; TOASTFN = fn || null;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; TOASTFN = null; }, label ? 7000 : 3000);
}

/* ================= Compartir y PDF ================= */
function stripInternal(o){
  if (typeof o === 'string') return o.replace(/\[[^\]]*\]/g, '').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n').trim();
  if (Array.isArray(o)) return o.map(stripInternal);
  if (o && typeof o === 'object') { const r = {}; for (const k in o) r[k] = stripInternal(o[k]); return r; }
  return o;
}
function forClient(g){
  const c = stripInternal(clone(g));
  NEC.forEach(n => { c.necesitamos[n.id] = c.necesitamos[n.id].filter(it => it.t); });
  return c;
}
function b64u(bytes){
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64u(s){
  s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function unpack(s){
  const stream = new Blob([unb64u(s)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(stream).text());
}
function slim(g){
  const c = clone(g); delete c.links;
  // Tu "Imagen" no viaja en el link: el dibujo que armó con ella va ya hecho, así el cliente ve lo mismo que vos
  // (con lo que pediste en la Imagen ya aplicado: la cámara, el ojo de pez, el lugar)
  // (y lo que salió del texto de la escena, que tampoco viaja: los nenes, la pantalla en negro)
  c.escenas.forEach(e => {
    if (bkNada(c, e)) { if (!e.bkIgual) { e.bkNada = 1; delete e.boceto; } }
    else if (!e.bkIgual) { const b = bkDe(c, e); if (b) e.boceto = b; }
  });
  c.escenas.forEach(e => { delete e.borrador; delete e.org; delete e.imagen; delete e.orgImg; delete e.bkIgualTxt; e.tomas.forEach(t => { if (!t.dur) delete t.dur; if (t.trans === 'corte') delete t.trans; }); });
  return c;
}
/* Links cortos y vivos: chrismihura.com/guiones/?g=<código>. El código es largo y al azar,
   así nadie adivina el link de otro guion. */
// El panel vive en /admin, pero los links de clientes siguen siendo /guiones/?g=<código>
const linkBase = () => LOCAL && /^https?:$/.test(location.protocol) ? location.origin + location.pathname.replace(/admin\/(index\.html)?$/, 'guiones/') : SITE;
const linkURL = id => linkBase() + '?g=' + id;
function newLinkId(){ const a = new Uint8Array(12); crypto.getRandomValues(a); return b64u(a); }
function ensureLink(g, aud){
  if (!g.links[aud]) { g.links[aud] = newLinkId(); touch(g); }
  return linkURL(g.links[aud]);
}
function openShare(){ const g = cur(); if (g) openSheet(shareHTML(g), {type: 'share'}, 'sheet--wide'); }
function refreshShare(){ const box = $('#modal .sheet'); if (box && SHEET && SHEET.type === 'share') box.innerHTML = shareHTML(cur()); }
async function copyText(txt){
  try { await navigator.clipboard.writeText(txt); return true; }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (er) {} ta.remove(); return ok;
  }
}
// El guion como sale en el PDF: versión cliente (c) o equipo (e, con notas, rodaje y libretos)
function guionPrintHTML(aud){
  const g0 = cur();
  const g = aud === 'c' && !S.visor ? normalize(forClient(g0), {visor: true}) : g0;
  prep(g);
  // En el del equipo la firma va al final de todo (no sola en una hoja entre el guion y el rodaje)
  const html = aud === 'e'
    ? `${readHTML(g, {int: true}).replace(firmaHTML(), '')}<section class="pr-sec">${rodajeHTML(g)}</section><section class="pr-sec">${libretosHTML(g, {all: true, int: true})}</section>${firmaHTML()}`
    : readHTML(g, {int: false, cli: true});
  prep(g0);
  return {g0, html};
}
function buildPrint(aud){
  document.body.classList.remove('print-pres');
  const {g0, html} = guionPrintHTML(aud);
  const pr = $('#print'); pr.className = 'pdfmode'; pr.innerHTML = `<div class="doc doc--read">${html}</div>`;
  return g0;
}
async function pdf(aud){
  closeSheet();
  const {g0, html} = guionPrintHTML(aud);
  // La tapa va sola, de borde a borde; el resto con márgenes, cortando entre líneas y no adentro de una toma
  const box = document.createElement('div'); box.innerHTML = html;
  // El dibujo del PDF pinta un resaltado que ocupa dos renglones como un solo bloque, que tapa el texto de al lado:
  // en el PDF se resalta palabra por palabra
  box.querySelectorAll('mark').forEach(mk => {
    const w = [];
    mk.childNodes.forEach(nd => {
      if (nd.nodeType !== 3) { w.push(nd.outerHTML); return; }
      nd.textContent.split(/(\s+)/).forEach(t => { if (!t) return; if (/^\s+$/.test(t) && w.length) w[w.length - 1] += t; else w.push(esc(t)); });
    });
    const sp = document.createElement('span'); sp.innerHTML = w.map(t => `<mark class="mw">${t}</mark>`).join(''); mk.replaceWith(sp);
  });
  const tapa = box.querySelector('.cover'); if (tapa) tapa.remove();
  const parts = [];
  if (tapa) parts.push({html: `<div class="doc doc--read">${tapa.outerHTML}</div>`, bg: '#ffffff', full: true});
  parts.push({html: `<div class="doc doc--read">${box.innerHTML}</div>`, bg: '#ffffff', m: [49, 45, 49, 45]});
  pdfDescargar(['Guion', g0.cliente, g0.titulo, aud === 'e' ? 'equipo' : ''].filter(Boolean).join(' · '), parts);
}

/* ================= PDF directo =================
   Se arma acá mismo (compu o celular) y se descarga, sin el cartel de imprimir. Cada página se dibuja
   como imagen (html2canvas) y se juntan en un PDF A4 (jsPDF); los links, como "Copiar alias", siguen
   andando. Las dos librerías se bajan solas la primera vez, con su huella verificada (integrity). */
const PDF_LIBS = [
  ['https://cdn.jsdelivr.net/npm/html2canvas-pro@2.6.6/dist/html2canvas-pro.min.js', 'sha256-9ruA6FWih6GNQ+111njwQHnaL4vebqGe1Cg8P3qsZHg=', () => window.html2canvas],
  ['https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js', 'sha256-5lUfzcMvCdaFOyxRJtGNAdlEfg2mGKQaEevu4PbCDVQ=', () => window.jspdf && window.jspdf.jsPDF],
];
let PDF_LP = null, PDF_OUT = null, PDF_RUN = false;
function pdfLibs(){
  return PDF_LP || (PDF_LP = Promise.all(PDF_LIBS.map(([src, sri, ok]) => ok() ? 1 : new Promise((res, rej) => {
    const sc = document.createElement('script'); sc.src = src; sc.integrity = sri; sc.crossOrigin = 'anonymous';
    sc.onload = () => ok() ? res() : rej(new Error('lib')); sc.onerror = () => rej(new Error('lib'));
    document.head.appendChild(sc);
  }))).catch(e => { PDF_LP = null; throw e; }));
}
const A4 = {w: 794, h: 1123};   // en px de pantalla (96 por pulgada)
function pdfBusy(t, sub){
  const b = $('#busy'); clearInterval(BUSY_T);
  b.innerHTML = `<div class="busy__in"><span class="busy__ico quieto">${ico(UI.pdf)}</span><h2>${t}</h2><p id="busy-p">${sub}</p><div class="busy__bar"><i></i></div></div>`;
  b.hidden = false;
}
// Dónde se puede cortar una página: nunca por la mitad de una línea ni adentro de lo que pide no cortarse
function pdfBreaks(root){
  const D = root.ownerDocument, V = D.defaultView;
  const R0 = root.getBoundingClientRect().top, lines = [], blocks = [], forced = [];
  root.querySelectorAll('*').forEach(el => {
    const cs = V.getComputedStyle(el); if (cs.display === 'none') return;
    const r = el.getBoundingClientRect(); if (!r.height) return;
    const t = r.top - R0, b = r.bottom - R0;
    if (cs.breakBefore === 'page' && t > 2) forced.push(t);
    if (cs.breakAfter === 'page') forced.push(b);
    if (cs.breakInside === 'avoid' || cs.breakInside === 'avoid-page') blocks.push([t, b]);
    if (cs.breakAfter === 'avoid') blocks.push([t, b + 48]);   // un título no queda solo al pie
    if (/^(img|svg|canvas)$/i.test(el.tagName)) lines.push([t, b]);
  });
  const tw = D.createTreeWalker(root, NodeFilter.SHOW_TEXT), rg = D.createRange();
  for (let n; (n = tw.nextNode());) {
    if (!n.data.trim()) continue;
    rg.selectNodeContents(n);
    for (const r of rg.getClientRects()) if (r.height) lines.push([r.top - R0, r.bottom - R0]);
  }
  return {lines, blocks, forced: [...new Set(forced.map(Math.round))].sort((a, b) => a - b), total: root.getBoundingClientRect().height};
}
function pdfCut(y0, lim, B){
  const f = B.forced.find(y => y > y0 + 4 && y < lim); if (f != null) return f;
  if (lim >= B.total) return B.total;
  const fit = list => {
    let y = lim, moved = true;
    while (moved) { moved = false; for (const [t, b] of list) if (t > y0 + 1 && t < y - .5 && b > y + .5) { y = t; moved = true; } }
    return y;
  };
  let y = fit(B.lines.concat(B.blocks));
  if (y - y0 < (lim - y0) * .45) y = fit(B.lines);   // algo más largo que una página: se corta entre líneas
  return y - y0 < 40 ? lim : y;
}
/* Las hojas se arman en un marco invisible de ancho fijo, como una pantalla de compu: así el PDF
   sale igual desde el celular o con la ventana angosta (sin el diseño apretado del celular) */
const PDF_VW = 1280;
async function pdfMarco(){
  const fr = document.createElement('iframe');
  fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1;
  fr.style.cssText = `position:fixed;left:0;top:0;width:${PDF_VW}px;height:1200px;border:0;opacity:0;pointer-events:none;z-index:-1`;
  document.body.appendChild(fr);
  const d = fr.contentDocument;
  const css = $$('link[rel="stylesheet"]').map(l => `<link rel="stylesheet" href="${esc(l.href)}">`).join('');
  d.open(); d.write(`<!doctype html><html lang="es"><head><meta charset="utf-8">${css}</head><body class="${esc(document.body.className)}"><div id="pdfw" class="pdfmode"></div></body></html>`); d.close();
  await Promise.all([...d.querySelectorAll('link')].map(l => l.sheet ? 1 : new Promise(r => { l.onload = l.onerror = r; setTimeout(r, 8000); })));
  return fr;
}
async function pdfFuentes(d){
  if (!d.fonts) return;
  await Promise.all(['400 16px "EB Garamond"', 'italic 400 16px "EB Garamond"', '500 16px "EB Garamond"', '400 16px Montserrat', '500 16px Montserrat', '600 16px Montserrat', '700 16px Montserrat', '800 16px Archivo']
    .map(f => d.fonts.load(f).catch(() => {})));
  await d.fonts.ready;
}
async function pdfArmar(parts){
  await pdfLibs();
  const pdf = new window.jspdf.jsPDF({unit: 'pt', format: 'a4', compress: true});
  const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight(), k = W / A4.w;
  const fr = await pdfMarco(), d = fr.contentDocument, w = d.getElementById('pdfw');
  await pdfFuentes(d);
  let n = 0;
  try {
    for (const part of parts) {
      const m = part.m || [0, 0, 0, 0], cw = A4.w - m[1] - m[3];
      w.innerHTML = `<div class="pdfpage" style="position:relative;width:${A4.w}px;height:${A4.h}px;overflow:hidden;background:${part.bg}">
        <div class="pdfwin" style="position:absolute;left:${m[3]}px;top:${m[0]}px;width:${cw}px;overflow:hidden"><div class="pdfin" style="position:relative;width:${cw}px">${part.html}</div></div></div>`;
      const page = $('.pdfpage', w), win = $('.pdfwin', w), inn = $('.pdfin', w);
      await new Promise(r => setTimeout(r, 40));   // que se acomode (con setTimeout: anda aunque la pestaña no esté al frente)
      await pdfFuentes(d);
      const B = pdfBreaks(inn);
      let y0 = 0, pi = 0;
      // otra página solo si queda algo escrito o dibujado más abajo (no por unos píxeles de sobra)
      while (B.total - y0 > 4 && B.lines.some(([t]) => t >= y0 + 1)) {
        const top = pi && part.mt2 != null ? part.mt2 : m[0], alto = A4.h - top - m[2];   // las hojas que siguen pueden tener otro margen arriba
        const y1 = part.full ? Math.min(B.total, y0 + alto) : pdfCut(y0, y0 + alto, B);
        win.style.top = top + 'px'; win.style.height = (y1 - y0) + 'px'; inn.style.top = -y0 + 'px';
        const p = $('#busy-p'); if (p) p.textContent = `Página ${n + 1}…`;
        const cv = await window.html2canvas(page, {scale: 2, backgroundColor: part.bg, useCORS: true, logging: false, windowWidth: PDF_VW, windowHeight: 1200,
          onclone: cd => {
            const ww = cd.getElementById('pdfw'); if (ww) ww.style.opacity = '1';
            // los íconos toman el color del texto que los rodea
            cd.querySelectorAll('#pdfw svg').forEach(sv => sv.setAttribute('color', cd.defaultView.getComputedStyle(sv).color));
          }});
        if (n) pdf.addPage();
        pdf.addImage(cv.toDataURL('image/jpeg', .92), 'JPEG', 0, 0, W, H, undefined, 'FAST');
        const R = page.getBoundingClientRect();
        $$('a[href^="http"]', inn).forEach(a => {
          const r = a.getBoundingClientRect(), x = r.left - R.left, y = r.top - R.top;
          if (r.width && y >= top - 1 && y + r.height <= top + (y1 - y0) + 1) pdf.link(x * k, y * k, r.width * k, r.height * k, {url: a.href});
        });
        y0 = y1; n++; pi++;
      }
    }
  } finally { fr.remove(); }
  return pdf;
}
const esTactil = () => matchMedia('(pointer: coarse)').matches;
function pdfBajar(){
  if (!PDF_OUT) return;
  const a = document.createElement('a'); a.href = PDF_OUT.url; a.download = PDF_OUT.file.name;
  document.body.appendChild(a); a.click(); a.remove();
}
async function pdfDescargar(nombre, parts){
  if (PDF_RUN) return; PDF_RUN = true;
  pdfBusy('Armando el <i>PDF</i>', 'Un momento…');
  try {
    const pdf = await pdfArmar(parts);
    const blob = pdf.output('blob'), name = (nombre.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Documento').slice(0, 120) + '.pdf';
    if (PDF_OUT) URL.revokeObjectURL(PDF_OUT.url);
    PDF_OUT = {url: URL.createObjectURL(blob), file: new File([blob], name, {type: 'application/pdf'})};
    if (!esTactil()) { closeBusy(); pdfBajar(); toast('PDF descargado: está en tu carpeta de descargas'); return; }
    // En el celular se baja con un toque (si no, el teléfono lo bloquea) y se puede mandar directo por WhatsApp
    const share = !!(navigator.canShare && navigator.canShare({files: [PDF_OUT.file]}));
    $('#busy').innerHTML = `<div class="busy__in"><span class="busy__ico quieto">${ico(UI.pdf)}</span><h2>Tu PDF está <i>listo</i></h2>
      <p class="busy__file">${esc(name)}</p>
      <div class="busy__btns">${share ? '<button class="btn-y" data-act="pdf-share">Compartir</button>' : ''}<button class="${share ? 'btn-g' : 'btn-y'}" data-act="pdf-bajar">Descargar</button></div>
      <button class="lnk" data-act="pdf-cerrar">Cerrar</button></div>`;
  } catch (e) {
    console.error(e); closeBusy();
    toast(e && e.message === 'lib' ? 'No se pudo armar el PDF: revisá tu conexión y probá de nuevo.' : 'No se pudo armar el PDF. Probá de nuevo.');
  } finally { PDF_RUN = false; }
}

/* ================= Copias ================= */
async function backup(){
  const name = `guiones-copia-${new Date().toLocaleDateString('sv')}.json`;
  const json = JSON.stringify({app: 'guiones-christophe-mihura', v: 3, fecha: new Date().toISOString(), guiones: S.guiones, presupuestos: S.pres}, null, 1);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], {type: 'application/json'})); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  toast('Copia descargada');
}
function importar(){
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      const arr = Array.isArray(d) ? d : Array.isArray(d.guiones) ? d.guiones : [];
      const prs = !Array.isArray(d) && Array.isArray(d.presupuestos) ? d.presupuestos : [];
      if (!arr.length && !prs.length) throw new Error('formato');
      arr.forEach(x => { const g = normalize(x); const i = S.guiones.findIndex(y => y.id === g.id); if (i >= 0) S.guiones[i] = g; else S.guiones.push(g); save(g.id); });
      prs.forEach(x => { const p = normalizeP(x); if (!isP(p.id)) p.id = 'p-' + p.id; const i = S.pres.findIndex(y => y.id === p.id); if (i >= 0) S.pres[i] = p; else S.pres.push(p); save(p.id); });
      pickCur(); pickCurP(); closeSheet(); render();
      const n = (k, a, b) => k ? `${k} ${k === 1 ? a : b}` : '';
      toast(`Importé ${[n(arr.length, 'guion', 'guiones'), n(prs.length, 'presupuesto', 'presupuestos')].filter(Boolean).join(' y ')}`);
    } catch (e) { toast('Ese archivo no es una copia de guiones.'); }
  };
  inp.click();
}

/* ================= Presupuestos ================= */
/* Christophe pone el precio en dólares y la app lo pasa a pesos con el dólar blue del día
   (venta), redondeado al número redondo más cercano. Cada presupuesto guarda el dólar con el
   que se armó, así el valor no cambia solo: para usar el de hoy, se toca Actualizar. */
const LSP = 'cm-presupuestos-v1';
const TIPOP = {
  completo:  {n: 'Grabación + edición', d: 'Grabás y editás: el proyecto entero.', grab: true, edic: true, base: 'Grabación y edición'},
  edicion:   {n: 'Solo edición', d: 'Editás el material que te pasa el cliente.', grab: false, edic: true, base: 'Edición'},
  grabacion: {n: 'Solo grabación', d: 'Grabás y entregás el material, sin editar.', grab: true, edic: false, base: 'Grabación'},
  guion:     {n: 'Solo guion', d: 'Escribís el guion: la idea, las escenas y los diálogos.', grab: false, edic: false, base: 'Guion'},
};
/* Lo que incluye un trabajo: cualquier combinación de guion, grabación y edición.
   La grabación y la edición se guardan en "tipo" (como siempre); el guion, aparte. */
const SERV = [['guion', 'Guion'], ['grab', 'Grabación'], ['edic', 'Edición']];
const servDe = p => ({guion: !!p.guion || p.tipo === 'guion', grab: TIPOP[p.tipo].grab, edic: TIPOP[p.tipo].edic});
const tipoDe = (grab, edic) => grab && edic ? 'completo' : grab ? 'grabacion' : edic ? 'edicion' : 'guion';
function nomServ(p){
  const sv = servDe(p), on = SERV.filter(([k]) => sv[k]).map(([, n]) => n);
  return on.length === 1 ? 'Solo ' + on[0].toLowerCase() : on.map((n, i) => i ? n.toLowerCase() : n).join(' + ');
}
const PDEF = {
  ent: {completo: ['1 video final, listo para publicar'], edicion: ['1 video final, listo para publicar'], grabacion: ['Todo el material grabado, en calidad original'], guion: ['El guion completo, listo para grabar']},
  gui: ['Idea y estructura del video', 'Escenas, diálogos y voz en off', 'Planos y plan de rodaje', 'Hasta 2 correcciones'],
  grab: ['Cámara Sony ZV-E10', 'Micrófono RØDE VideoMicro', 'Estabilizador DJI RS 4 Mini', 'Luces Gadnic profesionales', 'Trípode', 'Parlante bluetooth (si es necesario)'],
  edic: ['Edición y montaje', 'Corrección de color', 'Música y sonido', 'Hasta 2 correcciones'],
  entrega: {completo: 'A los 7 días hábiles de la grabación', edicion: 'A los 5 días hábiles de recibir el material', grabacion: 'A las 48 h de la grabación, por link de descarga', guion: 'A los 5 días hábiles de confirmar'},
  pago: '50% para reservar la fecha y 50% al entregar.',
};
const MONEDA = [['ars', 'Pesos'], ['usd', 'Dólares'], ['ambas', 'Pesos y dólares']];
const PVIEWS = [['armar', 'Armar'], ['ver', 'Vista previa']];
const PICO = {
  completo:  '<rect x="3" y="7" width="13" height="11" rx="2"/><path d="M16 11l5-3v9l-5-3"/><path d="M7 3.5l1.5 2M12 3.5l-1.5 2"/>',
  edicion:   '<circle cx="6" cy="7" r="2.6"/><circle cx="6" cy="17" r="2.6"/><path d="M8.2 8.5 20 18M8.2 15.5 20 6"/>',
  grabacion: '<rect x="3" y="7" width="13" height="11" rx="2"/><path d="M16 11l5-3v9l-5-3"/><circle cx="9.5" cy="12.5" r="2.4"/>',
  guion:     '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7M9 8h3"/>',
};
const SICO = {guion: PICO.guion, grab: PICO.grabacion, edic: PICO.edicion};
/* Tarifa base: la hora de grabación vale USD 15 y se cobra el tiempo exacto, minuto a minuto,
   redondeado al dólar para abajo (1 h 30 min = USD 22,50 → USD 22) */
const TARIFA_HORA = 15;
const grabUSD = (min, hora) => Math.floor(min * num(hora) / 60 + 1e-9);
const curP = () => byId(S.pres, S.curP);
/* Facturas: se guardan junto a los presupuestos (mismo lugar en Firebase), con kind 'fac' */
const isF = p => !!p && p.kind === 'fac';
const PM = () => S.modo === 'pres' || S.modo === 'fac';
const enModo = p => isF(p) === (S.modo === 'fac');
const usado = x => x.on !== false;
/* Duración escrita como quieras: "2", "1,5", "1:20", "1 h 20", "40 min" → horas */
function horasDe(v){
  const s = String(v || '').toLowerCase().trim(); if (!s) return 0;
  let m;
  if ((m = s.match(/^(\d+)\s*:\s*(\d{1,2})$/))) return +m[1] + +m[2] / 60;
  if ((m = s.match(/^(\d+)\s*h(?:s|oras?)?\s*(\d{1,2})\s*(?:m|min|mins|minutos?)?$/))) return +m[1] + +m[2] / 60;
  const h = s.match(/(\d+(?:[.,]\d+)?)\s*(?:h|hs|horas?)(?![a-z])/), mi = s.match(/(\d+)\s*(?:m|min|mins|minutos?)(?![a-z])/);
  if (h || mi) return (h ? num(h[1]) : 0) + (mi ? +mi[1] / 60 : 0);
  return num(s);
}
function fmtDur(h){
  const t = Math.round(h * 60), hh = Math.floor(t / 60), mm = t % 60;
  return [hh ? `${hh} h` : '', mm ? `${mm} min` : ''].filter(Boolean).join(' ') || '0 min';
}
const hTxt = n => `${n} ${n === 1 ? 'hora' : 'horas'}`;
const porHora = p => TIPOP[p.tipo].grab && num(p.hora) > 0;
// Con la hora de grabación aparte, el precio que escribís es el de la edición (en "solo grabación" no hay otro)
const baseDe = (tipo, hora) => TIPOP[tipo].grab && num(hora) ? (TIPOP[tipo].edic ? 'Edición' : '') : TIPOP[tipo].base;
// El precio "base" es el de la edición; en los presupuestos viejos (sin la hora aparte) es el del trabajo entero
const conBase = p => TIPOP[p.tipo].edic || (TIPOP[p.tipo].grab && !porHora(p));
const isP = id => String(id || '').startsWith('p-');
const mkItems = arr => (Array.isArray(arr) ? arr : []).map(it => typeof it === 'string' ? {id: uid(), t: it} : Object.assign({id: uid()}, it, {t: String((it && it.t) || '')}));
const hoyISO = () => new Date().toLocaleDateString('sv');
const up1 = s => String(s || '').trim().replace(/^([¿¡"“(]?)([a-záéíóúüñ])/, (m, a, b) => a + b.toUpperCase());

function normalizeP(p){
  p = Object.assign({id: 'p-' + uid(), creado: Date.now(), editado: Date.now(), tipo: 'completo', cliente: '', proyecto: '', fecha: hoyISO(),
    rodaje: '', lugar: '', horas: '', validez: '7', intro: '', concepto: '', precio: '', extras: [], ent: [], grab: [], edic: [],
    entrega: '', pago: '', notas: '', moneda: 'ars', cot: null, kind: '', numero: '', grabado: '', datos: '', pagada: false,
    guion: false, pguion: '', cguion: '', gui: []}, p || {});
  if (!TIPOP[p.tipo]) p.tipo = 'completo';
  p.guion = !!p.guion || p.tipo === 'guion';
  p.kind = p.kind === 'fac' ? 'fac' : '';
  p.pagada = !!p.pagada;
  p.hora = p.hora == null ? '' : String(p.hora);   // los presupuestos viejos no tienen la hora aparte: siguen igual
  ['ent', 'grab', 'edic', 'gui'].forEach(k => { p[k] = mkItems(p[k]); });
  p.extras = (Array.isArray(p.extras) ? p.extras : []).map(x => Object.assign({id: uid(), t: '', usd: '', opc: false}, x));
  p.extras.forEach(x => { x.t = String(x.t || ''); x.usd = String(x.usd ?? ''); x.opc = !!x.opc; });
  delete p.redondeo; // ya no se elige: siempre al mil de abajo
  if (!MONEDA.some(m => m[0] === p.moneda)) p.moneda = 'ars';
  p.cot = p.cot && num(p.cot.v) ? {v: num(p.cot.v), fecha: str(p.cot.fecha), mano: !!p.cot.mano} : null;
  ['cliente', 'proyecto', 'fecha', 'rodaje', 'lugar', 'horas', 'validez', 'intro', 'concepto', 'precio', 'entrega', 'pago', 'notas', 'numero', 'grabado', 'datos', 'pguion', 'cguion']
    .forEach(k => { p[k] = p[k] == null ? '' : String(p[k]); });
  return p;
}
/* Uno nuevo arranca con el equipo, la edición y las condiciones del último de ese tipo, así no
   hay que escribir todo de nuevo. Lo que cambia con cada cliente (qué recibe y el precio) arranca
   limpio. El primero de cada tipo usa los valores de siempre. */
function mkPres(tipo){
  const prev = S.pres.filter(x => x.tipo === tipo && !isF(x)).sort((a, b) => b.editado - a.editado)[0];
  const base = {ent: PDEF.ent[tipo], grab: PDEF.grab, edic: PDEF.edic, gui: PDEF.gui, guion: tipo === 'guion', horas: TIPOP[tipo].grab ? '2' : '', hora: String(TARIFA_HORA), concepto: baseDe(tipo, TARIFA_HORA),
    entrega: PDEF.entrega[tipo], pago: PDEF.pago};
  if (prev) Object.assign(base, {grab: prev.grab.map(x => x.t), edic: prev.edic.map(x => x.t), gui: prev.gui.length ? prev.gui.map(x => x.t) : PDEF.gui, horas: prev.horas, validez: prev.validez,
    entrega: prev.entrega, pago: prev.pago, moneda: prev.moneda});
  return normalizeP(Object.assign({id: 'p-' + uid(), tipo, cot: DOLAR.v ? {v: DOLAR.v, fecha: DOLAR.fecha} : null}, base,
    {creado: Date.now(), editado: Date.now(), fecha: hoyISO()}));
}
/* Tus datos para cobrar: salen solos en cada factura sin pagar, con un botón para copiar cada uno.
   Son los mismos de chrismihura.com/pago (pago/index.html): si cambian, hay que cambiarlos en los dos lados.
   La página tiene los datos adentro a propósito: el link solo dice cuál copiar, el monto y el número,
   así nadie puede armar un link que muestre otra cuenta con tu nombre. */
const PAGO = {alias: 'cyss.mp', cvu: '0000003100009296891417'};
function pagoURL(p, k){
  const c = calcP(p), q = new URLSearchParams();
  if (k) q.set('k', k);
  if (p.moneda !== 'usd' && c.total.ars) q.set('m', String(Math.round(c.total.ars)));
  if (p.numero.trim()) q.set('n', p.numero.trim());
  return new URL('../pago/', location.href).href.split('#')[0] + (String(q) ? '#' + q : '');
}
/* Factura de un trabajo ya hecho: el número sigue solo, y el equipo y los datos de pago salen de la última */
const EQ_FIJO = ['Cámara Sony ZV-E10', 'Micrófono RØDE VideoMicro', 'Trípode'];
const sinCorr = arr => arr.filter(t => !/^hasta \d+ correcciones/i.test(t));   // en una factura el trabajo ya está hecho
function mkFac(tipo){
  const facs = S.pres.filter(isF), prev = newest(facs), prevT = newest(facs.filter(x => x.tipo === tipo));
  const nro = facs.reduce((a, x) => Math.max(a, parseInt(x.numero, 10) || 0), 0) + 1;
  const eq = prev && prev.grab.length ? prev.grab.map(x => ({t: x.t, on: usado(x)}))
    : PDEF.grab.map(t => ({t: t.replace(/\s*\(si es necesario\)/, ''), on: EQ_FIJO.includes(t)}));
  return normalizeP({id: 'p-' + uid(), kind: 'fac', tipo, numero: String(nro).padStart(4, '0'), fecha: hoyISO(),
    hora: String(TARIFA_HORA), horas: '', concepto: baseDe(tipo, TARIFA_HORA), grab: eq,
    edic: prevT && prevT.edic.length ? prevT.edic.map(x => x.t) : sinCorr(PDEF.edic), guion: tipo === 'guion',
    gui: prev && prev.gui.length ? prev.gui.map(x => x.t) : sinCorr(PDEF.gui),
    ent: PDEF.ent[tipo], datos: prev ? prev.datos : '', moneda: prev ? prev.moneda : 'ars',
    cot: DOLAR.v ? {v: DOLAR.v, fecha: DOLAR.fecha} : null, creado: Date.now(), editado: Date.now()});
}
function pickCurP(){ if (S.curP && (!curP() || !enModo(curP()))) S.curP = null; }

/* ---- Dólar blue ---- */
const DOLAR = {v: 0, fecha: '', at: 0, prom: null};
function traerDolar(force){
  if (DOLAR.prom) return DOLAR.prom;
  if (!force) {
    try {
      const c = JSON.parse(lsGet('cm-dolar') || 'null');
      if (c && num(c.v) && Date.now() - c.at < 30 * 60e3) { Object.assign(DOLAR, {v: num(c.v), fecha: c.fecha, at: c.at}); return Promise.resolve(DOLAR); }
    } catch (e) {}
  }
  const get = async (url, pick) => {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000);
    try { const r = await fetch(url, {signal: ctl.signal, cache: 'no-store'}); if (!r.ok) throw new Error(r.status); return pick(await r.json()); }
    finally { clearTimeout(tm); }
  };
  DOLAR.prom = (async () => {
    let x = null;
    try { x = await get('https://dolarapi.com/v1/dolares/blue', j => ({v: num(j.venta), fecha: str(j.fechaActualizacion)})); } catch (e) {}
    if (!x || !x.v) try { x = await get('https://api.bluelytics.com.ar/v2/latest', j => ({v: num(j.blue && j.blue.value_sell), fecha: str(j.last_update)})); } catch (e) {}
    if (x && x.v) { Object.assign(DOLAR, x, {at: Date.now()}); lsSet('cm-dolar', JSON.stringify({v: DOLAR.v, fecha: DOLAR.fecha, at: DOLAR.at})); }
    DOLAR.prom = null;
    return DOLAR;
  })();
  return DOLAR.prom;
}
/* Presupuestos que se armaron sin conexión: les ponemos el dólar en cuanto llega */
function fillCot(){
  if (!DOLAR.v) return;
  S.pres.forEach(p => { if (!p.cot) { p.cot = {v: DOLAR.v, fecha: DOLAR.fecha}; touch(p); } });
}
function onDolar(){
  fillCot();
  if (!PM() || S.visor) return;
  const p = curP(); if (!p) return;
  const m = $('#pcot-meta'); if (m) m.innerHTML = cotMetaHTML(p);
  const i = $('input[data-pb="cotv"]'); if (i && !i.value && p.cot) i.value = p.cot.v;
  updCalc(p); renderSideList();
}
function fmtCuando(iso){
  const d = new Date(iso); if (!iso || isNaN(d)) return '';
  return d.toLocaleString('es-AR', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}).replace(/\./g, '');
}

/* ---- Cuentas ---- */
/* Siempre al mil de abajo: USD 150 a $ 1.705 = $ 255.750 → $ 255.000 (montos chiquitos, a los $ 100 de abajo) */
const redondear = v => { const s = v >= 1000 ? 1000 : 100; return Math.floor(v / s + 1e-9) * s; };
function calcP(p){
  const r = p.cot ? p.cot.v : 0;
  const line = usd => ({usd, ars: r && usd ? redondear(usd * r) : 0});
  const min = porHora(p) ? Math.round(horasDe(p.horas) * 60) : 0;
  const grab = min ? Object.assign(line(grabUSD(min, p.hora)), {min}) : null;   // la grabación: el tiempo exacto × la hora
  const gui = line(servDe(p).guion ? num(p.pguion) : 0);
  const base = line(conBase(p) ? num(p.precio) : 0);
  const ex = p.extras.map(x => Object.assign({x}, line(num(x.usd))));
  const vis = ex.filter(e => e.x.t.trim() || e.usd);
  const inc = vis.filter(e => isF(p) || !e.x.opc), opc = isF(p) ? [] : vis.filter(e => e.x.opc);   // en una factura todo suma
  const total = inc.reduce((a, e) => ({usd: a.usd + e.usd, ars: a.ars + e.ars}), {usd: gui.usd + base.usd + (grab ? grab.usd : 0), ars: gui.ars + base.ars + (grab ? grab.ars : 0)});
  return {r, gui, grab, base, ex, inc, opc, total};
}
/* Las líneas que ve el cliente: guion, grabación (por tiempo), edición y los adicionales.
   Solo las que tienen precio; si ninguna tiene, queda el nombre del trabajo. */
function lineasP(p, c){
  const T = TIPOP[p.tipo], usdH = p.moneda !== 'ars' ? ` <small>${fmtUSD(num(p.hora))} la hora</small>` : '';
  const all = [
    servDe(p).guion ? [esc(up1(p.cguion) || 'Guion'), c.gui] : null,
    c.grab ? [`Grabación · ${fmtDur(c.grab.min / 60)}${usdH}`, c.grab] : null,
    conBase(p) ? [esc(up1(p.concepto) || baseDe(p.tipo, p.hora) || T.base), c.base] : null,
    ...c.inc.map(e => [esc(up1(e.x.t) || 'Adicional'), e]),
  ].filter(Boolean);
  const con = all.filter(([, l]) => l.usd);
  return con.length ? con : all.slice(0, 1);
}
const fmtN = n => Math.round(n).toLocaleString('es-AR');
const fmtARS = n => '$ ' + fmtN(n);
const fmtUSD = n => 'USD ' + (Math.round(n * 100) / 100).toLocaleString('es-AR', {maximumFractionDigits: 2});
/* Cómo ve el cliente un monto: en pesos, en dólares o los dos */
function monto(l, p){
  if (!l.usd) return '—';
  if (p.moneda === 'usd' || !l.ars) return fmtUSD(l.usd);
  return fmtARS(l.ars) + (p.moneda === 'ambas' ? ` <small>${fmtUSD(l.usd)}</small>` : '');
}
function fmtHoras(h){
  const n = horasDe(h); if (!n) return '';
  return Math.round(n * 60) % 60 ? fmtDur(n) : hTxt(Math.round(n));
}
const fechaLarga = d => d.toLocaleDateString('es-AR', {day: 'numeric', month: 'long', year: 'numeric'});

/* ---- El documento que recibe el cliente (vista previa y PDF) ---- */
// La tilde de las listas va dibujada adentro (no como fondo), así sale igual en el PDF
const CK = '<svg class="pp__ck" viewBox="0 0 24 24" fill="none" stroke="#ffd600" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
function presDocHTML(p){
  const T = TIPOP[p.tipo], c = calcP(p);
  const emit = /^\d{4}-\d{2}-\d{2}$/.test(p.fecha) ? new Date(p.fecha + 'T12:00:00') : new Date(p.creado);
  const val = num(p.validez), hasta = val ? new Date(emit.getTime() + Math.round(val) * 864e5) : null;
  const meta = [
    p.cliente.trim() ? ['Cliente', esc(p.cliente.trim())] : null,
    T.grab ? ['Rodaje', esc(up1(p.rodaje) || 'A definir')] : null,
    T.grab && p.lugar.trim() ? ['Lugar', esc(p.lugar.trim())] : null,
    T.grab && horasDe(p.horas) ? ['Duración', esc(fmtHoras(p.horas))] : null,
  ].filter(Boolean);
  const lis = arr => arr.filter(x => x.t.trim()).map(x => `<li>${CK}<span>${esc(up1(x.t))}</span></li>`).join('');
  const ent = p.ent.filter(x => x.t.trim());
  const boxes = [
    servDe(p).guion && lis(p.gui) ? `<div class="pp__box"><h3><span>Guion</span></h3><ul class="pp__list">${lis(p.gui)}</ul></div>` : '',
    T.grab && (lis(p.grab) || horasDe(p.horas)) ? `<div class="pp__box"><h3><span>Grabación</span>${horasDe(p.horas) ? `<em>${esc(fmtHoras(p.horas))} de rodaje</em>` : ''}</h3>${lis(p.grab) ? `<ul class="pp__list">${lis(p.grab)}</ul>` : ''}</div>` : '',
    T.edic && lis(p.edic) ? `<div class="pp__box"><h3><span>Edición</span></h3><ul class="pp__list">${lis(p.edic)}</ul></div>` : '',
  ].filter(Boolean);
  const lns = lineasP(p, c);
  const big = !c.total.usd ? '—' : p.moneda === 'usd' || !c.total.ars ? fmtUSD(c.total.usd) : fmtARS(c.total.ars);
  const sub = c.total.usd && c.total.ars && p.moneda === 'ambas' ? fmtUSD(c.total.usd) : '';
  const conds = [
    p.pago.trim() ? ['Forma de pago', esc(up1(p.pago)).replace(/\n+/g, '<br>')] : null,
    p.entrega.trim() ? ['Entrega', esc(up1(p.entrega)).replace(/\n+/g, '<br>')] : null,
    hasta ? ['Validez', `Hasta el ${esc(fechaLarga(hasta))}`] : null,
  ].filter(Boolean);
  return `<div class="pp" data-tipo="${p.tipo}">
    <header class="pp__top">${WM}<div class="pp__ref"><span class="pp__k">Presupuesto</span><span>${esc(fechaLarga(emit))}</span></div></header>
    <section class="pp__hero">
      <div class="pp__eyebrow"><i></i>${esc(nomServ(p))}</div>
      <h1 class="pp__title">${titleMix(p.proyecto.trim() || 'Presupuesto')}</h1>
      ${p.intro.trim() ? `<p class="pp__intro">${esc(up1(p.intro))}</p>` : ''}
      ${meta.length ? `<dl class="pp__meta">${meta.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
    </section>
    ${ent.length ? `<section class="pp__sec"><h2 class="pp__h">Lo que <i>recibís</i></h2><ol class="pp__ent">${ent.map((x, i) => `<li><span>${pad(i + 1)}</span><b>${esc(up1(x.t))}</b></li>`).join('')}</ol></section>` : ''}
    ${boxes.length ? `<section class="pp__sec"><h2 class="pp__h">Qué <i>incluye</i></h2><div class="pp__cols${boxes.length === 1 ? ' one' : boxes.length === 3 ? ' three' : ''}">${boxes.join('')}</div></section>` : ''}
    <section class="pp__valor">
      <div class="pp__vl"><span class="pp__k">El valor</span>
        ${lns.length > 1 ? `<div class="pp__lines">${lns.map(([t, l]) => `<div class="pp__ln"><span>${t}</span><b>${monto(l, p)}</b></div>`).join('')}</div>`
          : `<p class="pp__vc">${lns.length ? lns[0][0] : esc(T.base)}</p>`}
      </div>
      <div class="pp__vt"><span class="pp__k">Total</span><b>${big}</b>${sub ? `<small>${sub}</small>` : ''}</div>
      ${c.opc.length ? `<div class="pp__vo"><span class="pp__k">Opcionales: si los querés sumar</span>${c.opc.map(e => `<div class="pp__ln"><span>${esc(up1(e.x.t) || 'Adicional')}</span><b>+ ${monto(e, p)}</b></div>`).join('')}</div>` : ''}
    </section>
    ${conds.length || p.notas.trim() ? `<section class="pp__sec pp__cond"><h2 class="pp__h">Cómo <i>seguimos</i></h2>
      ${conds.length ? `<div class="pp__cg">${conds.map(([k, v]) => `<div><span class="pp__k">${k}</span><p>${v}</p></div>`).join('')}</div>` : ''}
      ${p.notas.trim() ? `<p class="pp__notas">${esc(up1(p.notas)).replace(/\n+/g, '<br>')}</p>` : ''}</section>` : ''}
    <div class="pp__gap"></div>
    <footer class="pp__foot">${WM}<span>Edición y dirección audiovisual</span><span>chrismihura.com · @chrismihura</span></footer>
  </div>`;
}

/* ---- La factura que recibe el cliente ---- */
function facDocHTML(p){
  const T = TIPOP[p.tipo], c = calcP(p), real = T.grab ? horasDe(p.horas) : 0;
  const emit = parseISO(p.fecha) || new Date(p.creado), gd = T.grab ? parseISO(p.grabado) : null;
  const meta = [
    p.cliente.trim() ? ['Cliente', esc(p.cliente.trim())] : null,
    gd ? ['Grabación', esc(fechaLarga(gd))] : null,
    T.grab && p.lugar.trim() ? ['Lugar', esc(p.lugar.trim())] : null,
    real ? ['Duración', esc(fmtDur(real))] : null,
  ].filter(Boolean);
  const lis = arr => arr.filter(x => x.t.trim()).map(x => `<li>${CK}<span>${esc(up1(x.t))}</span></li>`).join('');
  const eq = T.grab ? lis(p.grab.filter(usado)) : '', ed = T.edic ? lis(p.edic) : '';
  const gu = servDe(p).guion ? lis(p.gui) : '';
  const boxes = [
    gu ? `<div class="pp__box"><h3><span>Guion</span></h3><ul class="pp__list">${gu}</ul></div>` : '',
    eq ? `<div class="pp__box"><h3><span>Equipo usado</span>${real ? `<em>${esc(fmtDur(real))} de grabación</em>` : ''}</h3><ul class="pp__list">${eq}</ul></div>` : '',
    ed ? `<div class="pp__box"><h3><span>Edición</span></h3><ul class="pp__list">${ed}</ul></div>` : '',
  ].filter(Boolean);
  const ent = p.ent.filter(x => x.t.trim()), lns = lineasP(p, c), nro = p.numero.trim();
  const big = !c.total.usd ? '—' : p.moneda === 'usd' || !c.total.ars ? fmtUSD(c.total.usd) : fmtARS(c.total.ars);
  const sub = c.total.usd && c.total.ars && p.moneda === 'ambas' ? fmtUSD(c.total.usd) : '';
  const conds = [
    p.datos.trim() ? [p.pagada ? 'Datos para el pago' : 'Otros datos', esc(p.datos.trim()).replace(/\n+/g, '<br>')] : null,
    ['Estado', p.pagada ? 'Pagada. ¡Gracias!' : 'Pendiente de pago'],
  ].filter(Boolean);
  const dp = (k, n, v, cls) => `<div class="pp__dp"><span class="pp__k">${n}</span><b class="${cls || ''}">${esc(v)}</b><a class="pp__copy" href="${esc(pagoURL(p, k))}" target="_blank" rel="noopener" data-act="copy-pago" data-copy="${esc(v)}" data-n="${n}">${ico(UI.copy)}<span>Copiar ${n === 'Alias' ? 'alias' : n}</span></a></div>`;
  const pago = p.pagada ? '' : `<div class="pp__pago">${dp('a', 'Alias', PAGO.alias)}${dp('c', 'CVU', PAGO.cvu, 'num')}</div>`;
  return `<div class="pp pp--fac" data-tipo="${p.tipo}">
    <header class="pp__top">${WM}<div class="pp__ref"><span class="pp__k">Factura${nro ? ' N.º ' + esc(nro) : ''}</span><span>${esc(fechaLarga(emit))}</span>${p.pagada ? '<span class="pp__pagada">Pagada</span>' : ''}</div></header>
    <section class="pp__hero">
      <div class="pp__eyebrow"><i></i>${esc(nomServ(p))}</div>
      <h1 class="pp__title">${titleMix(p.proyecto.trim() || 'Factura')}</h1>
      ${meta.length ? `<dl class="pp__meta">${meta.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}
    </section>
    ${ent.length ? `<section class="pp__sec"><h2 class="pp__h">Lo que <i>recibiste</i></h2><ol class="pp__ent">${ent.map((x, i) => `<li><span>${pad(i + 1)}</span><b>${esc(up1(x.t))}</b></li>`).join('')}</ol></section>` : ''}
    ${boxes.length ? `<section class="pp__sec"><h2 class="pp__h">Qué <i>incluyó</i></h2><div class="pp__cols${boxes.length === 1 ? ' one' : boxes.length === 3 ? ' three' : ''}">${boxes.join('')}</div></section>` : ''}
    <section class="pp__valor">
      <div class="pp__vl"><span class="pp__k">Detalle</span>
        ${lns.length ? `<div class="pp__lines">${lns.map(([t, l]) => `<div class="pp__ln"><span>${t}</span><b>${monto(l, p)}</b></div>`).join('')}</div>` : `<p class="pp__vc">${esc(T.base)}</p>`}
      </div>
      <div class="pp__vt"><span class="pp__k">${p.pagada ? 'Total pagado' : 'Total a pagar'}</span><b>${big}</b>${sub ? `<small>${sub}</small>` : ''}</div>
    </section>
    <section class="pp__sec pp__cond"><h2 class="pp__h">${p.pagada ? 'El <i>pago</i>' : 'Cómo <i>pagar</i>'}</h2>
      ${pago}
      <div class="pp__cg">${conds.map(([k, v]) => `<div><span class="pp__k">${k}</span><p>${v}</p></div>`).join('')}</div>
      ${p.notas.trim() ? `<p class="pp__notas">${esc(up1(p.notas)).replace(/\n+/g, '<br>')}</p>` : ''}</section>
    <div class="pp__gap"></div>
    <footer class="pp__foot">${WM}<span>Edición y dirección audiovisual</span><span>chrismihura.com · @chrismihura</span></footer>
  </div>`;
}
const docOf = p => isF(p) ? facDocHTML(p) : presDocHTML(p);

/* ---- Armar ---- */
const selP = (k, opts, val) => ddHTML(`data-pb="${k}"`, opts, val);
const calcCell = (l, c) => c.r && l.usd ? '= ' + fmtARS(l.ars) : '';
function totalHTML(p, c = calcP(p)){
  if (!c.total.usd) return '<span class="lbl">Total</span><b>—</b><small>Poné el precio en dólares.</small>';
  if (!c.r) return `<span class="lbl">Total</span><b>${fmtUSD(c.total.usd)}</b><small>Falta el dólar para pasarlo a pesos.</small>`;
  const exacto = c.total.usd * c.r;
  const nota = Math.round(exacto) === c.total.ars ? '' : ` = ${fmtARS(exacto)}, redondeado`;
  return `<span class="lbl">Total</span><b>${fmtARS(c.total.ars)}</b><small>${fmtUSD(c.total.usd)} × ${fmtARS(c.r)}${nota}</small>`;
}
const fmtUSD2 = n => 'USD ' + n.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
function cobTxt(p){
  const n = horasDe(p.horas); if (!n) return '';
  if (!porHora(p)) return fmtDur(n);
  const min = Math.round(n * 60), exacto = min * num(p.hora) / 60, usd = grabUSD(min, p.hora);
  return `${fmtDur(n)} × ${fmtUSD(num(p.hora))} la hora = <b>${fmtUSD(usd)}</b>${Math.abs(exacto - usd) > .004 ? ` <span>(${fmtUSD2(exacto)}, redondeado)</span>` : ''}`;
}
const COB_AYUDA = 'Se cobra el tiempo exacto, minuto a minuto, redondeado al dólar.';
function horasHTML(p, lbl){
  return `<div class="phoras"><label class="dato"><span>${lbl}</span><input data-pb="horas" value="${esc(p.horas)}" autocomplete="off" placeholder="Ej.: 1:20 o 40 min" aria-label="${lbl}"></label>
    <p class="phoras__cob" id="horas-cob">${cobTxt(p) || COB_AYUDA}</p></div>`;
}
function grabCell(p, c){
  if (!porHora(p)) return '<small>Poné lo que vale la hora.</small>';
  if (!c.grab) return '<small>Falta cuánto duró.</small>';
  return `${fmtDur(c.grab.min / 60)} = ${fmtUSD(c.grab.usd)}${c.r ? `<small>${fmtARS(c.grab.ars)}</small>` : ''}`;
}
function cotMetaHTML(p){
  const v = p.cot ? p.cot.v : 0;
  const cuando = p.cot ? (p.cot.mano ? 'Lo escribiste a mano' : `Venta · ${fmtCuando(p.cot.fecha) || 'sin fecha'}`) : 'No lo pude traer: escribilo a mano';
  const hoy = DOLAR.v && v && DOLAR.v !== v ? `<button class="lnk" data-act="p-dolar-hoy">Hoy está a ${fmtARS(DOLAR.v)}: usar ese</button>` : `<button class="lnk" data-act="p-dolar">Actualizar</button>`;
  return `<small>${esc(cuando)}</small>${hoy}`;
}
function plistHTML(p, k, h, sub, ph){
  return `<section class="pcard" id="pl-${k}">
    <div class="pcard__h"><h3>${h}</h3><span class="pcard__sub">${sub}</span></div>
    ${k === 'grab' ? horasHTML(p, 'Duración del rodaje') : ''}
    <ul class="plist">${p[k].map(it => `<li><span class="plist__ck">${ico(UI.check)}</span><textarea class="in" rows="1" data-pb="it:${k}:${it.id}" aria-label="${esc(ph)}">${esc(it.t)}</textarea><button class="tbtn" data-act="p-del-item" data-l="${k}" data-i="${it.id}" aria-label="Quitar">${ico(UI.close)}</button></li>`).join('')}</ul>
    <input class="in2 plist__add" data-padd="${k}" placeholder="+ ${esc(ph)}" autocomplete="off" enterkeyhint="done" aria-label="Agregar">
  </section>`;
}
function valorHTML(p){
  const c = calcP(p), T = TIPOP[p.tipo];
  return `<section class="pcard pval" id="pval">
    <div class="pcard__h"><h3>El <i>valor</i></h3><span class="pcard__sub">Ponelo en dólares: aparece en pesos con el dólar blue, redondeado.</span></div>
    ${servDe(p).guion ? `<div class="pval__row">
      <input class="in pval__t" data-pb="cguion" value="${esc(p.cguion || 'Guion')}" placeholder="Guion" autocomplete="off" aria-label="Qué se cobra del guion">
      <label class="pval__usd"><span>USD</span><input data-pb="pguion" value="${esc(p.pguion)}" inputmode="decimal" placeholder="0" autocomplete="off" aria-label="Precio del guion en dólares"></label>
      <span class="pval__ars" id="ars-gui">${calcCell(c.gui, c)}</span>
    </div>` : ''}
    ${T.grab ? `<div class="pval__row pval__row--h">
      <span class="pval__t pval__lbl">Grabación<small>${COB_AYUDA}</small></span>
      <label class="pval__usd"><span>USD</span><input data-pb="hora" value="${esc(p.hora)}" inputmode="decimal" placeholder="${TARIFA_HORA}" autocomplete="off" aria-label="Lo que vale la hora de grabación, en dólares"><em>/ hora</em></label>
      <span class="pval__ars" id="ars-grab">${grabCell(p, c)}</span>
    </div>` : ''}
    ${conBase(p) ? `<div class="pval__row">
      <input class="in pval__t" data-pb="concepto" value="${esc(p.concepto)}" placeholder="${esc(baseDe(p.tipo, p.hora) || T.base)}" autocomplete="off" aria-label="Qué se cobra de la edición">
      <label class="pval__usd"><span>USD</span><input data-pb="precio" value="${esc(p.precio)}" inputmode="decimal" placeholder="0" autocomplete="off" aria-label="Precio en dólares"></label>
      <span class="pval__ars" id="ars-base">${calcCell(c.base, c)}</span>
    </div>` : ''}
    ${c.ex.map(e => { const x = e.x; return `<div class="pval__row pval__row--ex">
      <input class="in pval__t" data-pb="ex:${x.id}:t" value="${esc(x.t)}" placeholder="Ej.: Un video extra en vertical" autocomplete="off" aria-label="Adicional">
      <label class="pval__usd"><span>USD</span><input data-pb="ex:${x.id}:usd" value="${esc(x.usd)}" inputmode="decimal" placeholder="0" autocomplete="off" aria-label="Precio del adicional en dólares"></label>
      <span class="pval__ars" data-ars-ex="${x.id}">${calcCell(e, c)}</span>
      <span class="pval__end">${isF(p) ? '' : `<label class="switch"><input type="checkbox" data-act-change="p-ex-opc" data-ex="${x.id}" ${x.opc ? 'checked' : ''}><span></span>Opcional</label>`}
      <button class="tbtn" data-act="p-ex-del" data-ex="${x.id}" aria-label="Quitar adicional">${ico(UI.close)}</button></span>
    </div>`; }).join('')}
    <button class="pval__add" data-act="p-ex-add">${ico(UI.plus)} Agregar un adicional</button>
    ${p.extras.length && !isF(p) ? '<p class="pval__hint">Los opcionales aparecen abajo del total, para que el cliente elija si los suma. No cuentan en el total.</p>' : ''}
    <div class="pval__tot" id="ptotal">${totalHTML(p, c)}</div>
    <div class="pval__opts">
      <div class="pcot"><label class="dato"><span>Dólar blue</span><em>$</em><input data-pb="cotv" value="${p.cot ? esc(p.cot.v) : ''}" inputmode="decimal" placeholder="—" autocomplete="off" aria-label="Dólar blue en pesos"></label>
        <div class="pcot__meta" id="pcot-meta">${cotMetaHTML(p)}</div></div>
      <label class="dato"><span>El cliente ve</span>${selP('moneda', MONEDA, p.moneda)}</label>
    </div>
  </section>`;
}
const TIPOF = {completo: 'Grabaste y editaste.', edicion: 'Editaste material del cliente.', grabacion: 'Grabaste y entregaste el material.', guion: 'Escribiste el guion.'};
const SDESC = {guion: 'La idea, las escenas y los diálogos.', grab: 'El rodaje, con tu equipo.', edic: 'El montaje, el color y el sonido.'};
const SDESCF = {guion: 'Escribiste el guion.', grab: 'Grabaste.', edic: 'Editaste.'};
const tiposHTML = (p, desc) => { const sv = servDe(p); return `<p class="pcard__lbl ptipos__lbl">Qué incluye<span>Tocá para sumar o sacar: puede ser una sola cosa o varias.</span></p>
  <div class="ptipos" role="group" aria-label="Qué incluye">${SERV.map(([k, n]) => `<button class="ptipo ${sv[k] ? 'on' : ''}" aria-pressed="${sv[k]}" data-act="p-serv" data-s="${k}">${ico(SICO[k])}<i class="ptipo__ck">${ico(UI.check)}</i><b>${n}</b><span>${esc(desc(k))}</span></button>`).join('')}</div>`; };
function grabCardF(p){
  return `<section class="pcard" id="pl-grab">
    <div class="pcard__h"><h3>La <i>grabación</i></h3><span class="pcard__sub">Cuánto duró y con qué equipo.</span></div>
    ${horasHTML(p, 'Duración de la grabación')}
    <p class="pcard__lbl">Equipo que usaste<span>Tildá lo que usaste: solo eso sale en la factura.</span></p>
    <ul class="plist plist--ck">${p.grab.map(it => `<li class="${usado(it) ? '' : 'off'}"><label class="pck"><input type="checkbox" data-act-change="f-eq" data-i="${it.id}" ${usado(it) ? 'checked' : ''} aria-label="Lo usé"><span>${ico(UI.check)}</span></label><textarea class="in" rows="1" data-pb="it:grab:${it.id}" aria-label="Equipo">${esc(it.t)}</textarea><button class="tbtn" data-act="p-del-item" data-l="grab" data-i="${it.id}" aria-label="Quitar">${ico(UI.close)}</button></li>`).join('')}</ul>
    <input class="in2 plist__add" data-padd="grab" placeholder="+ Agregar equipo" autocomplete="off" enterkeyhint="done" aria-label="Agregar equipo">
  </section>`;
}
function vArmarF(p){
  const T = TIPOP[p.tipo];
  return `<article class="doc doc--write pform">
    <header class="cab">
      <input class="in cab__cli" data-pb="cliente" value="${esc(p.cliente)}" placeholder="Cliente" autocomplete="off" spellcheck="false" aria-label="Cliente">
      <textarea class="in cab__tit" rows="1" data-pb="proyecto" placeholder="Qué video fue" aria-label="Nombre del trabajo">${esc(p.proyecto)}</textarea>
      ${tiposHTML(p, k => SDESCF[k])}
      <div class="datos pdatos">
        <label class="dato"><span>Factura N.º</span><input data-pb="numero" value="${esc(p.numero)}" inputmode="numeric" autocomplete="off" placeholder="0001" aria-label="Número de factura"></label>
        <label class="dato"><span>Fecha</span>${fechaHTML('data-pb="fecha"', p.fecha, 'Fecha de la factura')}</label>
        ${T.grab ? `<label class="dato"><span>Se grabó el</span>${fechaHTML('data-pb="grabado"', p.grabado, 'Día de la grabación')}</label>
        <label class="dato"><span>Lugar</span><input data-pb="lugar" value="${esc(p.lugar)}" placeholder="Opcional" autocomplete="off" spellcheck="false" aria-label="Lugar de la grabación"></label>` : ''}
      </div>
    </header>
    ${servDe(p).guion ? plistHTML(p, 'gui', 'El <i>guion</i>', 'Lo que hiciste en el guion.', 'Ej.: Storyboard') : ''}
    ${T.grab ? grabCardF(p) : ''}
    ${T.edic ? plistHTML(p, 'edic', 'La <i>edición</i>', 'Lo que hiciste en la edición.', 'Ej.: Subtítulos') : ''}
    ${plistHTML(p, 'ent', 'Lo que <i>entregaste</i>', 'Lo que se llevó el cliente.', 'Ej.: 3 reels en vertical')}
    ${valorHTML(p)}
    <section class="pcard">
      <div class="pcard__h"><h3>El <i>pago</i></h3><span class="pcard__sub">Para que el cliente sepa cómo pagarte.</span></div>
      <label class="switch fpag"><input type="checkbox" data-act-change="f-pagada" ${p.pagada ? 'checked' : ''}><span></span>Ya me la pagaron</label>
      <p class="pcard__lbl">Tus datos para cobrar<span>${p.pagada ? 'Como ya está pagada, no salen en la factura.' : 'Salen solos en la factura, cada uno con un botón para copiarlo.'}</span></p>
      <div class="fpago${p.pagada ? ' off' : ''}" id="fpago">
        <div><span class="lbl">Alias</span><b>${esc(PAGO.alias)}</b></div>
        <div><span class="lbl">CVU</span><b class="num">${esc(PAGO.cvu)}</b></div>
      </div>
      <label class="fld"><span class="lbl">Otros datos para el pago</span><textarea class="in2" rows="1" data-pb="datos" placeholder="Opcional. Ej.: También en efectivo">${esc(p.datos)}</textarea></label>
      <label class="fld"><span class="lbl">Notas</span><textarea class="in2" rows="1" data-pb="notas" placeholder="Opcional. Ej.: ¡Gracias por confiar en mi trabajo!">${esc(p.notas)}</textarea></label>
    </section>
    <div class="pform__end"><button class="btn-g" data-act="pview" data-v="ver">Ver cómo queda</button><button class="btn-y" data-act="pdf-p">${ico(UI.pdf)} Descargar PDF</button></div>
  </article>`;
}
function vArmar(p){
  if (isF(p)) return vArmarF(p);
  const T = TIPOP[p.tipo];
  return `<article class="doc doc--write pform">
    <header class="cab">
      <input class="in cab__cli" data-pb="cliente" value="${esc(p.cliente)}" placeholder="Cliente" autocomplete="off" spellcheck="false" aria-label="Cliente">
      <textarea class="in cab__tit" rows="1" data-pb="proyecto" placeholder="Nombre del proyecto" aria-label="Nombre del proyecto">${esc(p.proyecto)}</textarea>
      ${tiposHTML(p, k => SDESC[k])}
      <div class="datos pdatos">
        <label class="dato"><span>Fecha</span>${fechaHTML('data-pb="fecha"', p.fecha, 'Fecha del presupuesto')}</label>
        ${T.grab ? `<label class="dato"><span>Rodaje</span><input data-pb="rodaje" value="${esc(p.rodaje)}" placeholder="A definir" autocomplete="off" spellcheck="false" aria-label="Fecha del rodaje"><button type="button" class="dato__cal" data-cal-txt aria-haspopup="dialog" aria-expanded="false" aria-label="Elegir el día del rodaje en el calendario">${ico(UI.cal)}</button></label>
        <label class="dato"><span>Lugar</span><input data-pb="lugar" value="${esc(p.lugar)}" placeholder="Ej.: Nogoyá, Entre Ríos" autocomplete="off" spellcheck="false" aria-label="Lugar del rodaje"></label>` : ''}
        <label class="dato"><span>Válido por</span><input data-pb="validez" value="${esc(p.validez)}" inputmode="numeric" autocomplete="off" placeholder="—" aria-label="Días de validez"><em>días</em></label>
      </div>
      <label class="idea"><span>La idea</span><textarea class="in" rows="1" data-pb="intro" placeholder="Opcional. En una frase, qué vamos a hacer.">${esc(p.intro)}</textarea></label>
    </header>
    ${plistHTML(p, 'ent', 'Lo que <i>recibe</i>', 'Lo que se lleva el cliente.', 'Ej.: 2 videoclips en horizontal')}
    ${servDe(p).guion ? plistHTML(p, 'gui', 'El <i>guion</i>', 'Lo que incluye el guion.', 'Ej.: Storyboard') : ''}
    ${T.grab ? plistHTML(p, 'grab', 'La <i>grabación</i>', 'El equipo y lo que incluye el rodaje.', 'Agregar equipo') : ''}
    ${T.edic ? plistHTML(p, 'edic', 'La <i>edición</i>', 'Lo que hacés en edición.', 'Ej.: Subtítulos') : ''}
    ${valorHTML(p)}
    <section class="pcard">
      <div class="pcard__h"><h3>Cómo <i>seguimos</i></h3><span class="pcard__sub">Lo que el cliente tiene que saber para confirmar.</span></div>
      <label class="fld"><span class="lbl">Forma de pago</span><textarea class="in2" rows="1" data-pb="pago" placeholder="Ej.: 50% para reservar la fecha y 50% al entregar.">${esc(p.pago)}</textarea></label>
      <label class="fld"><span class="lbl">Entrega</span><input class="in2" data-pb="entrega" value="${esc(p.entrega)}" placeholder="Ej.: A los 7 días hábiles de la grabación" autocomplete="off"></label>
      <label class="fld"><span class="lbl">Notas</span><textarea class="in2" rows="1" data-pb="notas" placeholder="Opcional. Ej.: Los traslados fuera de la ciudad se cotizan aparte.">${esc(p.notas)}</textarea></label>
    </section>
    <div class="pform__end"><button class="btn-g" data-act="pview" data-v="ver">Ver cómo queda</button><button class="btn-y" data-act="pdf-p">${ico(UI.pdf)} Descargar PDF</button></div>
  </article>`;
}
function vVer(p){
  return `<article class="doc pver">
    <div class="note-bar"><p><b>Así ${isF(p) ? 'la' : 'lo'} recibe tu cliente.</b> Tocá <b>Descargar PDF</b> y, donde dice Destino, elegí <b>Guardar como PDF</b>.</p>
      <button class="btn-y btn-sm" data-act="pdf-p">${ico(UI.pdf)} Descargar PDF</button></div>
    <div class="pp-stage" id="pp-stage">${docOf(p)}</div>
  </article>`;
}
function fitPreview(){
  const st = $('#pp-stage'); if (!st) return;
  st.style.setProperty('--k', Math.min(1, st.clientWidth / 794).toFixed(4));
}
addEventListener('resize', () => { if (PM() && S.pview === 'ver') fitPreview(); });

/* ---- Marco ---- */
function listPHTML(){
  const q = (S.q || '').toLowerCase().trim(), F = S.modo === 'fac', mios = S.pres.filter(enModo);
  if (!mios.length) return `<p class="side__empty">Todavía no tenés ${F ? 'facturas' : 'presupuestos'}.</p>`;
  const list = [...mios].sort((a, b) => b.editado - a.editado).filter(p => !q || `${p.cliente} ${p.proyecto} ${nomServ(p)} ${p.numero}`.toLowerCase().includes(q));
  if (!list.length) return `<p class="side__empty">Nada con “${esc(S.q)}”.</p>`;
  return list.map(p => {
    const c = calcP(p), tot = !c.total.usd ? '' : c.total.ars && p.moneda !== 'usd' ? fmtARS(c.total.ars) : fmtUSD(c.total.usd);
    const meta = F ? [p.numero.trim() ? 'N.º ' + p.numero.trim() : '', p.pagada ? 'Pagada' : 'Sin pagar', tot] : [nomServ(p), tot];
    return `<button class="gi ${p.id === S.curP ? 'on' : ''}" data-act="open-p" data-id="${p.id}"><span class="gi__cli">${esc(p.cliente || 'Sin cliente')}</span><span class="gi__tit">${esc(p.proyecto || 'Sin nombre')}</span><span class="gi__meta">${esc([...meta, ago(p.editado)].filter(Boolean).join(' · '))}</span></button>`;
  }).join('');
}
function presTopHTML(p){
  return `<button class="ico top__back" data-act="lista" aria-label="${isF(p) ? 'Mis facturas' : 'Mis presupuestos'}">${ico(UI.back)}</button>
    <div class="top__crumb"><span>${esc(p.cliente || 'Sin cliente')}</span><b>${esc(p.proyecto || 'Sin nombre')}</b></div>
    <nav class="seg">${PVIEWS.map(([v, n]) => `<button class="${S.pview === v ? 'on' : ''}" data-act="pview" data-v="${v}">${n}</button>`).join('')}</nav>
    <div class="top__right"><span class="save" id="save">Guardado</span>
      <button class="ico" data-act="more-p" aria-label="Más opciones">${ico(UI.more)}</button>
      <button class="btn-y top__share" data-act="pdf-p" aria-label="Descargar PDF">${ico(UI.pdf)}<span>Descargar PDF</span></button></div>`;
}
const presMainHTML = p => S.pview === 'ver' ? vVer(p) : vArmar(p);
function presEmptyHTML(){
  if (S.modo === 'fac') return `<div class="welcome welcome--in"><span class="side__app">Facturas</span>
    <h1>Tu primera <i>factura</i></h1>
    <p>Para cobrar un trabajo que ya hiciste. Elegís qué hiciste (guion, grabación, edición o varias), ponés el precio de cada cosa y cuánto duró la grabación, y el total se calcula solo.</p>
    <div class="welcome__row"><button class="btn-y" data-act="new-p">${ico(UI.plus)} Nueva factura</button></div></div>`;
  return `<div class="welcome welcome--in"><span class="side__app">Presupuestos</span>
    <h1>Tu primer <i>presupuesto</i></h1>
    <p>Elegí qué incluye: guion, grabación, edición o varias. Ponés el precio de cada cosa en dólares y aparece en pesos con el dólar blue del día.</p>
    <div class="welcome__row"><button class="btn-y" data-act="new-p">${ico(UI.plus)} Nuevo presupuesto</button><button class="btn-g" data-act="modo" data-m="guiones">Ir a guiones</button></div></div>`;
}
function renderPres(app){
  pickCurP();
  const p = curP();
  if (!p) S.screen = 'lista';
  document.body.classList.add('pres');
  document.body.classList.toggle('has-tabs', !!p);
  document.body.classList.toggle('show-list', S.screen === 'lista');
  document.body.dataset.view = p ? 'p-' + S.pview : '';
  document.body.classList.remove('fmt-h', 'fmt-s', 'fmt-v');
  app.innerHTML = `<div class="shell"><aside class="side" id="side">${sideHTML()}</aside>
    <div class="main">${p ? `<header class="top" id="top">${presTopHTML(p)}</header><main id="main">${presMainHTML(p)}</main>
      <nav class="tabbar tabbar--2">${PVIEWS.map(([v, n]) => `<button class="${S.pview === v ? 'on' : ''}" data-act="pview" data-v="${v}">${ico(v === 'ver' ? UI.guion : UI.escribir)}<span>${n}</span></button>`).join('')}</nav>`
      : `<main id="main">${pickHTML(true)}</main>`}</div></div>`;
  afterRender(); fitPreview();
}
function renderMainP(){
  const p = curP(); if (!p || !$('#main') || !$('#top')) return render();
  document.body.dataset.view = 'p-' + S.pview;
  $('#main').innerHTML = presMainHTML(p);
  $$('.tabbar button, .seg button').forEach(b => b.classList.toggle('on', b.dataset.v === S.pview));
  afterRender(); fitPreview();
}
function newPHTML(){
  if (S.modo === 'fac') return `${sheetHead('Nueva factura', '¿Qué <i>hiciste</i>?')}
    <p class="sh__sub">El número se pone solo. Arranca con el equipo y los datos de pago de tu última factura. Todo se puede cambiar después.</p>
    <div class="tpl-grid tpl-grid--4">${Object.entries(TIPOP).map(([k, t]) => `<button class="tpl" data-act="tpl-p" data-t="${k}"><span class="tpl__ico">${ico(PICO[k])}</span><b>${esc(t.n)}</b><span>${esc(TIPOF[k])}</span></button>`).join('')}</div>
    <p class="sh__sub sh__nota">Después podés sumar o sacar guion, grabación o edición.</p>`;
  return `${sheetHead('Nuevo presupuesto', '¿Qué vas a <i>cotizar</i>?')}
    <p class="sh__sub">Arranca con el equipo y las condiciones de tu último presupuesto de ese tipo. Todo se puede cambiar después.</p>
    <div class="tpl-grid tpl-grid--4">${Object.entries(TIPOP).map(([k, t]) => `<button class="tpl" data-act="tpl-p" data-t="${k}"><span class="tpl__ico">${ico(PICO[k])}</span><b>${esc(t.n)}</b><span>${esc(t.d)}</span></button>`).join('')}</div>
    <p class="sh__sub sh__nota">Después podés sumar o sacar guion, grabación o edición.</p>`;
}
function morePHTML(p){
  return `${sheetHead('Opciones', esc(p.proyecto || 'Sin nombre'))}
    <div class="menu">
      <button data-act="pdf-p">Descargar PDF<span>Para mandarle al cliente.</span></button>
      <button data-act="dup-p">${isF(p) ? 'Duplicar factura<span>Para cobrar otro trabajo parecido. Sale con el número siguiente.</span>' : 'Duplicar presupuesto<span>Para usarlo de base con otro cliente.</span>'}</button>
      <button data-act="theme">${S.theme === 'papel' ? 'Modo oscuro' : 'Modo claro'}<span>${S.theme === 'papel' ? 'Fondo negro, como tu página.' : 'Fondo color papel. El PDF sale igual.'}</span></button>
      <hr>
      <button data-act="backup">Copia de seguridad<span>Descarga un archivo con tus guiones, presupuestos y facturas.</span></button>
      ${S.user ? `<button data-act="logout">Cerrar sesión<span>${esc(S.user.email || 'Tu cuenta de Google')}</span></button>` : ''}
      <hr>
      <button class="danger" data-act="del-p">Borrar ${isF(p) ? 'factura' : 'presupuesto'}</button>
    </div>`;
}

/* ---- Cambios ---- */
function setPBind(path, val){
  const p = curP(); if (!p) return;
  const [k, a, b] = path.split(':');
  if (k === 'it') { const it = byId(p[a], b); if (it) it.t = val; }
  else if (k === 'ex') { const x = byId(p.extras, a); if (x) x[b] = val; }
  else if (k === 'cotv') { const v = num(val); p.cot = v ? {v, fecha: new Date().toISOString(), mano: true} : null; const m = $('#pcot-meta'); if (m) m.innerHTML = cotMetaHTML(p); }
  else if (k === 'hora') {
    const antes = conBase(p); p.hora = val;
    if (antes !== conBase(p)) {   // en "solo grabación", con la hora aparte no hay otro precio: se rearma el valor
      const box = $('#pval'); if (box) { box.outerHTML = valorHTML(p); const i = $('input[data-pb="hora"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
    }
  }
  else p[k] = val;
  if (k === 'cliente' || k === 'proyecto') {
    const c = $('.top__crumb'); if (c) { $('span', c).textContent = p.cliente || 'Sin cliente'; $('b', c).textContent = p.proyecto || 'Sin nombre'; }
  }
  if (['precio', 'pguion', 'ex', 'cotv', 'moneda', 'horas', 'hora'].includes(k)) updCalc(p);
  touch(p);
  if (['cliente', 'proyecto', 'precio', 'pguion', 'ex', 'cotv', 'moneda', 'horas', 'hora', 'numero'].includes(k)) renderSideList();
}
function updCalc(p){
  const c = calcP(p);
  const set = (sel, h) => { const el = $(sel); if (el) el.innerHTML = h; };
  set('#ars-base', calcCell(c.base, c));
  set('#ars-gui', calcCell(c.gui, c));
  set('#ars-grab', grabCell(p, c));
  set('#horas-cob', cobTxt(p) || COB_AYUDA);
  c.ex.forEach(e => set(`[data-ars-ex="${e.x.id}"]`, calcCell(e, c)));
  set('#ptotal', totalHTML(p, c));
}
// Al cambiar lo que incluye, lo que todavía no tocaste pasa a lo de siempre de ese tipo
function cambiarTipo(p, t){
  const old = p.tipo, sinTocar = (arr, def) => !arr.some(x => x.t.trim()) || arr.map(x => x.t.trim()).join('\n') === def.join('\n');
  if (sinTocar(p.ent, PDEF.ent[old])) p.ent = mkItems(PDEF.ent[t]);
  if (!p.entrega.trim() || p.entrega === PDEF.entrega[old]) p.entrega = PDEF.entrega[t];
  if (!p.concepto.trim() || p.concepto === TIPOP[old].base || p.concepto === baseDe(old, p.hora)) p.concepto = baseDe(t, p.hora) || TIPOP[t].base;
  if (TIPOP[t].grab && !p.grab.length) p.grab = mkItems(PDEF.grab);
  if (TIPOP[t].grab && !p.horas.trim() && !isF(p)) p.horas = '2';
  if (TIPOP[t].grab && !num(p.hora)) p.hora = String(TARIFA_HORA);
  if (TIPOP[t].edic && !p.edic.length) p.edic = mkItems(isF(p) ? sinCorr(PDEF.edic) : PDEF.edic);
  p.tipo = t;
}
function addPItem(k, text){
  const p = curP(); const t = String(text || '').trim(); if (!p || !t || !Array.isArray(p[k])) return;
  p[k].push({id: uid(), t: up1(t)}); touch(p);
  const box = $('#pl-' + k);
  if (box && isF(p) && k === 'grab') box.outerHTML = grabCardF(p);
  else if (box) { const add = $('[data-padd]', box); if (add) add.value = ''; box.outerHTML = plistHTML(p, k, $('h3', box).innerHTML, $('.pcard__sub', box).textContent, (add && add.placeholder.replace(/^\+ /, '')) || ''); }
  focusSoon(`[data-padd="${k}"]`, 'nearest');
}
function pdfPres(){
  const p = curP(); if (!p) return;
  closeSheet();
  pdfDescargar([isF(p) ? ('Factura ' + p.numero.trim()).trim() : 'Presupuesto', p.cliente.trim(), p.proyecto.trim()].filter(Boolean).join(' · '),
    [{html: docOf(p), bg: '#0b0a07', mt2: 40}]);
}

/* ================= Eventos ================= */
function onClick(ev){
  if (ev.target.id === 'modal') { closeSheet(); return; }
  const a = ev.target.closest('[data-act]');
  if (!a || a.disabled) return;
  const act = a.dataset.act, d = a.dataset, g = cur();
  const T = () => { const e = findEsc(g, SHEET.esc); return {e, t: e && byId(e.tomas, SHEET.toma)}; };

  switch (act) {
    case 'view':
      S.view = d.v; S.screen = 'doc'; document.body.classList.remove('show-list');
      if (S.visor) render(); else { renderMain(); renderTop(); }
      scrollTo({top: 0}); break;
    case 'lista': S.screen = 'lista'; document.body.classList.add('show-list'); scrollTo({top: 0}); break;
    case 'open':
      S.cur = d.id; S.screen = 'doc'; savePref(); render(); scrollTo({top: 0}); break;
    case 'goto': { const el = $('#esc-' + d.id); if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'}); break; }
    case 'new': openSheet(newHTML(), {type: 'new'}, 'sheet--wide'); break;
    case 'tpl': {
      const ng = fromTemplate(d.t); S.guiones.unshift(ng); S.cur = ng.id; S.view = 'escribir'; S.screen = 'doc';
      closeSheet(); save(ng.id); savePref(); render(); scrollTo({top: 0}); focusSoon('.cab__cli'); break; }
    case 'close': closeSheet(); break;
    case 'organizar': organizar(false); break;
    case 'organizar-todo': closeSheet(); organizar(true); break;
    case 'org-cancel': if (ORG) { ORG.ctrl.abort(); ORG = null; closeBusy(); H.pop(); toast('Cancelado'); } break;
    case 'add-escena': addEscena(); break;
    case 'esc-menu': { const e = findEsc(g, d.esc); if (e) openSheet(escMenuHTML(g, e), {type: 'menu'}); break; }
    case 'esc-add-after': closeSheet(); addEscena(d.esc); break;
    case 'esc-move': closeSheet(); snap(); if (moveIn(g.escenas, d.esc, +d.dir)) { touch(g); renderMain(); focusSoon(`#esc-${d.esc}`, 'start'); } else H.pop(); break;
    case 'esc-dup': {
      closeSheet(); const e = findEsc(g, d.esc); if (!e) break; snap();
      const c = clone(e); c.id = uid(); c.titulo = c.titulo ? c.titulo + ' (copia)' : ''; c.tomas.forEach(t => { t.id = uid(); });
      g.escenas.splice(g.escenas.indexOf(e) + 1, 0, c); touch(g); renderMain(); focusSoon(`#esc-${c.id}`, 'start'); break; }
    case 'esc-del': {
      const e = findEsc(g, d.esc); if (!e) break; snap();
      g.escenas = g.escenas.filter(x => x !== e); pruneUnused(g); touch(g); SHEET = null; closeSheet(); renderMain();
      toast('Escena borrada', 'Deshacer', undo); break; }
    case 'esc-edit': snap(); openSheet(escSheetHTML(g, d.esc), {type: 'esc', esc: d.esc}); break;
    case 'lug-edit': SHEET = {type: 'lug', lug: {orig: d.lug}}; openSheet(lugSheetHTML(g), {type: 'lug', lug: {orig: d.lug}}); break;
    case 'lug-set': { const L = SHEET.lug, inp = $('#lug-in'); if (inp) L.val = inp.value;
      const {escs} = lugarDe(g, L.orig), now = L[d.k] ?? (escs[0] || {})[d.k] ?? '';
      L[d.k] = now === d.v ? '' : d.v; const box = $('#modal .sheet'); if (box) { box.innerHTML = lugSheetHTML(g); afterRender(); } break; }
    case 'lug-ok': {
      const L = SHEET.lug, inp = $('#lug-in'), val = cap((inp ? inp.value : L.val ?? '').trim()).slice(0, 90);
      const {escs, planos} = lugarDe(g, L.orig);
      snap();
      escs.forEach(e => { e.lugar = val; if (L.ie != null) e.ie = L.ie; if (L.dn != null) e.dn = L.dn; });
      planos.forEach(p2 => { p2.lugar = val; });
      if (val) lugaresDe(g, escs);
      touch(g); closeSheet(); renderMain(); toast(val ? `Lugar: ${val}` : 'Lugar borrado'); break; }
    case 'esc-set': { const e = findEsc(g, SHEET.esc); if (!e) break; e[d.k] = e[d.k] === d.v ? '' : d.v; touch(g); refreshSheet(); break; }
    case 'nec-edit': snap(); openSheet(necSheetHTML(g), {type: 'nec'}); break;
    case 'del-item': { g.necesitamos[d.list] = g.necesitamos[d.list].filter(it => it.id !== d.item); touch(g); const li = a.closest('li'); if (li) li.parentNode.removeChild(li); else refreshSheet(); break; }
    case 'toma-edit': snap(); openSheet(tomaSheetHTML(g, d.esc, d.toma), {type: 'toma', esc: d.esc, toma: d.toma, sigs: sigs(g)}); break;
    case 'add-toma': {
      const e = findEsc(g, d.esc); if (!e) break; snap();
      const before = sigs(g);
      const t = mkToma(); const last = e.tomas[e.tomas.length - 1];
      if (last) { t.trans = last.trans; last.trans = 'corte'; }
      e.tomas.push(t); touch(g); renderMain();
      openSheet(tomaSheetHTML(g, e.id, t.id), {type: 'toma', esc: e.id, toma: t.id, sigs: before}); break; }
    case 'toma-add-after': {
      const {e, t} = T(); if (!t) break;
      const nt = mkToma(); const i = e.tomas.indexOf(t);
      if (i === e.tomas.length - 1) { nt.trans = t.trans; t.trans = 'corte'; }
      e.tomas.splice(i + 1, 0, nt); touch(g); SHEET.toma = nt.id; refreshSheet(); break; }
    case 'toma-move': { const {e, t} = T(); if (t && moveIn(e.tomas, t.id, +d.dir)) { touch(g); refreshSheet(); } break; }
    case 'toma-del': {
      const {e, t} = T(); if (!t) break;
      e.tomas = e.tomas.filter(x => x !== t); pruneUnused(g); touch(g); closeSheet();
      toast('Toma borrada', 'Deshacer', undo); break; }
    case 'pk-use': { const {t} = T(); if (!t) break; t.plano = d.plano; SHEET.pkOpen = false; touch(g); refreshSheet(); break; }
    case 'pk-ed': SHEET.pkOpen = !(SHEET.pkOpen || !(byId(g.planos, (T().t || {}).plano) || {}).enc); refreshSheet(); break;
    case 'pk-new': {
      const {t} = T(); if (!t) break;
      const used = new Set(g.planos.map(p => p.color));
      const p = mkPlano('', {sop: 'tripode', mov: 'fija', color: PCOL.find(c => !used.has(c)) || PCOL[g.planos.length % PCOL.length]});
      g.planos.push(p); t.plano = p.id; SHEET.pkOpen = true; touch(g); refreshSheet(); break; }
    case 'pk-set': {
      const {t} = T(); const p = t && byId(g.planos, t.plano); if (!p) break;
      p[d.k] = d.v;
      if (d.k === 'enc' && !NO_SE_GRABA.includes(d.v) && !p.sop) { p.sop = 'tripode'; p.mov = p.mov || 'fija'; }
      touch(g); refreshSheet(); break; }
    case 'pk-none': { const {t} = T(); if (!t) break; t.plano = null; touch(g); refreshSheet(); break; }
    case 'more': openSheet(moreMenuHTML(g), {type: 'menu'}); break;
    case 'bump': g.version = (parseInt(g.version, 10) || 1) + 1; touch(g); closeSheet(); renderMain(); toast(`Ahora es la versión ${g.version}`); break;
    case 'dup-guion': {
      const c = normalize(Object.assign(clone(g), {id: uid(), titulo: (g.titulo || 'Sin título') + ' (copia)', creado: Date.now(), editado: Date.now(), links: {}}));
      S.guiones.unshift(c); S.cur = c.id; closeSheet(); save(c.id); savePref(); render(); toast('Guion duplicado'); break; }
    case 'del-guion': {
      closeSheet();
      const copy = clone(g), idx = S.guiones.indexOf(g);
      Object.values(g.links).forEach(dropLink);
      S.guiones = S.guiones.filter(x => x !== g); save(g.id);
      S.cur = null; pickCur(); savePref(); render();
      toast('Guion borrado', 'Deshacer', () => { const r = normalize(copy); S.guiones.splice(idx, 0, r); S.cur = r.id; save(r.id); render(); });
      break; }
    case 'theme': S.theme = S.theme === 'papel' ? 'cine' : 'papel'; savePref(); closeSheet(); render(); break;
    case 'share': openShare(); break;
    case 'copy-pago': {
      ev.preventDefault();
      copyText(d.copy).then(ok => toast(ok ? `${d.n} copiado` : 'No se pudo copiar'));
      break; }
    case 'copy-link': {
      const url = ensureLink(g, d.aud); refreshShare();
      copyText(url).then(ok => {
        if (ok) { toast('Link copiado: pegalo en WhatsApp o en un mail'); return; }
        const raw = $('#share-raw'); if (raw) { raw.hidden = false; raw.value = url; raw.focus(); raw.select(); }
        toast('Copialo a mano: ya está seleccionado');
      });
      break; }
    case 'open-link': {
      const nuevo = !g.links[d.aud], url = ensureLink(g, d.aud); refreshShare();
      if (!nuevo || !DB.on) { window.open(url, '_blank', 'noopener'); break; }
      // Link recién creado: primero lo guardamos, después lo abrimos
      clearTimeout(saveT);
      Promise.race([flush(), wait(3000)]).then(() => window.open(url, '_blank', 'noopener'));
      break; }
    case 'unlink': {
      const id = g.links[d.aud]; if (!id) break;
      delete g.links[d.aud]; touch(g); dropLink(id); refreshShare();
      toast('Listo: ese link ya no abre el guion. Si lo volvés a compartir, sale uno nuevo.'); break; }
    case 'login': login(); break;
    case 'logout': closeSheet(); logout(); break;
    case 'pdf': pdf(d.aud || 'c'); break;
    case 'lib': S.lib = d.who; renderMain(); break;
    case 'backup': closeSheet(); backup(); break;
    case 'import': importar(); break;
    case 'toast-act': { $('#toast').hidden = true; const f = TOASTFN; TOASTFN = null; if (f) f(); break; }

    case 'inicio':
      S.modo = 'inicio'; S.cur = null; S.curP = null; S.q = ''; S.screen = 'doc'; closeSheet(); render(); scrollTo({top: 0}); break;

    /* Presupuestos */
    case 'modo':
      S.modo = d.m === 'pres' || d.m === 'fac' ? d.m : 'guiones'; S.q = ''; pickCurP(); savePref(); closeSheet(); render(); scrollTo({top: 0});
      if (PM() && !DOLAR.v) traerDolar().then(onDolar);
      break;
    case 'open-p': S.curP = d.id; S.screen = 'doc'; savePref(); render(); scrollTo({top: 0}); break;
    case 'new-p': openSheet(newPHTML(), {type: 'new'}, 'sheet--wide'); break;
    case 'tpl-p': {
      const p = S.modo === 'fac' ? mkFac(d.t) : mkPres(d.t); S.pres.unshift(p); S.curP = p.id; S.pview = 'armar'; S.screen = 'doc';
      closeSheet(); save(p.id); savePref(); render(); scrollTo({top: 0}); focusSoon('.cab__cli');
      if (!p.cot) traerDolar().then(onDolar);
      break; }
    case 'pview':
      S.pview = d.v === 'ver' ? 'ver' : 'armar'; S.screen = 'doc'; document.body.classList.remove('show-list');
      renderMainP(); scrollTo({top: 0}); break;
    case 'p-serv': {   // sumar o sacar guion, grabación o edición
      const p = curP(); if (!p || !SERV.some(([k]) => k === d.s)) break;
      const sv = servDe(p); sv[d.s] = !sv[d.s];
      if (!sv.guion && !sv.grab && !sv.edic) { toast('Tiene que quedar al menos una.'); break; }
      p.guion = sv.guion;
      if (sv.guion && !p.gui.some(x => x.t.trim())) p.gui = mkItems(isF(p) ? sinCorr(PDEF.gui) : PDEF.gui);
      const nt = tipoDe(sv.grab, sv.edic);
      if (nt !== p.tipo) cambiarTipo(p, nt);
      touch(p); renderMainP(); renderSideList(); break; }
    case 'p-del-item': {
      const p = curP(); if (!p || !Array.isArray(p[d.l])) break;
      p[d.l] = p[d.l].filter(x => x.id !== d.i); touch(p);
      const li = a.closest('li'); if (li) li.remove();
      break; }
    case 'p-ex-add': {
      const p = curP(); if (!p) break;
      const x = {id: uid(), t: '', usd: '', opc: false}; p.extras.push(x); touch(p);
      const box = $('#pval'); if (box) box.outerHTML = valorHTML(p);
      focusSoon(`[data-pb="ex:${x.id}:t"]`); break; }
    case 'p-ex-del': {
      const p = curP(); if (!p) break;
      p.extras = p.extras.filter(x => x.id !== d.ex); touch(p);
      const box = $('#pval'); if (box) box.outerHTML = valorHTML(p);
      renderSideList(); break; }
    case 'p-dolar': case 'p-dolar-hoy': {
      const p = curP(); if (!p) break;
      const usar = D => {
        if (!D.v) { toast('No pude traer el dólar. Escribilo a mano.'); return; }
        p.cot = {v: D.v, fecha: D.fecha}; touch(p);
        const box = $('#pval'); if (box) box.outerHTML = valorHTML(p);
        renderSideList(); toast(`Dólar blue: ${fmtARS(D.v)}`);
      };
      if (act === 'p-dolar-hoy' && DOLAR.v) usar(DOLAR); else traerDolar(true).then(usar);
      break; }
    case 'more-p': { const p = curP(); if (p) openSheet(morePHTML(p), {type: 'menu'}); break; }
    case 'pdf-p': pdfPres(); break;
    case 'pdf-bajar': pdfBajar(); closeBusy(); toast('PDF descargado'); break;
    case 'pdf-share': if (PDF_OUT) navigator.share({files: [PDF_OUT.file], title: PDF_OUT.file.name.replace(/\.pdf$/, '')}).catch(() => {}); break;
    case 'pdf-cerrar': closeBusy(); break;
    case 'dup-p': {
      const p = curP(); if (!p) break;
      const c = normalizeP(Object.assign(clone(p), {id: 'p-' + uid(), proyecto: (p.proyecto || 'Sin nombre') + ' (copia)', creado: Date.now(), editado: Date.now(),
        fecha: hoyISO(), cot: DOLAR.v ? {v: DOLAR.v, fecha: DOLAR.fecha} : p.cot}));
      if (isF(c)) { c.numero = mkFac(c.tipo).numero; c.pagada = false; c.grabado = ''; }
      S.pres.unshift(c); S.curP = c.id; S.pview = 'armar'; closeSheet(); save(c.id); savePref(); render(); scrollTo({top: 0}); toast(isF(c) ? 'Factura duplicada' : 'Presupuesto duplicado'); break; }
    case 'del-p': {
      const p = curP(); if (!p) break;
      closeSheet();
      const copy = clone(p), idx = S.pres.indexOf(p);
      S.pres = S.pres.filter(x => x !== p); save(p.id);
      S.curP = null; pickCurP(); savePref(); render();
      toast(isF(p) ? 'Factura borrada' : 'Presupuesto borrado', 'Deshacer', () => { const r = normalizeP(copy); S.pres.splice(idx, 0, r); S.curP = r.id; save(r.id); render(); });
      break; }
  }
}
function onInput(ev){
  const t = ev.target;
  if (t.matches('[data-search]')) { S.q = t.value; renderSideList(); return; }
  if (t.dataset.pb && t.type !== 'checkbox' && t.tagName !== 'SELECT') { setPBind(t.dataset.pb, t.value); if (t.tagName === 'TEXTAREA') autosize(t); return; }
  if (t.dataset.bind && !S.visor && t.type !== 'checkbox' && t.tagName !== 'SELECT') {
    setBind(t.dataset.bind, t.value);
    if (t.tagName === 'TEXTAREA') autosize(t);
  }
}
function onChange(ev){
  const t = ev.target;
  if (t.tagName === 'SELECT' && t.dataset.bind && !S.visor) { setBind(t.dataset.bind, t.value); return; }
  if (t.tagName === 'SELECT' && t.dataset.pb) { setPBind(t.dataset.pb, t.value); return; }
  if (t.dataset.padd) { if (t.value.trim()) addPItem(t.dataset.padd, t.value); return; }
  if (t.dataset.add && !S.visor) { if (t.value.trim()) addItem(t.dataset.add, t.value, false); return; }
  if (t.dataset.actChange === 'f-eq') {
    const p = curP(), x = p && byId(p.grab, t.dataset.i); if (!x) return;
    x.on = t.checked; touch(p); const li = t.closest('li'); if (li) li.classList.toggle('off', !t.checked); return;
  }
  if (t.dataset.actChange === 'f-pagada') {
    const p = curP(); if (!p) return; p.pagada = t.checked; touch(p); renderSideList();
    const box = $('#fpago'); if (box) { box.classList.toggle('off', p.pagada); const s2 = box.previousElementSibling.querySelector('span'); if (s2) s2.textContent = p.pagada ? 'Como ya está pagada, no salen en la factura.' : 'Salen solos en la factura, cada uno con un botón para copiarlo.'; }
    return;
  }
  if (t.dataset.actChange === 'p-ex-opc') {
    const p = curP(), x = p && byId(p.extras, t.dataset.ex); if (!x) return;
    x.opc = t.checked; touch(p); updCalc(p); renderSideList(); return;
  }
  if (t.dataset.actChange === 'ver-cliente') { S.verCliente = t.checked; renderMain(); return; }
  if (t.dataset.rod) {
    const g = cur(), ck = Object.assign({}, checks(g.id));
    if (t.checked) ck[t.dataset.rod] = 1; else delete ck[t.dataset.rod];
    setChecks(g.id, ck);
    const y = scrollY; renderMain(); scrollTo({top: y});
  }
  if (t.matches('input[data-bind="g.duracion"], input[data-bind="g.fecha"]')) touch(cur());
}
function onKey(ev){
  const t = ev.target;
  const mod = ev.ctrlKey || ev.metaKey;
  if (ev.key === 'Escape') {
    if (ORG) return;
    if (!$('#modal').hidden) { closeSheet(); return; }
    if (S.screen === 'lista' && (PM() ? curP() : cur())) { S.screen = 'doc'; document.body.classList.remove('show-list'); }
    return;
  }
  if (S.visor) { if (mod && ev.key.toLowerCase() === 'p') { ev.preventDefault(); pdf(S.visor.aud); } return; }
  if (PM()) {
    if (t.dataset.padd && ev.key === 'Enter') { ev.preventDefault(); addPItem(t.dataset.padd, t.value); return; }
    if (mod && ev.key.toLowerCase() === 'p' && curP()) { ev.preventDefault(); pdfPres(); return; }
    if (t.matches('.cab__cli') && ev.key === 'Enter') { ev.preventDefault(); $('.cab__tit')?.focus(); return; }
    if (t.matches('.cab__tit') && ev.key === 'Enter') { ev.preventDefault(); t.blur(); }
    if (t.matches('.plist textarea') && ev.key === 'Enter') { ev.preventDefault(); t.closest('.pcard')?.querySelector('[data-padd]')?.focus(); }
    return;
  }
  if (!cur()) return;
  const inField = t.matches('input, textarea, select');
  if (mod && ev.key === 'Enter' && S.view === 'escribir') { ev.preventDefault(); organizar(false); return; }
  if (mod && ev.key.toLowerCase() === 'z' && !inField) { ev.preventDefault(); undo(); return; }
  if (mod && ev.key.toLowerCase() === 'p') { ev.preventDefault(); pdf('c'); return; }
  if (t.dataset.add && ev.key === 'Enter') { ev.preventDefault(); addItem(t.dataset.add, t.value); return; }
  if (t.matches('.cab__cli') && ev.key === 'Enter') { ev.preventDefault(); $('.cab__tit')?.focus(); return; }
  if (t.matches('.cab__tit') && ev.key === 'Enter') { ev.preventDefault(); $('.idea textarea')?.focus(); return; }
  if (t.matches('.hoja__t') && ev.key === 'Enter') { ev.preventDefault(); t.closest('.hoja')?.querySelector('.borrador')?.focus(); }
}

document.addEventListener('click', onClick);
document.addEventListener('input', onInput);
document.addEventListener('change', onChange);
document.addEventListener('keydown', onKey);

/* ================= Firebase: cuenta y base ================= */
const FB = { app: null, auth: null, au: null, db: null, fs: null, appCheck: null };
const wait = ms => new Promise(r => setTimeout(r, ms));

async function startFirebase(){
  const [A, AU, FS] = await Promise.all([fbMod('app'), fbMod('auth'), fbMod('firestore')]);
  FB.app = A.initializeApp(FB_CFG);
  FB.au = AU; FB.auth = AU.getAuth(FB.app); FB.auth.languageCode = 'es';
  FB.fs = FS;
  // Copia en el dispositivo: abre al toque y deja escribir sin señal (se sube al volver)
  try { FB.db = FS.initializeFirestore(FB.app, {localCache: FS.persistentLocalCache({tabManager: FS.persistentMultipleTabManager()})}); }
  catch (e) { FB.db = FS.getFirestore(FB.app); }
  AU.onAuthStateChanged(FB.auth, user => {
    if (!user) {
      stopDB(); S.user = null; S.auth = 'fuera'; S.ready = false; S.guiones = []; S.pres = []; S.loadNote = '';
      S.modo = 'inicio'; S.cur = null; S.curP = null;
      closeSheet(); render(); return;
    }
    S.user = user; S.auth = 'dentro'; S.ready = false; S.loadNote = ''; render();
    startDB(); startAppCheck(); traerDolar().then(onDolar);
    // La sesión queda guardada en este navegador hasta tocar "Cerrar sesión". Esto le pide al navegador
    // que no borre esos datos por su cuenta cuando necesita lugar.
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch (e) {}
  });
}
/* App Check: le prueba a Google que el pedido sale de chrismihura.com (lo exige Organizar) */
function startAppCheck(){
  if (!FB.appCheck) FB.appCheck = (async () => {
    try {
      if (LOCAL) self.FIREBASE_APPCHECK_DEBUG_TOKEN = lsGet('cm-appcheck-debug') || true;
      const m = await fbMod('app-check');
      m.initializeAppCheck(FB.app, {provider: new m.ReCaptchaEnterpriseProvider(RECAPTCHA), isTokenAutoRefreshEnabled: true});
    } catch (e) { /* sin App Check, Organizar usa el modo simple */ }
  })();
  return FB.appCheck;
}
async function login(){
  if (!FB.auth) { toast('Un segundo, todavía estoy cargando.'); return; }
  const prov = new FB.au.GoogleAuthProvider();
  prov.setCustomParameters({prompt: 'select_account'});
  try { await FB.au.signInWithPopup(FB.auth, prov); }
  catch (e) {
    const c = String(e && e.code || '');
    if (/popup-closed|cancelled-popup/.test(c)) return;
    toast(/popup-blocked/.test(c) ? 'El navegador bloqueó la ventanita para entrar. Permitila y tocá Entrar de nuevo.' : 'No se pudo entrar. Probá de nuevo.');
  }
}
async function logout(){
  clearTimeout(saveT);
  if (DB.dirty.size) await Promise.race([flush(), wait(4000)]);
  try { await FB.au.signOut(FB.auth); } catch (e) { toast('No se pudo cerrar la sesión.'); }
}
function noAccess(){
  stopDB();
  toast('Esa cuenta no tiene acceso: esta parte es solo para Christophe.', 'Entendido', () => {});
  FB.au.signOut(FB.auth).catch(() => {});
}

/* La base, con la misma forma que usa el resto de la app */
function fsAdapter(){
  const {doc, setDoc, deleteDoc, collection, onSnapshot} = FB.fs, db = FB.db;
  return {
    doc: p => ({ set: o => setDoc(doc(db, p), o), delete: () => deleteDoc(doc(db, p)) }),
    collection: n => ({ onSnapshot: (ok, bad) => onSnapshot(collection(db, n), ok, bad) })
  };
}
function stopDB(){
  DB.unsub.forEach(u => { try { u(); } catch (e) {} });
  DB.unsub = []; DB.on = false; DB.ck = {};
}
function startDB(){
  stopDB();
  DB.db = fsAdapter(); DB.on = true;
  const slow = setTimeout(() => { if (!S.ready) { S.loadNote = 'Está tardando más de lo normal… Revisá tu conexión.'; render(); } }, 10000);
  DB.unsub.push(DB.db.collection('guiones').onSnapshot(snap => {
    let curChanged = false;
    const seen = new Set();
    for (const d of snap.docs) {
      const x = d.data(); if (!x || typeof x.json !== 'string') continue;
      let g; try { g = normalize(Object.assign(JSON.parse(x.json), {id: d.id})); } catch (e) { continue; }
      seen.add(g.id);
      if (DB.dirty.has(g.id) || DB.busy.has(g.id)) continue;
      const i = S.guiones.findIndex(y => y.id === g.id);
      if (i < 0) S.guiones.push(g);
      else if ((S.guiones[i].editado || 0) < (g.editado || 0)) { S.guiones[i] = g; if (g.id === S.cur) curChanged = true; }
    }
    if (!snap.metadata.fromCache) S.guiones = S.guiones.filter(g => seen.has(g.id) || DB.dirty.has(g.id) || DB.busy.has(g.id));
    if (!S.ready) {
      if (snap.metadata.fromCache && !snap.docs.length) return;
      clearTimeout(slow); S.ready = true; S.loadNote = ''; pickCur(); render(); syncLinks(); return;
    }
    const typing = document.activeElement && document.activeElement.matches && document.activeElement.matches('input, textarea, select');
    if (S.modo === 'inicio') { render(); return; }
    if (S.cur && !byId(S.guiones, S.cur)) { S.cur = null; if (S.modo === 'guiones') render(); return; }
    if (S.modo === 'guiones' && !cur()) { if (typing || SHEET) renderSideList(); else render(); return; }
    renderSideList();
    if (curChanged && !typing && !SHEET) renderMain();
  }, err => {
    clearTimeout(slow);
    if (err && err.code === 'permission-denied') { noAccess(); return; }
    if (!S.ready) { S.loadNote = 'No pude abrir tus guiones. Revisá tu conexión y recargá la página.'; render(); return; }
    toast('Se cortó la conexión con tus guiones. Reconectando…');
    setTimeout(() => { if (S.auth === 'dentro') startDB(); }, 5000);
  }));
  DB.unsub.push(DB.db.collection('presupuestos').onSnapshot(snap => {
    let curChanged = false;
    const seen = new Set();
    for (const d of snap.docs) {
      const x = d.data(); if (!x || typeof x.json !== 'string') continue;
      let p; try { p = normalizeP(Object.assign(JSON.parse(x.json), {id: d.id})); } catch (e) { continue; }
      seen.add(p.id);
      if (DB.dirty.has(p.id) || DB.busy.has(p.id)) continue;
      const i = S.pres.findIndex(y => y.id === p.id);
      if (i < 0) S.pres.push(p);
      else if ((S.pres[i].editado || 0) < (p.editado || 0)) { S.pres[i] = p; if (p.id === S.curP) curChanged = true; }
    }
    if (!snap.metadata.fromCache) S.pres = S.pres.filter(p => seen.has(p.id) || DB.dirty.has(p.id) || DB.busy.has(p.id));
    fillCot();
    if (!S.ready || S.visor) return;
    if (S.modo === 'inicio') { render(); return; }
    if (!PM()) return;
    const typing = document.activeElement && document.activeElement.matches && document.activeElement.matches('input, textarea, select');
    if (S.curP && (!curP() || !enModo(curP()))) { S.curP = null; render(); return; }
    if (!curP()) { if (typing || SHEET) renderSideList(); else render(); return; }
    if (!$('#top')) { render(); return; }
    renderSideList();
    if (curChanged && !typing && !SHEET) { const y = scrollY; renderMainP(); renderTop(); scrollTo({top: y}); }
  }, err => { if (err && err.code === 'permission-denied') toast('Todavía no puedo abrir tus presupuestos.'); }));
  DB.unsub.push(DB.db.collection('rodaje').onSnapshot(snap => {
    for (const d of snap.docs) { const x = d.data(); if (x && x.ck && typeof x.ck === 'object' && !DB.ckBusy.has(d.id)) DB.ck[d.id] = Object.assign({}, x.ck); }
    if (S.ready && S.view === 'rodaje' && !SHEET) { const y = scrollY; renderMain(); scrollTo({top: y}); }
  }, () => {}));
  if (DB.dirty.size) save();
}

/* Al abrir: revisa que cada link compartido tenga la última versión (por si un guardado se
   cortó, por ejemplo sin señal) y la corrige si hace falta. */
async function syncLinks(){
  const {getDoc, doc} = FB.fs;
  for (const g of S.guiones) for (const aud of ['c', 'e']) {
    const id = g.links[aud]; if (!id || !DB.on) continue;
    try {
      const json = JSON.stringify(slim(aud === 'c' ? forClient(g) : g));
      const sn = await getDoc(doc(FB.db, 'links', id));
      if (sn.exists() && sn.data().json === json) { LJ[id] = json; continue; }
      await DB.db.doc('links/' + id).set({aud, editado: g.editado, json}); LJ[id] = json;
    } catch (e) { /* se reintenta en el próximo guardado */ }
  }
}

/* ================= Link de cliente o de equipo ================= */
function showVisor(g, aud){
  S.visor = {g, aud}; S.view = 'guion';
  document.title = ['Guion', g.cliente, g.titulo].filter(Boolean).join(' · ');
  render();
}
async function openShared(id){
  const msg = t => { $('#app').innerHTML = messageHTML(t); };
  msg('Abriendo el guion…');
  if (!okId(id)) { msg(`Este link está incompleto. Pedile a ${NOMBRE} que te lo reenvíe.`); return; }
  try {
    const [A, L] = await Promise.all([fbMod('app'), fbMod('firestore-lite')]);
    const db = L.getFirestore(A.initializeApp(FB_CFG));
    let snap = null;
    for (let i = 0; i < 4; i++) {   // recién creado, puede tardar unos segundos en llegar
      snap = await L.getDoc(L.doc(db, 'links', id));
      if (snap.exists()) break;
      if (i < 3) await wait(1500);
    }
    if (!snap.exists()) { msg(`Este link ya no está activo. Pedile a ${NOMBRE} uno nuevo.`); return; }
    const x = snap.data();
    showVisor(normalize(JSON.parse(x.json), {visor: true}), x.aud === 'e' ? 'e' : 'c');
  } catch (e) {
    msg('No pude abrir el guion. Revisá tu conexión y recargá la página.');
  }
}

/* ================= Arranque ================= */
function loadScript(src){ return new Promise(r => { const s = document.createElement('script'); s.src = src; s.onload = r; s.onerror = r; document.head.appendChild(s); }); }
async function boot(){
  loadPref();
  const qs = new URLSearchParams(location.search);
  if (qs.has('g')) { openShared(qs.get('g')); return; }
  // Links viejos, con el guion adentro (#c. cliente, #e. equipo)
  const h = decodeURIComponent(location.hash.slice(1));
  if (/^[ce]\./.test(h)) {
    try { showVisor(normalize(await unpack(h.slice(2)), {visor: true}), h[0]); }
    catch (e) { $('#app').innerHTML = messageHTML(`No pude abrir este guion. Pedile a ${NOMBRE} que te reenvíe el link.`); }
    return;
  }
  if (DEMO) {
    if (!window.GUIONES_DEMO) await loadScript('/guiones-app/demo.js');
    if (!window.PRES_DEMO) await loadScript('/guiones-app/presupuestos-demo.js');
    loadLocal(); pickCur(); pickCurP(); S.auth = 'dentro'; S.ready = true; render();
    traerDolar().then(onDolar);
    if (qs.get('prueba-pdf') === 'p') {
      S.modo = 'pres'; if (qs.get('pid')) S.curP = qs.get('pid'); render();
      const pint = () => { $('#print').innerHTML = presDocHTML(curP()); document.body.classList.add('print-pres'); };
      pint(); traerDolar().then(() => { fillCot(); pint(); });
    }
    const prueba = qs.get('prueba-pdf');
    if (prueba === 'c' || prueba === 'e') { S.modo = 'guiones'; S.cur = qs.get('id') || (newest(S.guiones) || {}).id; render(); buildPrint(prueba); }
    return;
  }
  render();
  try { await startFirebase(); }
  catch (e) { S.auth = 'cargando'; S.loadNote = 'No pude conectar. Revisá tu conexión y recargá la página.'; render(); }
}
addEventListener('hashchange', () => { if (/^#[ce]\./.test(location.hash) || S.visor) location.reload(); });
boot();
})();
