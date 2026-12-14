/* =========================================================
   v8 — Comunidade social (texto, foto, vídeo, carrossel, story, enquete)
   + moderação + Forms + Ferramentas
   100% Supabase — nenhum seed/mock.
   ========================================================= */

/* ---------- Ícones (visual, não dado) ---------- */
Object.assign(P, {
  image:'<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  video:'<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  layers:'<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  'circle-dashed':'<path d="M10.1 2.182a10 10 0 0 1 3.8 0"/><path d="M13.9 21.818a10 10 0 0 1-3.8 0"/><path d="M17.609 3.721a10 10 0 0 1 2.69 2.7"/><path d="M2.182 13.9a10 10 0 0 1 0-3.8"/><path d="M20.279 17.609a10 10 0 0 1-2.7 2.69"/><path d="M21.818 10.1a10 10 0 0 1 0 3.8"/><path d="M3.721 6.391a10 10 0 0 1 2.7-2.69"/><path d="M6.391 20.279a10 10 0 0 1-2.69-2.7"/>',
  repeat:'<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  send:'<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  flag:'<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/>',
  shield:'<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  play:'<polygon points="6 3 20 12 6 21 6 3"/>',
  type:'<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/>',
  'more-horizontal':'<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
});

/* ---------- Estado de UI (sem dado) ---------- */
Object.assign(S, { fv: 'Minha escola', cx: {}, fa: null, fd: null, ctab: 'Feed' });

/* ---------- Defaults defensivos de D (dados vêm do Supabase) ---------- */
D.fol          = D.fol          || {};
D.susp         = D.susp         || {};
D.apl          = D.apl          || [];
D.seen         = D.seen         || {};
D.stories      = D.stories      || [];
D.posts        = D.posts        || [];
D.rp           = D.rp           || [];
D.notif        = D.notif        || [];
D.suggestions  = D.suggestions  || [];
D.trending     = D.trending     || [];
D.discussions  = D.discussions  || [];

/* Normalização defensiva de posts (não cria dados — só preenche defaults) */
D.posts.forEach(p => {
  p.k   = p.k   || (p.e ? 'photo' : 'text');
  p.vis = p.vis || 'school';
  p.inst = p.inst || ((D.institution && D.institution.short) || '');
  p.ic  = p.ic  || 'image';
  p.rp  = p.rp  || 0;
  p.cm  = p.cm  || [];
});

/* ---------- Helpers ---------- */
const _me2 = () => D.me || {};
const feedList = () =>
  D.posts.filter(p =>
    p.mod != 'removed' &&
    (S.fv == 'GLOBAL'
      ? p.vis == 'global'
      : p.inst == ((D.institution && D.institution.short) || p.inst))
  );

const postX = p => {
  const me = p.u == _me2().nick;

  if (p.mod == 'hidden' && !me)
    return `<div class="card" style="margin-bottom:14px;text-align:center;color:var(--mu)">
      ${ic('shield')}<br>Conteúdo oculto durante análise da moderação.
    </div>`;

  let b = `<p style="font-size:${p.k == 'text' ? 17 : 14}px;margin:8px 0">${p.tx}</p>`;

  if (p.k == 'photo')
    b += `<div class="pimg" style="background:linear-gradient(135deg,${p.g || '#5b4bf0,#0f9d8a'});color:#fff">${ic(p.ic || 'image', 64)}</div>`;

  if (p.k == 'carousel') {
    const i = S.cx[p.id] || 0;
    b += `<div class="pimg" style="background:linear-gradient(135deg,${p.g});color:#fff;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px">
      <span class="igi" style="position:absolute;left:6px;top:50%;color:#fff" onclick="car(${p.id},-1)">${ic('chevron-left')}</span>
      ${ic('layers', 48)}
      <b style="font-size:16px">${(p.slides || [])[i] || ''}</b>
      <span class="igi" style="position:absolute;right:6px;top:50%;color:#fff;transform:scaleX(-1)" onclick="car(${p.id},1)">${ic('chevron-left')}</span>
      <span style="position:absolute;bottom:8px;display:flex;gap:5px">
        ${(p.slides || []).map((_, j) =>
          `<i style="width:7px;height:7px;border-radius:50%;background:#fff;opacity:${j == i ? 1 : .4}"></i>`
        ).join('')}
      </span>
    </div>`;
  }

  if (p.k == 'video')
    b += `<div class="pimg" style="background:linear-gradient(160deg,${p.g || '#5b4bf0,#0f9d8a'});color:#fff;height:340px;max-width:220px;position:relative;cursor:pointer" onclick="toast('Reprodução simulada')">
      ${ic('play', 54)}
      ${p.dur
        ? `<span class="chip" style="position:absolute;bottom:8px;right:8px;background:rgba(0,0,0,.6);color:#fff">${p.dur}</span>`
        : ''}
    </div>`;

  if (p.k == 'poll') {
    const t = p.poll.reduce((a, x) => a + x[1], 0) || 0;
    b += p.poll.map((o, i) =>
      `<div style="margin:8px 0;cursor:pointer" onclick="vote(${p.id},${i})">
        <div style="display:flex;justify-content:space-between;font-size:13px">
          <span>${o[0]}${p.voted == i ? ' ✓' : ''}</span>
          ${p.voted >= 0 ? `<b>${Math.round((o[1] / t) * 100)}%</b>` : ''}
        </div>
        <div class="bar"><i style="width:${p.voted >= 0 ? (o[1] / t) * 100 : 0}%"></i></div>
      </div>`
    ).join('') + `<small class="sub">${t} votos</small>`;
  }

  return `<div class="card" style="margin-bottom:14px">
    <div class="ph">
      <div class="av">${ini(p.n)}</div>
      <div style="flex:1;min-width:0">
        <b>${p.n}</b> ${chip(p.r == 'Estudante' ? 'pr' : 'ok', p.r)}
        ${p.mod == 'hidden' ? chip('wn', 'Em análise') : ''}
        <small style="display:block;color:var(--mu)">@${p.u} · ${p.inst}${p.vis == 'global' ? ' · Global' : ''}</small>
      </div>
      ${me ? '' : `<span class="btn sm ${D.fol[p.u] ? 'gh' : ''}" onclick="fol('${p.u}')">${D.fol[p.u] ? 'Seguindo' : 'Seguir'}</span>`}
      <span class="igi" onclick="pmenu(${p.id})">${ic('more-horizontal')}</span>
    </div>
    ${b}
    <div class="acts">
      <span class="${p.lk ? 'on' : ''}" onclick="lk(${p.id})">${ic('heart', 20)} ${p.l}</span>
      <span onclick="cmt(${p.id})">${ic('message-circle', 20)} ${(p.cm || []).length}</span>
      <span onclick="rpost(${p.id})">${ic('repeat', 20)} ${p.rp}</span>
      <span onclick="toast('Compartilhado')">${ic('send', 20)}</span>
      <span style="margin-left:auto;${p.sv ? 'color:var(--pr)' : ''}" onclick="sv(${p.id})">${ic('bookmark', 20)}</span>
    </div>
  </div>`;
};

