/* =========================================================
   Actions — 100% Supabase (via `D`)
   Nenhum dado fixo: tudo vem de D.me / D.subs / D.acts / etc.
   ========================================================= */

/* ---------- Helpers locais (sem mock) ---------- */
const todayBR = () => {
  const d = new Date();
  return String(d.getDate()).padStart(2,'0') + '/' + String(d.getMonth()+1).padStart(2,'0');
};
const todayFullBR = () => new Date().toLocaleDateString('pt-BR');

/* ---------- Entrega de atividade (aluno) ---------- */
function ask(id){
  const t = $('#rs').value.trim();
  if (!t && !S.att) return toast('Escreva uma resposta ou anexe um arquivo');
  S.drafts[id] = t;
  modal(`<h3>Confirmar entrega?</h3>
    <p class="sub">Você poderá acompanhar a correção na atividade.</p>
    <span class="btn" onclick="deliver(${id})">Confirmar envio</span>
    <span class="btn gh" onclick="cm()">Voltar</span>`);
}

function deliver(id){
  const me    = D.me || {};
  const hoje  = todayBR();
  D.subs = D.subs || [];
  D.subs.push({
    id: Date.now(),
    a:  id,
    n:  me.name || me.nick || '',
    c:  me.turma || '',
    tx: S.drafts[id] || '(arquivo anexado)',
    st: 'entregue',
    h:  [`Entregue ${hoje} · agora`],
  });
  S.att = 0;
  cm();
  modal(`<div class="ok">✓</div>
    <h3 style="text-align:center">Atividade entregue!</h3>
    <p class="sub" style="text-align:center">Protocolo NC-${String(id).padStart(4,'0')} · ${hoje} agora</p>
    <div style="text-align:center"><span class="btn" onclick="cm();draw()">Ver atividade</span></div>`);
}

/* ---------- Duplicar atividade (professor) ---------- */
function dup(id){
  const a = (D.acts || []).find(x => x.id == id);
  if (!a) return;
  S.drafts.n = {
    t:   a.t + ' (cópia)',
    d:   a.d,
    pts: a.pts,
    s:   a.s,
    ty:  a.ty,
  };
  toast('Atividade duplicada');
  draw();
}

/* ---------- Formulário de criação (professor) ---------- */
function form(){
  const tm    = [...document.querySelectorAll('[name=tm]:checked')].map(x => x.value);
  const subEl = $('#subj');
  const me    = D.me || {};
  return {
    tm,
    t:  $('#t').value.trim(),
    du: $('#du').value,
    d:  $('#ds').value,
    pts:+$('#pt').value || 10,
    ty: $('#ty').value,
    pb: $('#pb').value,
    s:  subEl ? subEl.value : (me.subject || ''),
  };
}

function prev(){
  const f = form();
  modal(`<h3>Pré-visualização do aluno</h3>
    <div class="card">
      <b>${f.t || '(sem título)'}</b>
      <p class="sub">${f.ty} · ${f.pts} pts · turmas: ${f.tm.join(', ') || '—'}${f.s ? ' · ' + f.s : ''}</p>
      <p>${f.d || 'Sem instruções.'}</p>
    </div><br>
    <span class="btn" onclick="cm()">Fechar</span>`);
}

function pub(){
  const f = form();
  if (!f.t || !f.du || !f.tm.length)
    return toast('Preencha título, prazo e ao menos uma turma');
  if (!f.s)
    return toast('Selecione a disciplina (ou configure-a no seu perfil)');

  const [y, m, d] = f.du.split('-').map(Number);
  const dueDate   = new Date(y, m - 1, d); dueDate.setHours(0,0,0,0);
  const now       = new Date();            now.setHours(0,0,0,0);
  const dn        = Math.floor((dueDate - now) / 86400000);   // dias até o prazo

  D.acts = D.acts || [];
  D.acts.unshift({
    id:      Date.now(),
    t:       f.t,
    s:       f.s,
    cl:      f.tm,
    dn,
    due:     `${String(d).padStart(2,'0')}/${String(m).padStart(2,'0')}`,
    pts:     f.pts,
    ty:      f.ty,
    d:       f.d || 'Veja as instruções em sala.',
    created: new Date().toISOString(),
  });

  S.drafts.n = null;
  toast(`Publicada em ${f.tm.length} turma(s) e adicionada à agenda ✅`);
  go('criar');
}

