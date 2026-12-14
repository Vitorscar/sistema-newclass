const $ = s => document.querySelector(s);
const toast = m => {
  const t = $('#toast');
  if (!t) return;
  t.textContent = m;
  t.classList.add('on');
  setTimeout(() => t.classList.remove('on'), 2400);
};

/* =========================================================
   ESTADO GLOBAL / DADOS DO BANCO
   ---------------------------------------------------------
   D é preenchido por loadRoleData(role) / hydrate(data)
   (auth.js / supabase.js) com os dados reais da escola.
   Nada aqui contém mock: se o banco não trouxer, cai em
   [] / '' / 0 — todas as telas usam fallback defensivo.

   CONTRATO ESPERADO (mínimo):
   D.me            { nick, name, role, turma, bio, avatarUrl,
                     bannerUrl, verified, connections, achievements[] }
   D.institution   { name, short }
   D.classes       [ { name, code, color, teacher }, ... ]  → também exposto em C
   D.acts          [ { id, t, s, ty, d, due, pts, cl[], sch? } ]
   D.subs          [ { id, a, n, tx, st, g, fb, c, h[] } ]
                     st ∈ 'entregue'|'corrigida'
   D.msgs          [ [name, text, isMine], ... ]
   D.q             [ { id, n, tx, r } ]           r falsy ⇒ pendente
   D.ins           [ [nome, plano, status, alunos, ...] ]
   D.stu           [ [nome, turma, matricula] ]
   D.tea           [ [nome, disciplina, turmas] ]
   D.hist          [ [aluno, nota, data] ]
   D.materials     [ { title, subject, kind, url } ]
   D.subjects      [ 'Matemática', ... ]
   D.turmas        [ { name, period, coordinator, students, participation } ]
   D.rooms         [ { id, name } ]
   D.plantao       { teacher, open, nextAt, slots[] }
   D.events        [ { date, title, color, type, slot? } ]
   D.calendar      { days[], hours[] }
   D.schedule      [ { time, title } ]
   D.chart         { labels[], values[] }
   D.goals         [ { label, pct } ]
   D.bySubject     [ { subject, pct, grade } ]
   D.stats         { students, teachers, classes, activities,
                     examsWeek, onTimePct, weeklyUsage, messages }
   D.usage         [ { day, pct } ]
   D.difficulties  [ { topic, detail, pct } ]
   D.participation [ { turma, pct } ]
   D.tickets       [ { title, origin, status, tone } ]
   D.settings      [ { label, value, active } ]
   D.studyRooms    [ { name, info, status } ]
   ========================================================= */
const D = window.D = window.D || {};

/* C é um array vivo, preenchido por hydrate() a partir de D.classes */
const C = window.C = window.C || [];

/* Estado de UI (não é dado de domínio — fica local mesmo) */
const S = window.S = window.S || {
  login: 1,
  role: 'student',
  v: 'home',
  p: null,
  tab: 'Mural',
  cal: 'Semana',
  room: '',
  open: false,
  f1: 'Todas',
  f2: 'Todas',
  lib: '',
  cat: 'Todas',
  fav: {},
  sel: null,
  att: 0,
  drafts: {},
};

/* ---------- Menus por papel (estrutura, não dados) ----------
   Os nomes/avatares exibidos vêm de D.me em runtime. */
const R = {
  student: { n: 'Estudante', m: [
    ['home','🏠','Início'],
    ['salas','📚','Salas'],
    ['atv','📝','Atividades'],
    ['connect','💬','Connect'],
    ['agenda','📅','Agenda'],
    ['lib','🗂️','Biblioteca'],
    ['com','👥','Community'],
    ['prog','📈','Progresso'],
    ['id','🪪','Minha ID'],
    ['perfil','👤','Perfil'],
  ]},
  teacher: { n: 'Professor', m: [
    ['home','🏠','Painel'],
    ['salas','📚','Turmas'],
    ['criar','➕','Criar atividade'],
    ['corr','✅','Correções'],
    ['connect','💬','Connect'],
    ['agenda','📅','Agenda'],
    ['acomp','📈','Acompanhamento'],
  ]},
  inst: { n: 'Instituição', m: [
    ['home','🏠','Painel'],
    ['pessoas','🎓','Pessoas'],
    ['turmas','🏫','Turmas'],
    ['entrada','🚪','Controle de entrada'],
    ['resp','👪','Responsáveis'],
    ['rel','📊','Relatórios'],
    ['audit','🧾','Auditoria'],
  ]},
  family: { n: 'Responsável', m: [
    ['home','🏠','Visão geral'],
    ['atv','📝','Atividades'],
    ['prog','📈','Progresso'],
    ['agenda','📅','Agenda'],
    ['entrada','🚪','Entrada'],
    ['com','📢','Comunicados'],
  ]},
  admin: { n: 'Administração', m: [
    ['home','🌐','Visão global'],
    ['insts','🏢','Instituições'],
    ['novo','➕','Nova instituição'],
    ['sup','🛟','Suporte'],
    ['cfg','⚙️','Configurações'],
  ]},
};

/* ---------- Helpers de apresentação ---------- */
const chip = (c, t) => `<span class="chip c-${c}">${t}</span>`;
const stat = (i, b, n, l) =>
  `<div class="card stat"><div class="ic" style="background:${b}">${i}</div><div><b>${n}</b><span>${l}</span></div></div>`;

const CC = { Pendente:'wn', Entregue:'pr', Corrigida:'ok', Atrasada:'er' };

/* ---------- Identidade corrente ---------- */
const me      = () => (D.me || {});
const meName  = () => me().name || me().nick || '';
const meTurma = () => me().turma || '';
const meRole  = () => S.role || me().role || 'student';

