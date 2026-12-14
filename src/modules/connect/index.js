/* =========================================================
   CONNECT social — Feed, Grupos, Mensagens, Plantão (sem mocks)
   ========================================================= */

function connectS(){
  const T = ['Feed','Grupos','Mensagens','Plantão'];
  const hd = `<div class="tabs">${T.map(t =>
    `<span class="${S.ctab == t ? 'on' : ''}" onclick="S.ctab='${t}';draw()">${t}</span>`
  ).join('')}</div>`;

  const body =
    S.ctab == 'Plantão'   ? connect()
    : S.ctab == 'Grupos'  ? grupos()
    : S.ctab == 'Mensagens' ? msgs()
    : feed();

  return hd + body;
}

/* ---------- Post compacto ---------- */
const postH = p => `<div class="card post" style="margin-bottom:14px">
  <div class="ph">
    <div class="av">${ini(p.n)}</div>
    <div style="flex:1">
      <b>${p.n}</b> ${chip(p.r == 'Estudante' ? 'pr' : 'ok', p.r)}
      <small style="display:block;color:var(--mu)">@${p.u} · ${p.sc}</small>
    </div>
    ${chip('mu', p.tg)}
    <span style="cursor:pointer" onclick="toast('Denúncia enviada à moderação')">⋯</span>
  </div>
  <div>${p.tx}</div>
  ${p.e ? `<div class="pimg" style="background:linear-gradient(135deg,${p.g || '#5b4bf0,#0f9d8a'})">${p.e}</div>` : ''}
  <div class="acts">
    <span class="${p.lk ? 'on' : ''}" onclick="lk(${p.id})">${p.lk ? '❤️' : '🤍'} ${p.l}</span>
    <span onclick="cmt(${p.id})">💬 ${(p.cm || []).length}</span>
    <span onclick="toast('Compartilhado internamente')">↗ Compartilhar</span>
    <span style="margin-left:auto" onclick="sv(${p.id})">${p.sv ? '🔖' : '📑'}</span>
  </div>
</div>`;

/* ---------- Feed ---------- */
function feed(){
  const me    = D.me || {};
  const inst  = (D.institution && (D.institution.short || D.institution.name)) || '';
  const F     = ['Para você','Minha turma','Escola','Grupos'];
  const trend = D.trending || [];
  const grpSug = D.groupsSuggest || [];
  const list   = (D.posts || []).filter(p =>
    S.ff == 'Para você' || p.sc == S.ff
  );

  const stories = (D.stories || []).slice(0, 6);

  return `<div class="grid g2">
    <div>
      <div class="stories">
        <div onclick="composer('story')">
          <div class="ring" style="background:var(--bd)"><i>+</i></div>
          Você
        </div>
        ${stories.map(s => `<div onclick="openStory(${s.id})">
          <div class="ring" style="${D.seen[s.id] ? 'background:var(--bd)' : ''}"><i>${ini(s.n)}</i></div>
          ${(s.n || '').split(' ')[0]}
        </div>`).join('')}
      </div>

      <div class="card">
        <div class="ph" style="margin:0">
          <input class="fi" id="np" placeholder="Compartilhe algo com a escola…">
          <select class="sel" id="ns">
            <option>Escola</option>
            <option>Minha turma</option>
            <option>Grupos</option>
          </select>
          <span class="btn" onclick="post()">Publicar</span>
        </div>
        <p class="sub" style="margin:6px 0 0;font-size:11px">
          🔒 Visível só para ${inst || 'sua escola'} · moderação ativa
        </p>
      </div>

      <div class="chk" style="margin:12px 0">
        ${F.map(f => `<span class="btn sm ${S.ff == f ? '' : 'gh'}" onclick="S.ff='${f}';draw()">${f}</span>`).join('')}
      </div>

      ${list.length ? list.map(postH).join('') : empty('Sem publicações nesta categoria.')}
    </div>

    <div>
      <div class="card"><h3>Em alta${inst ? ' na ' + inst : ''}</h3>
        ${trend.length
          ? trend.map(t => `<div class="row">
              <div class="gr">${t.tag}<small>${t.count ?? 0} publicações</small></div>
            </div>`).join('')
          : empty('Nada em alta.')}
      </div>

      <div class="card" style="margin-top:14px"><h3>Grupos sugeridos</h3>
        ${grpSug.length
          ? grpSug.map(g => `<div class="row">
              <div class="gr">${g.name}<small>${g.members ?? 0} membros</small></div>
              <span class="btn sm" onclick="S.ctab='Grupos';draw()">Ver</span>
            </div>`).join('')
          : empty('Sem sugestões.')}
      </div>
    </div>
  </div>`;
}

/* ---------- Ações de post ---------- */
function lk(id){
  const p = (D.posts || []).find(x => x.id == id);
  if (!p) return;
  p.lk = !p.lk;
  p.l  = (p.l || 0) + (p.lk ? 1 : -1);
  draw();
}

function sv(id){
  const p = (D.posts || []).find(x => x.id == id);
  if (!p) return;
  p.sv = !p.sv;
  toast(p.sv ? 'Publicação salva' : 'Removida dos salvos');
  draw();
}

function post(){
  const t = $('#np').value.trim();
  if (!t) return toast('Escreva algo para publicar');

  const me = D.me || {};
  D.posts = D.posts || [];
  D.posts.unshift({
    id:   Date.now(),
    u:    me.nick  || '',
    n:    me.name  || me.nick || '',
    r:    me.role  || 'Estudante',
    inst: (D.institution && D.institution.short) || '',
    sc:   $('#ns').value,
    tg:   'Publicação',
    k:    'text',
    tx:   t,
    e:    '',
    g:    '',
    l:    0,
    cm:   [],
    vis:  'school',
    rp:   0,
  });
  toast('Publicado ✅ (moderação automática ativa)');
  draw();
}

