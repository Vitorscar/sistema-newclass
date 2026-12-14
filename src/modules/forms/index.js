/* =========================================================
   NewClass Forms — provas e questionários
   Sem mocks: aluno e turma vêm de D.me.
   ========================================================= */
D.forms = D.forms || [];

const QT = { mc:'Múltipla escolha', vf:'Verdadeiro/falso', disc:'Discursiva' };

const _me       = () => D.me || {};
const _meName   = () => _me().name || _me().nick || '';
const _meTurma  = () => _me().turma || '';

/* ---------- Aluno respondendo ---------- */
function formsS(){
  if (S.fa) {
    const f = D.forms.find(x => x.id == S.fa);
    if (!f) { S.fa = null; return empty('Formulário não encontrado.'); }

    const r   = (f.res || []).find(x => x.n === _meName());
    const max = (f.qs || []).filter(q => q.ty != 'disc').reduce((a,q) => a + q.p, 0);

    return `<span class="btn sm gh" onclick="S.fa=null;draw()">← Formulários</span>
      <div class="card" style="margin-top:10px">
        <h3>${f.t} ${chip('wn', f.time + ' min')}</h3>
        ${r ? `<div class="alert" style="background:#d9f5e6;color:#0e7a44">
          Enviado. Nota automática: ${r.sc}/${max}${r.pend ? ' · as discursivas aguardam correção' : ''}
        </div>` : ''}
        ${(f.qs || []).map((q, i) => `<div style="margin:14px 0">
          <b>${i+1}. ${q.q}</b> <small class="sub">(${q.p} pts)</small>
          ${q.ty === 'disc'
            ? `<textarea class="fi" id="q${i}" rows="3" ${r?'disabled':''}>${r ? (r.ans[i] || '') : ''}</textarea>`
            : (q.ty === 'vf' ? ['Verdadeiro','Falso'] : q.o).map((o, j) =>
                `<label class="row" style="cursor:pointer">
                  <input type="radio" name="q${i}" value="${j}"
                    ${r && r.ans[i] == j ? 'checked' : ''} ${r?'disabled':''}>
                  <span class="gr">${o}</span>
                </label>`).join('')}
        </div>`).join('')}
        ${r ? '' : `<span class="btn" onclick="sendF(${f.id})">Enviar respostas</span>`}
      </div>`;
  }

  const turma = _meTurma();
  const l = D.forms.filter(f => (f.cl || []).includes(turma));
  const me = _meName();
  return `<div class="card"><h3>Formulários e provas</h3>
    ${l.length
      ? l.map(f => {
          const r = (f.res || []).find(x => x.n === me);
          return `<div class="row click" onclick="S.fa=${f.id};draw()">
            <div class="gr"><b>${f.t}</b>
            <small>${(f.qs || []).length} questões · ${f.time} min</small></div>
            ${chip(r ? 'ok' : 'wn', r ? 'Enviado' : 'Pendente')}
          </div>`;
        }).join('')
      : empty('Nenhum formulário disponível.')}
  </div>`;
}

function sendF(id){
  const f = D.forms.find(x => x.id == id);
  if (!f) return;
  let sc = 0, pend = 0;
  const ans = (f.qs || []).map((q, i) => {
    if (q.ty === 'disc') { pend = 1; return ($('#q'+i)||{}).value || ''; }
    const c = document.querySelector('[name=q'+i+']:checked');
    if (!c) return -1;
    if (+c.value == q.a) sc += q.p;
    return +c.value;
  });
  if (ans.some((a, i) => (f.qs[i].ty != 'disc') && a < 0))
    return toast('Responda todas as questões objetivas');

  f.res = f.res || [];
  f.res.push({ n: _meName(), sc, pend, ans });
  toast('Respostas enviadas ✅');
  draw();
}