/* ---------- Submissão e status ---------- */
const sub = (a, n = meName()) =>
  (D.subs || []).find(s => s.a == a.id && s.n == n);

const parseDate = str => {
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return new Date(str);
  const m = String(str).match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (!m) return null;
  const y = m[3]
    ? (m[3].length === 2 ? 2000 + +m[3] : +m[3])
    : new Date().getFullYear();
  return new Date(y, +m[2] - 1, +m[1]);
};

const stt = a => {
  const s = sub(a);
  if (s) return s.st === 'corrigida' ? 'Corrigida' : 'Entregue';
  if (!a.due) return 'Pendente';
  const d = parseDate(a.due);
  if (!d) return 'Pendente';
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due   = new Date(d); due.setHours(23, 59, 59, 999);
  return due < today ? 'Atrasada' : 'Pendente';
};

/* Atividades do usuário (filtra pela turma real, não por string fixa) */
const mine = () => {
  const turma = meTurma();
  return (D.acts || []).filter(a =>
    !a.sch && (!turma || (a.cl || []).includes(turma))
  );
};

/* ---------- Navegação / UI helpers ---------- */
const go = (v, p = null) => {
  const a = (typeof AL !== 'undefined' && AL[S.role] || {})[v];
  if (a) { v = a[0]; S.tab = a[1] || ''; } else S.tab = 'Mural';
  S.v = v; S.p = p; draw();
};
const tab = t => { S.tab = t; draw(); };

function modal(h){
  $('#root').insertAdjacentHTML('beforeend',
    `<div class="modalbg" id="mb" onclick="if(event.target.id=='mb')cm()"><div class="modal">${h}</div></div>`);
}
const cm = () => { const m = $('#mb'); m && m.remove(); };

const tabs = (a, k = 'tab') =>
  `<div class="tabs">${a.map(t =>
    `<span class="${S[k]===t?'on':''}" onclick="S.${k}='${t}';draw()">${t}</span>`).join('')}</div>`;

const empty = t => `<div class="empty">📭<br>${t}</div>`;

/* ---------- Entrada / troca de papel ---------- */
function enter(r){
  S.login = 0; S.role = r; S.v = 'home'; S.p = null;
  if (typeof loadRoleData === 'function') loadRoleData(r);
  draw();
}

/* ---------- Hidratação a partir do Supabase ----------
   Chamar depois de fetchProfile/fetchSchool/etc. */
function hydrate(data){
  if (!data) return;
  Object.assign(D, data);
  if (Array.isArray(data.classes)){
    C.length = 0;
    C.push(...data.classes);
  }
}
window.hydrate = hydrate;

/* ---------- Render principal ---------- */
function draw(){
  if (S.login) return login();

  const r       = R[S.role];
  const u       = me();
  const display = u.name || u.nick || r.n;
  const inst    = D.institution || {};
  const instLbl = S.role === 'admin'
    ? 'Administração central'
    : (inst.short || inst.name || 'NEWCLASS');

  $('#root').innerHTML = `<div class="app">
    <aside>
      <div class="logo">
        <div class="lg">N</div>
        <div><b>NEWCLASS</b><small>${instLbl}</small></div>
      </div>
      <nav class="nav">
        ${r.m.map(m => `<button class="${
          S.v == m[0]
          || (m[0] == 'learn' && ['sala','atvd'].includes(S.v))
          || (m[0] == 'turmas' && S.v == 'turma')
            ? 'on' : ''
        }" onclick="go('${m[0]}')"><span>${m[1]}</span>${m[2]}</button>`).join('')}
      </nav>
      <div class="foot"><a href="#" onclick="doSignOut();return false">Sair</a></div>
    </aside>

    <main>
      <div class="top">
        <div>
          <h1 id="h"></h1>
          <p class="sub">${display} · ${r.n}</p>
        </div>
        <div class="who">
          ${window.NEWCLASS_AUTH?.isConfigured()
            ? `<span class="sel">${r.n}</span>`
            : `<select class="sel" onchange="enter(this.value)">
                ${Object.entries(R).map(([k, v]) =>
                  `<option value="${k}" ${k==S.role?'selected':''}>${v.n}</option>`).join('')}
              </select>`}
          <div class="av">${(display[0] || '?').toUpperCase()}</div>
        </div>
      </div>
      <section id="vw"></section>
    </main>
  </div>`;

  const view = (VW[S.role] && VW[S.role][S.v]) || (() => empty('Em breve'));
  $('#vw').innerHTML = view();

  const item = r.m.find(x => x[0] == S.v);
  const h    = $('#h');
  if (h) h.textContent = item
    ? item[2]
    : S.v == 'sala'  ? ((D.classes || [])[S.p] || {}).name || 'Sala'
    : S.v == 'atvd'  ? 'Atividade'
    : S.v == 'turma' ? 'Turma ' + (S.p || '')
    : 'NEWCLASS';

  clearInterval(window.qi);
  if (S.v !== 'com') tmr(0, 1); else fm();
  if (S.v === 'id' && S.role === 'student') qrStart();

  const ml = $('#ml');
  if (ml) ml.scrollTop = 1e5;
}

/* ---------- Delegadores para módulos carregados depois ---------- */
function __delegateLater(name, args){
  const target = window[name];
  if (typeof target !== 'function')
    throw new Error('Módulo ainda não carregado: ' + name);
  return target.apply(window, args);
}
function connectS(){ return __delegateLater('connectS', arguments) }
function idv(){      return __delegateLater('idv', arguments) }
function perfil(){   return __delegateLater('perfil', arguments) }
function entrada(){  return __delegateLater('entrada', arguments) }
function resp(){     return __delegateLater('resp', arguments) }
function audit(){    return __delegateLater('audit', arguments) }