/* ---------- Comentários ---------- */
function cmt(id){
  const p = (D.posts || []).find(x => x.id == id);
  if (!p) return;
  cm();
  modal(`<h3>Comentários</h3>
    ${(p.cm || []).map(c =>
      `<div class="row"><div class="av">${ini(c[0])}</div>
        <div class="gr"><b>@${c[0]}</b><small>${c[1]}</small></div>
      </div>`).join('') || empty('Seja o primeiro a comentar.')}
    <div class="inp" style="padding:12px 0 0">
      <input id="ci" placeholder="Escreva um comentário…">
      <span class="btn" onclick="addc(${id})">Enviar</span>
    </div>`);
}

function addc(id){
  const v = $('#ci').value.trim();
  if (!v) return toast('Digite um comentário');
  const p = (D.posts || []).find(x => x.id == id);
  if (!p) return;
  p.cm = p.cm || [];
  p.cm.push([(D.me && D.me.nick) || '', v]);
  cm();
  draw();
  cmt(id);
}

/* ---------- Grupos ---------- */
function grupos(){
  const gs = D.groups || [];
  return `<div class="grid g3">
    ${gs.length
      ? gs.map((g, i) => `<div class="card">
          <h3>${g[0]} ${chip(g[3] ? 'ok' : 'mu', g[3] ? 'Membro' : 'Aberto')}</h3>
          <p class="sub">${g[1]} membros · moderado pela escola</p>
          <div class="chk" style="margin:8px 0">
            ${(g[2] || []).map(c =>
              `<span class="chip c-pr" style="cursor:pointer" onclick="chan(${i},'${c}')"># ${c}</span>`
            ).join('')}
          </div>
          <span class="btn sm ${g[3] ? 'gh' : ''}" onclick="D.groups[${i}][3]=${g[3] ? 0 : 1};toast('${g[3] ? 'Você saiu do grupo' : 'Você entrou no grupo'}');draw()">
            ${g[3] ? 'Sair' : 'Entrar'}
          </span>
        </div>`).join('')
      : empty('Nenhum grupo disponível.')}
  </div>`;
}

function chan(i, c){
  const g = (D.groups || [])[i];
  if (!g) return;
  if (!g[3]) return toast('Entre no grupo para ver o canal');
  const msgs = (g.messages && g.messages[c]) || [];
  modal(`<h3>${g[0]} · # ${c}</h3>
    <div class="ml" style="height:200px">
      ${msgs.length
        ? msgs.map(m =>
            `<div class="m ${m[2] ? 'me' : ''}"><small>${m[0]}</small>${m[1]}</div>`
          ).join('')
        : empty('Sem mensagens neste canal.')}
    </div>
    <div class="inp">
      <input id="gc" placeholder="Mensagem em # ${c}">
      <span class="btn" onclick="gmsg(${i},'${c}')">Enviar</span>
    </div>
    <p class="sub" style="font-size:11px">Canal moderado · denúncias vão para a coordenação.</p>`);
}

function gmsg(i, c){
  const g = (D.groups || [])[i];
  if (!g) return;
  const v = $('#gc').value.trim();
  if (!v) return toast('Digite uma mensagem');
  g.messages = g.messages || {};
  g.messages[c] = g.messages[c] || [];
  g.messages[c].push([(D.me && D.me.nick) || '', v, 1]);
  toast('Mensagem enviada');
  draw();
  chan(i, c);
}

/* ---------- Mensagens diretas ---------- */
function msgs(){
  const us = Object.keys(D.dm || {});
  const inst = (D.institution && (D.institution.short || D.institution.name)) || '';
  const cur  = S.dmu || us[0] || '';
  const t    = (D.dm && D.dm[cur]) || [];

  return `<div class="card chat">
    <div class="ch">
      <b style="font-size:11px;color:var(--mu)">CONVERSAS</b>
      ${us.length
        ? us.map(u =>
            `<div class="${u == cur ? 'on' : ''}" onclick="S.dmu='${u}';draw()">@${u}</div>`
          ).join('')
        : '<div style="font-size:12px;color:var(--mu)">—</div>'}
    </div>
    <div>
      <div class="alert" style="margin:10px;font-size:12px">
        🛡️ Conversas privadas apenas entre membros de ${inst || 'sua escola'}. Com professores, use canais e plantões institucionais.
      </div>
      <div class="ml" style="height:260px">
        ${t.length
          ? t.map(m =>
              `<div class="m ${m[2] ? 'me' : ''}"><small>${m[0]}</small>${m[1]}</div>`
            ).join('')
          : empty('Nenhuma conversa selecionada.')}
      </div>
      <div class="inp">
        <input id="dmi" placeholder="Mensagem para @${cur}"
          onkeydown="if(event.key=='Enter')dms()">
        <span class="btn" onclick="dms()">Enviar</span>
        <span class="btn er sm" onclick="toast('Usuário bloqueado')">Bloquear</span>
        <span class="btn gh sm" onclick="toast('Denúncia enviada')">Denunciar</span>
      </div>
    </div>
  </div>`;
}

function dms(){
  const v = $('#dmi').value.trim();
  if (!v) return toast('Digite uma mensagem');
  const cur = S.dmu;
  if (!cur) return toast('Selecione uma conversa');
  D.dm = D.dm || {};
  D.dm[cur] = D.dm[cur] || [];
  D.dm[cur].push([(D.me && D.me.nick) || '', v, 1]);
  draw();
}