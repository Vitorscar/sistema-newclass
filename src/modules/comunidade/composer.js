/* =========================================================
   criar.js — Composer de publicação (sem mocks)
   ========================================================= */

const _susp  = () => D.susp  || {};
const _posts = () => D.posts || [];
const _rp    = () => D.rp    || [];
const _stor  = () => D.stories || [];
const _me    = () => D.me || {};

function createSheet(){
  if (_susp()[_me().nick]) return toast('Conta com restrições: recorra pela Comunidade');
  sheet(`<h3 style="margin-top:0">Criar publicação</h3>
    ${[
      ['text','type','Texto','Estilo X'],
      ['photo','image','Fotos','Estilo Instagram'],
      ['video','video','Vídeo','Estilo TikTok'],
      ['carousel','layers','Carrossel','Fotos e vídeos'],
      ['story','circle-dashed','Story','Temporário (24 h)'],
      ['poll','bar-chart','Enquete','Votação'],
    ].map(x => `<div class="row click" onclick="cm();composer('${x[0]}')">
      <div class="igc">${ic(x[1])}</div>
      <div class="gr"><b>${x[2]}</b><small>${x[3]}</small></div>
    </div>`).join('')}
    <p class="sub" style="font-size:11px">Sem aprovação prévia: publicações seguem as regras e a moderação da comunidade.</p>`);
}

function composer(k){
  if (_susp()[_me().nick]) return toast('Conta com restrições: recorra pela Comunidade');
  const L = { text:'Texto', photo:'Foto', video:'Vídeo', carousel:'Carrossel', story:'Story', poll:'Enquete' }[k];
  modal(`<h3 style="margin-top:0">${L}</h3>
    <textarea class="fi" id="cx" rows="3" placeholder="${k==='poll' ? 'Pergunta da enquete' : 'Escreva sua legenda…'}"></textarea>
    ${k === 'poll'
      ? [1,2,3].map(i => `<input class="fi po" style="margin-top:6px" placeholder="Opção ${i}">`).join('')
      : ''}
    ${['photo','video','carousel'].includes(k)
      ? `<div class="drop" style="margin-top:8px" onclick="toast('Selecionar arquivo (demo)')">Selecionar ${k==='video'?'vídeo':'fotos'}</div>`
      : ''}
    ${k === 'carousel'
      ? `<label class="l">Slides</label>
         <select class="fi" id="cn2">
           <option>2</option><option selected>3</option><option>4</option><option>5</option>
         </select>`
      : ''}
    ${k === 'story'
      ? '<p class="sub">Desaparece em 24 horas.</p>'
      : `<label class="l">Visibilidade</label>
         <div class="chk">
           <label><input type="radio" name="vis" value="school" checked>Minha escola</label>
           <label><input type="radio" name="vis" value="global">GLOBAL</label>
         </div>`}
    <br>
    <span class="btn" onclick="pubX('${k}')">Publicar</span>
    <span class="btn gh" onclick="cm()">Cancelar</span>`);
}

/* Paleta visual (não é dado — é estilo) */
const SC = window.SC = window.SC || [
  '#5b4bf0,#0f9d8a',
  '#f59e0b,#ef4444',
  '#0ea5e9,#6366f1',
  '#10b981,#3b82f6',
  '#ec4899,#8b5cf6',
];