function car(id, d){
  const p = D.posts.find(x => x.id == id);
  if (!p || !p.slides || !p.slides.length) return;
  const n = p.slides.length;
  S.cx[id] = ((S.cx[id] || 0) + d + n) % n;
  draw();
}

function vote(id, i){
  const p = D.posts.find(x => x.id == id);
  if (!p || !p.poll) return;
  if (p.voted >= 0) return toast('Você já votou');
  p.voted = i;
  p.poll[i][1]++;
  draw();
}

function rpost(id){
  const p = D.posts.find(x => x.id == id);
  if (!p) return;
  p.rp = (p.rp || 0) + 1;
  toast('Repostado na sua comunidade');
  draw();
}

function fol(u){
  D.fol[u] = D.fol[u] ? 0 : 1;
  toast(D.fol[u] ? 'Você começou a seguir @' + u : 'Deixou de seguir');
  draw();
}

/* ---------- Stories ---------- */
const storiesBar = () => {
  const list = D.stories || [];
  const mine = list.length
    ? list
    : [];
  return `<div class="stories">
    <div onclick="composer('story')">
      <div class="ring" style="background:var(--bd)"><i>${ic('plus', 22)}</i></div>
      Você
    </div>
    ${mine.map(s => `<div onclick="openStory(${s.id})">
      <div class="ring ${s.k == 'Turmas' ? 'sq' : ''}" style="${D.seen[s.id] ? 'background:var(--bd)' : ''}">
        <i>${s.k == 'Turmas' ? (s.n || '?').slice(0, 2) : ini(s.n)}</i>
      </div>
      ${s.n}<br>
      <span style="font-size:9px;color:var(--pr)">${
        s.k == 'Professores' ? 'Professor'
        : s.k == 'Turmas'    ? 'Turma'
        : 'Aluno'
      }</span>
    </div>`).join('')}
  </div>`;
};

function openStory(id){
  const k = (D.stories || []).findIndex(x => x.id == id);
  const s = (D.stories || [])[k];
  if (!s) return;
  D.seen[id] = 1;
  draw();
  const next = (D.stories || [])[(k + 1) % D.stories.length];
  modal(`<div style="background:linear-gradient(160deg,${s.g || '#5b4bf0,#0f9d8a'});color:#fff;border-radius:16px;padding:24px;min-height:300px;display:flex;flex-direction:column;justify-content:space-between">
    <div>
      <div class="bar" style="background:rgba(255,255,255,.35)"><i style="width:100%;background:#fff"></i></div>
      <p style="margin:10px 0 0"><b>${s.n}</b> · ${s.k} · some em 24 h</p>
    </div>
    <h2 style="margin:0">${s.tx}</h2>
    <div style="display:flex;gap:8px">
      <span class="btn sm gh" onclick="cm()">Fechar</span>
      ${next ? `<span class="btn sm" onclick="openStory(${next.id})">Próximo</span>` : ''}
    </div>
  </div>`);
}