/* ---------- Correção (professor) ---------- */
function tot(){
  const v  = [...document.querySelectorAll('.rb')]
    .reduce((a, i) => a + Math.min(+i.max, +i.value || 0), 0);
  const el = $('#tt');
  if (el) el.textContent = 'Total: ' + v + '/10';
}

function ret(id){
  const s = (D.subs || []).find(x => x.id == id);
  if (!s) return toast('Entrega não encontrada');

  const g  = [...document.querySelectorAll('.rb')]
    .reduce((a, i) => a + Math.min(+i.max, +i.value || 0), 0);
  const fb = $('#fb').value.trim();
  if (!fb) return toast('Escreva um feedback antes de devolver');

  const hoje = todayBR();
  const act  = (D.acts || []).find(a => a.id == s.a) || {};

  s.st = 'corrigida';
  s.g  = g;
  s.fb = fb;
  s.h  = s.h || [];
  s.h.push(`Corrigida ${hoje}`);

  D.hist = D.hist || [];
  D.hist.unshift([`${act.t || 'Atividade'} · ${s.n}`, `${g}/10`, hoje]);

  toast('Atividade devolvida com feedback ✅');
  draw();
}

/* ---------- Detalhe de estudante (instituição) ---------- */
function stud(i){
  const s = (D.stu || [])[i];
  if (!s) return toast('Estudante não encontrado');

  const turma    = (D.turmas || []).find(t => t.name === s[1]) || {};
  const teachers = (D.tea || [])
    .filter(t => (t[2] || '').includes(s[1]))
    .map(t => `${t[0]} (${t[1]})`)
    .join(' · ') || '—';

  modal(`<h3>${s[0]}</h3>
    <p class="sub">Matrícula ${s[2] || '—'} · Turma ${s[1] || '—'}${turma.period ? ' · ' + turma.period : ''}</p>
    <div class="row"><div class="gr">Professores responsáveis<small>${teachers}</small></div></div>
    <br><span class="btn" onclick="cm()">Fechar</span>`);
}

/* ---------- Detalhe de instituição (admin) ---------- */
function inst(k){
  const i = (D.ins || [])[k];
  if (!i) return toast('Instituição não encontrada');

  const tone = i[2] === 'Ativa' ? 'ok' : i[2] === 'Suspensa' ? 'er' : 'wn';

  modal(`<h3>${i[0]}</h3>
    <p class="sub">${i[4] || ''}</p>
    <div class="row"><div class="gr">Plano</div>${chip('pr', i[1])}</div>
    <div class="row"><div class="gr">Situação</div>${chip(tone, i[2])}</div>
    <div class="row"><div class="gr">Estudantes</div><b>${i[3]}</b></div>
    <div class="row"><div class="gr">Cliente desde</div><span>${i[5] || '—'}</span></div>
    <p class="sub" style="font-size:11px">🔒 A administração central não acessa dados acadêmicos privados da escola.</p>
    <br><span class="btn" onclick="toast('Acesso administrativo registrado em log');cm()">Acessar painel</span>
    <span class="btn gh" onclick="cm()">Fechar</span>`);
}

/* ---------- Nova instituição (admin) ---------- */
function newI(){
  const n = $('#n1').value.trim();
  const e = $('#n4').value;
  if (!n || !/\S+@\S+/.test(e)) return toast('Informe nome e e-mail válido');

  const today = todayFullBR();
  D.ins = D.ins || [];
  D.ins.push([
    n,
    $('#n3').value,
    'Em implantação',           // status inicial válido, não mock
    0,
    $('#n2').value || '—',
    today,
  ]);
  toast('Instituição cadastrada ✅');
  go('insts');
}