function pubX(k){
  const t = $('#cx').value.trim();
  if (!t) return toast('Escreva algo para publicar');

  const me   = _me();
  const inst = (D.institution || {}).short || (D.institution || {}).name || '';
  const g    = SC[Math.floor(Math.random() * SC.length)];

  if (k === 'story') {
    D.stories = D.stories || [];
    D.stories.unshift({
      id: Date.now(),
      u:  me.nick  || '',
      n:  me.name  || me.nick || 'Você',
      k:  me.role  || 'Estudante',
      tx: t,
      g,
    });
    cm();
    toast('Story publicado por 24 h');
    return draw();
  }

  const v = (document.querySelector('[name=vis]:checked') || {}).value || 'school';
  const p = {
    id:  Date.now(),
    u:   me.nick  || '',
    n:   me.name  || me.nick || '',
    r:   me.role  || 'Estudante',
    inst,
    sc:  v === 'global' ? 'Global' : 'Escola',
    vis: v,
    tg:  { text:'Texto', photo:'Foto', video:'Vídeo', carousel:'Carrossel', poll:'Enquete' }[k],
    k,
    tx:  t,
    g,
    ic:  'image',
    l:   0,
    rp:  0,
    cm:  [],
  };

  if (k === 'carousel') {
    const n = Number($('#cn2').value) || 3;
    p.slides = Array.from({ length: n }, (_, i) => `Slide ${i + 1}`);
  }

  if (k === 'poll') {
    const o = [...document.querySelectorAll('.po')].map(x => x.value.trim()).filter(Boolean);
    if (o.length < 2) return toast('Informe ao menos 2 opções');
    p.poll  = o.map(x => [x, 0]);
    p.voted = -1;
  }

  D.posts = D.posts || [];
  D.posts.unshift(p);
  cm();
  toast(v === 'global' ? 'Publicado no GLOBAL ✅' : 'Publicado na sua escola ✅');
  draw();
}

function pmenu(id){
  const p  = _posts().find(x => x.id == id);
  if (!p) return;
  const mineP = p.u == _me().nick;
  const md    = ['inst','admin'].includes(S.role);
  const items = [
    ['flag','Denunciar',       `cm();reportM(${id})`, !mineP],
    ['bookmark','Salvar',      `cm();sv(${id})`,      1],
    ['flag','Excluir minha publicação', `cm();D.posts=D.posts.filter(x=>x.id!=${id});toast('Publicação excluída');draw()`, mineP],
    ['shield','Ocultar (moderação)',    `cm();modAct(${id},'hide')`, md],
  ].filter(x => x[3]);

  sheet(`<h3 style="margin-top:0">Opções</h3>
    ${items.map(x => `<div class="row click" onclick="${x[2]}">
      <div class="igc">${ic(x[0])}</div>
      <div class="gr"><b>${x[1]}</b></div>
    </div>`).join('')}`);
}

function reportM(id){
  sheet(`<h3 style="margin-top:0">Denunciar</h3>
    ${['Assédio','Conteúdo inadequado','Spam','Informação falsa','Outro'].map(w =>
      `<div class="row click" onclick="reportDo(${id},'${w}')"><div class="gr">${w}</div></div>`
    ).join('')}`);
}

function reportDo(id, w){
  cm();
  const p = _posts().find(x => x.id == id);
  if (!p) return;
  if (_rp().some(r => r.pid == id && r.by == _me().nick))
    return toast('Você já denunciou esta publicação');

  D.rp = D.rp || [];
  D.rp.push({ id: Date.now(), pid: id, by: _me().nick, why: w });

  if (D.rp.filter(r => r.pid == id).length >= 3 && !p.mod) {
    p.mod = 'hidden';
    toast('Denúncia enviada. Conteúdo ocultado durante a análise.');
  } else toast('Denúncia enviada à moderação');
  draw();
}

function searchM(){
  modal(`<h3 style="margin-top:0">Pesquisar</h3>
    <input class="fi" id="sq" placeholder="Pessoas, assuntos, #hashtags" oninput="sr(this.value)">
    <div id="sr" style="margin-top:10px"></div>`);
}

function sr(q){
  q = q.toLowerCase();
  const l = q
    ? _posts().filter(p => p.mod != 'removed' && (p.tx + p.u + p.n).toLowerCase().includes(q))
    : [];
  $('#sr').innerHTML = l.map(p =>
    `<div class="row"><div class="av">${ini(p.n)}</div>
      <div class="gr"><b>${p.n}</b><small>${p.tx.slice(0, 60)}</small></div>
    </div>`).join('')
    || (q ? '<p class="sub">Nada encontrado.</p>' : '');
}

function notM(){
  const n = D.notif || [];
  modal(`<h3 style="margin-top:0">Notificações</h3>
    ${n.map(x => `<div class="row"><div>🔔</div>
      <div class="gr">${x[0]}<small>${x[1]}</small></div>
    </div>`).join('') || empty('Você está em dia.')}
    <br><span class="btn gh" onclick="cm()">Fechar</span>`);
}