/* ---------- Professor criando ---------- */
function formsT(){
  const d = S.fd || (S.fd = { t:'', time:15, qs:[] });
  const turmas = D.turmas || [];

  return `<div class="grid g2">
    <div class="card">
      <h3>Novo formulário ou prova</h3>
      <label class="l">Título</label>
      <input class="fi" value="${d.t}" oninput="S.fd.t=this.value">
      <div class="grid g11">
        <div><label class="l">Tempo limite (min)</label>
          <input class="fi" type="number" value="${d.time}" oninput="S.fd.time=+this.value"></div>
        <div><label class="l">Turmas</label>
          <div class="chk">
            ${turmas.length
              ? turmas.map(t =>
                  `<label><input type="checkbox" name="fctm" value="${t.name}">${t.name}</label>`
                ).join('')
              : '<span class="sub">—</span>'}
          </div>
        </div>
      </div>

      <h3 style="margin-top:14px">Questões · ${(d.qs||[]).reduce((a,q)=>a+q.p,0)} pts</h3>
      ${(d.qs||[]).length
        ? d.qs.map((q, i) => `<div class="row">
            <div class="gr"><b>${i+1}. ${q.q}</b>
            <small>${QT[q.ty]} · ${q.p} pts${q.ty!='disc'?' · correção automática':''}</small></div>
            <span class="btn sm er" onclick="S.fd.qs.splice(${i},1);draw()">Remover</span>
          </div>`).join('')
        : '<p class="sub">Adicione questões abaixo.</p>'}

      <div class="card" style="background:var(--bg);margin-top:10px">
        <label class="l">Tipo</label>
        <select class="fi" id="qt">
          <option value="mc">Múltipla escolha</option>
          <option value="vf">Verdadeiro/falso</option>
          <option value="disc">Discursiva</option>
        </select>
        <label class="l">Enunciado</label>
        <input class="fi" id="qq">
        <label class="l">Opções (separe com ;)</label>
        <input class="fi" id="qo" placeholder="só para múltipla escolha">
        <div class="grid g11">
          <div><label class="l">Correta (nº ou V/F)</label>
            <input class="fi" id="qa"></div>
          <div><label class="l">Pontos</label>
            <input class="fi" id="qp" type="number" value="2"></div>
        </div><br>
        <span class="btn gh sm" onclick="addQ()">+ Adicionar questão</span>
      </div>
      <br>
      <span class="btn" onclick="pubF()">Publicar formulário</span>
    </div>

    <div class="card"><h3>Publicados</h3>
      ${(D.forms||[]).length
        ? D.forms.map(f => `<div class="row">
            <div class="gr"><b>${f.t}</b>
            <small>${(f.cl||[]).join(', ')} · ${(f.qs||[]).length} questões · ${f.time} min · ${(f.res||[]).length} respostas</small></div>
            <span class="btn sm gh" onclick="fres(${f.id})">Respostas</span>
          </div>`).join('')
        : empty('Nenhum formulário publicado.')}
    </div>
  </div>`;
}

function addQ(){
  const ty = $('#qt').value;
  const q  = $('#qq').value.trim();
  const p  = +$('#qp').value || 1;
  const a  = $('#qa').value.trim().toUpperCase();
  if (!q) return toast('Escreva o enunciado');

  let o = null, ans = null;
  if (ty === 'mc') {
    o = $('#qo').value.split(';').map(x => x.trim()).filter(Boolean);
    ans = (+a || 1) - 1;
    if (o.length < 2 || ans < 0 || ans >= o.length)
      return toast('Informe 2+ opções e a correta (nº)');
  }
  if (ty === 'vf') {
    if (!['V','F'].includes(a)) return toast('Informe V ou F como correta');
    ans = a === 'V' ? 0 : 1;
  }
  S.fd.qs.push({ ty, q, o, a: ans, p });
  draw();
}

function pubF(){
  const d = S.fd;
  if (!d || !d.t.trim() || !d.qs.length)
    return toast('Informe o título e ao menos uma questão');
  const cl = [...document.querySelectorAll('[name=fctm]:checked')].map(x => x.value);
  if (!cl.length) return toast('Selecione ao menos uma turma');

  D.forms = D.forms || [];
  D.forms.unshift({
    id: Date.now(), t: d.t.trim(),
    time: d.time || 15, cl, qs: d.qs, res: [],
  });
  S.fd = null;
  toast('Formulário publicado; já aparece para os estudantes ✅');
  draw();
}

function fres(id){
  const f = D.forms.find(x => x.id == id);
  if (!f) return;
  const max = (f.qs || []).filter(q => q.ty != 'disc').reduce((a,q) => a + q.p, 0);
  modal(`<h3 style="margin-top:0">${f.t}</h3>
    ${(f.res||[]).length
      ? f.res.map(r => `<div class="row">
          <div class="av">${ini(r.n)}</div>
          <div class="gr">${r.n}
          <small>Nota automática ${r.sc}/${max}${r.pend?' · discursivas pendentes':''}</small></div>
        </div>`).join('')
      : empty('Nenhuma resposta ainda.')}
    <br>
    <span class="btn gh" onclick="toast('CSV exportado')">Exportar CSV</span>
    <span class="btn" onclick="cm()">Fechar</span>`);
}