/* ---------- Cabeçalho ---------- */
const comHead = () => {
  const me   = _me2();
  const inst = (D.institution && (D.institution.short || D.institution.name)) || '';
  return `<div style="display:flex;align-items:center;gap:2px;margin-bottom:10px">
    <div style="flex:1">
      <h2 style="margin:0">Comunidade</h2>
      <div class="sub" style="margin:0">${me.name || me.nick || ''}${inst ? ' · ' + inst : ''}</div>
    </div>
    <span class="igi" onclick="searchM()">${ic('search')}</span>
    <span class="igi" onclick="notM()">${ic('bell')}${(D.notif || []).length ? '<i class="dot"></i>' : ''}</span>
    <span class="igi" onclick="S.tab='Mensagens';draw()">${ic('message-circle')}</span>
    <span class="btn sm" onclick="createSheet()">${ic('plus', 16)} Criar</span>
  </div>`;
};

/* ---------- Moderação local (só mostra se houver) ---------- */
const myMod = () => {
  const l = D.posts.filter(p => p.u == _me2().nick && p.mod);
  const s = D.susp[_me2().nick];
  if (!l.length && !s) return '';
  return `<div class="alert">
    ${s ? 'Sua conta está com restrições de publicação. ' : ''}
    ${l.map(p =>
      `“${p.tx.slice(0, 40)}”: ${p.mod == 'removed' ? 'removida' : 'oculta em análise'} · <a href="#" onclick="appeal(${p.id});return false">Recorrer</a>`
    ).join('<br>')}
    ${s && !l.length ? '<a href="#" onclick="appeal(0);return false">Recorrer</a>' : ''}
  </div>`;
};

/* ---------- Feed principal ---------- */
function feedX(){
  const me   = _me2();
  const inst = (D.institution && (D.institution.short || D.institution.name)) || '';
  const l    = feedList();
  const trend = D.trending || [];
  const sugg  = D.suggestions || [];

  const filterRow = `<div class="chk" style="margin-bottom:10px">
    ${['Minha escola', 'GLOBAL'].map(x =>
      `<span class="btn sm ${S.fv == x ? '' : 'gh'}" onclick="S.fv='${x}';draw()">${x == 'GLOBAL' ? ic('globe', 14) + ' ' : ''}${x}</span>`
    ).join('')}
  </div>`;

  const composerCard = `<div class="card" style="margin-bottom:14px">
    <div class="ph" style="margin:0">
      <div class="av">${ini(me.name || me.nick)}</div>
      <input class="fi" placeholder="No que você está pensando?" onfocus="this.blur();composer('text')">
    </div>
    <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">
      ${[
        ['image','photo','Foto'],
        ['video','video','Vídeo'],
        ['layers','carousel','Carrossel'],
        ['bar-chart','poll','Enquete'],
      ].map(x => `<span class="btn sm gh" onclick="composer('${x[1]}')">${ic(x[0], 15)} ${x[2]}</span>`).join('')}
    </div>
  </div>`;

  const trendCard = `<div class="card"><h3>Em alta</h3>
    ${trend.length
      ? trend.map(t => `<div class="row"><div class="gr">${t.tag}<small>${t.count ?? 0} publicações</small></div></div>`).join('')
      : empty('Nada em alta por aqui.')}
  </div>`;

  const suggCard = `<div class="card" style="margin-top:14px"><h3>Pessoas para seguir</h3>
    ${sugg.length
      ? sugg.map(x => `<div class="row">
          <div class="av">${ini(x.name)}</div>
          <div class="gr">${x.name}<small>@${x.nick}${x.desc ? ' · ' + x.desc : ''}</small></div>
          <span class="btn sm ${D.fol[x.nick] ? 'gh' : ''}" onclick="fol('${x.nick}')">${D.fol[x.nick] ? 'Seguindo' : 'Seguir'}</span>
        </div>`).join('')
      : empty('Sem sugestões no momento.')}
  </div>`;

  return `${filterRow}${myMod()}
    <div class="grid g2">
      <div>
        ${composerCard}
        ${l.length ? l.map(postX).join('') : empty('Sem publicações.')}
      </div>
      <div>
        ${trendCard}
        ${suggCard}
      </div>
    </div>`;
}

/* ---------- Aba "Minha turma" ---------- */
const turmaX = () => {
  const list = D.posts.filter(p => p.sc == 'Minha turma' && p.mod != 'removed');
  const disc = D.discussions || [];
  return `<div class="grid g2">
    <div>${list.length ? list.map(postX).join('') : empty('Sem publicações da turma.')}</div>
    <div class="card"><h3>Discussões da turma</h3>
      ${disc.length
        ? disc.map(d => `<div class="row">
            <div class="gr"><b>${d.title}</b><small>${d.replies} respostas</small></div>
          </div>`).join('')
        : empty('Nenhuma discussão aberta.')}
    </div>
  </div>`;
};

/* ---------- Registro da view ---------- */
const comBody = TB([
  ['Feed',       feedX],
  ['Minha turma', turmaX],
  ['Grupos',     () => grupos() + '<div style="margin-top:14px">' + comOld() + '</div>'],
  ['Dúvidas',    connect],
  ['Mensagens',  msgs],
]);

VW.student.com = () => comHead() + storiesBar() + comBody();