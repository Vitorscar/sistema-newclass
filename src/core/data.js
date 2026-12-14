/* =========================================================
   core/data.js — Estado + defaults defensivos. Sem seed.
   Dados reais chegam via hydrate() / loadRoleData().
   ========================================================= */

const D = window.D = window.D || {};
const C = window.C = window.C || [];   // preenchido por hydrate() a partir de D.classes

/* Defaults defensivos: nada quebra se o banco ainda não respondeu */
Object.assign(D, {
  me:          D.me          || {},
  institution: D.institution || {},
  posts:       D.posts       || [],
  groups:      D.groups      || [],
  dm:          D.dm          || {},
  entries:     D.entries     || [],
  audit:       D.audit       || [],
  gd:          D.gd          || [],
  com:         D.com         || [],
  mtg:         D.mtg         || [],
  acts:        D.acts        || [],
  subs:        D.subs        || [],
  stu:         D.stu         || [],
  tea:         D.tea         || [],
  ins:         D.ins         || [],
  turmas:      D.turmas      || [],
  notif:       D.notif       || [],
  pf:          D.pf          || {},
});

/* Estado de UI (não é dado — fica local mesmo) */
const S = window.S = Object.assign({
  login: 1, role: 'student', v: 'home', p: null, tab: 'Mural',
  cal: 'Semana', room: '', open: false, f1: 'Todas', f2: 'Todas',
  lib: '', cat: 'Todas', fav: {}, sel: null, att: 0, drafts: {},
  ctab: 'Feed', ff: 'Para você', dmu: '', et: 'Leitura', fa: null, fd: null,
}, window.S || {});

/* Menus por papel (estrutura, sem nomes) */
const R = window.R = window.R || {
  student: { n:'Estudante',     m:[ /* ... mesma lista original ... */ ] },
  teacher: { n:'Professor',     m:[ /* ... */ ] },
  inst:    { n:'Instituição',   m:[ /* ... */ ] },
  family:  { n:'Responsável',   m:[ /* ... */ ] },
  admin:   { n:'Administração', m:[ /* ... */ ] },
};

/* ---------- Helpers (não contêm dados) ---------- */
const lg = a => {
  D.audit = D.audit || [];
  const now = new Date();
  const who = (D.me && (D.me.name || D.me.nick)) || '—';
  const ts  = now.toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' });
  D.audit.unshift([ts, who, a]);
};

const ini = n => ((n || '?')[0] || '?').toUpperCase();

const vOk = e => e && (e[4] === 'Válido' || e[4] === 'Manual');

const hm = () => {
  const d = new Date();
  return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
};

const tbl = (h, r) =>
  `<div class="scroll"><table>
    <tr>${h.map(x => `<th>${x}</th>`).join('')}</tr>
    ${(r || []).map(c => `<tr>${c.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')
      || `<tr><td colspan=${h.length}>${empty('Nenhum registro.')}</td></tr>`}
  </table></div>`;