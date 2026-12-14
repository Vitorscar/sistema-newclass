/* Perfil
   Depende de profile-media.js (carregar ANTES deste arquivo). */
function perfil(){
  const mp=D.posts.filter(p=>p.u==D.me.nick),pv=D.me.pv;
  const PM=window.ProfileMedia;
  const cover=PM?PM.coverHtml():`<div class="tt-cover" aria-label="Banner NEWCLASS"></div>`;
  const avatar=PM?PM.avatarHtml('A'):`<div class="tt-avatar">A</div>`;
  return `<div class="tt-profile">${cover}<div class="tt-head"><div class="tt-identity">${avatar}<div class="tt-actions"><span class="btn gh tt-edit" onclick="edit()">Editar perfil</span><span class="btn gh" onclick="toast('Compartilhamento interno disponível')">↗ Compartilhar</span></div></div><div class="tt-name">Ana Souza ${chip('ok','✓ Verificada')}</div><div class="tt-handle">@${D.me.nick} · Estudante · 3º B</div><div class="tt-stats"><span><b>${mp.length}</b> publicações</span><span><b>128</b> conexões</span><span><b>${D.groups.filter(g=>g[3]).length}</b> grupos</span></div><p style="margin:0">${D.me.bio}</p><div class="chk" style="margin-top:12px">${['🏅 Olímpica de Matemática','⭐ 10 entregas no prazo','📚 Leitora do mês'].map(c=>`<span class="chip c-wn">${c}</span>`).join('')}</div><div class="tt-divider"></div><div class="tt-tabs"><span>▦ Publicações</span></div></div><div class="tt-videos">${mp.length?mp.map(p=>`<div class="tt-video"><div class="tt-play">${p.videoUrl?`<video src="${p.videoUrl}" controls playsinline></video>`:(p.e||'▶')}</div><div class="tt-video-content"><div class="tt-caption">${p.tx}</div><div class="tt-views">▶ ${p.l||0} visualizações</div><div class="tt-interactions"><button onclick="lk(${p.id})">${p.lk?'❤️':'🤍'} Curtir</button><button onclick="cmt(${p.id})">💬 ${p.cm.length}</button><button onclick="toast('Compartilhado na comunidade escolar')">↗</button></div></div></div>`).join(''):empty('Você ainda não publicou. Use o botão + para criar seu primeiro conteúdo!')}</div><div class="tt-lower"><div class="card"><h3>Privacidade</h3>${[['marca','Permitir que colegas me marquem'],['busca','Aparecer na busca da escola'],['dm','Receber mensagens de colegas']].map(x=>`<div class="row"><div class="gr">${x[1]}</div><span class="btn sm ${pv[x[0]]?'':'gh'}" onclick="D.me.pv.${x[0]}=!D.me.pv.${x[0]};draw()">${pv[x[0]]?'Ativado':'Desativado'}</span></div>`).join('')}<p class="sub" style="font-size:11px">Seu nome real fica vinculado ao cadastro institucional e visível à escola.</p></div><div class="card"><h3>Conquistas</h3>${['🏅 Olímpica de Matemática','⭐ 10 entregas no prazo','📚 Leitora do mês'].map(c=>`<div class="row"><div class="gr">${c}</div></div>`).join('')}</div></div><p class="tt-safe">Perfil escolar privado · publicações visíveis somente para a comunidade autorizada da escola.</p><button class="tt-plus" aria-label="Criar conteúdo" onclick="toggleProfileMenu()">+</button>${S.profileMenu?`<div class="tt-menu"><button onclick="profileCompose('post')">✍️ Criar publicação</button><button onclick="profileCompose('video')">🎬 Publicar vídeo</button><button onclick="profileCompose('message')">💬 Enviar mensagem</button></div>`:''}</div>`}
function toggleProfileMenu(){S.profileMenu=!S.profileMenu;draw()}
function profileCompose(kind){S.profileMenu=false;if(kind=='message'){const users=Object.keys(D.dm);modal(`<h3>Nova mensagem</h3><label class="l">Enviar para</label><select class="fi" id="pmto">${users.map(u=>`<option value="${u}">@${u}</option>`).join('')}</select><label class="l">Mensagem</label><textarea class="fi" id="pmtx" rows="4" placeholder="Escreva sua mensagem…"></textarea><br><br><span class="btn" onclick="sendProfileMessage()">Enviar mensagem</span> <span class="btn gh" onclick="cm()">Cancelar</span>`);return}modal(`<h3>${kind=='video'?'Publicar vídeo':'Criar publicação'}</h3><p class="sub">${kind=='video'?'Adicione uma legenda para o vídeo. O protótipo representa o vídeo como um cartão visual.':'Compartilhe uma ideia, conquista ou atualização com a comunidade escolar.'}</p><label class="l">${kind=='video'?'Legenda do vídeo':'Texto da publicação'}</label><textarea class="fi" id="pftx" rows="5" maxlength="500" placeholder="O que você quer compartilhar?"></textarea>${kind=='video'?`<label class="l">Arquivo de vídeo</label><input class="fi" id="pfvideo" type="file" accept="video/*"><p class="sub" style="font-size:11px">Demonstração: o arquivo não é enviado ao servidor.</p>`:''}<br><br><span class="btn" onclick="publishProfile('${kind}')">Publicar</span> <span class="btn gh" onclick="cm()">Cancelar</span>`)}
function publishProfile(kind){const tx=$('#pftx').value.trim();if(!tx)return toast('Adicione uma legenda antes de publicar');const id=Date.now(),file=kind=='video'?($('#pfvideo').files[0]||null):null;if(kind=='video'&&!file)return toast('Selecione um arquivo de vídeo');D.posts.unshift({id,u:D.me.nick,n:'Ana Souza',r:'Estudante',sc:'Minha turma',tg:kind=='video'?'Vídeo':'Publicação',tx,e:kind=='video'?'▶':'',videoUrl:file?URL.createObjectURL(file):'',g:'',l:0,lk:0,sv:0,cm:[]});cm();toast(kind=='video'?'Vídeo publicado no perfil ✅':'Publicação criada no perfil ✅');draw()}
function sendProfileMessage(){const to=$('#pmto').value,tx=$('#pmtx').value.trim();if(!tx)return toast('Escreva uma mensagem');if(!D.dm[to])D.dm[to]=[];D.dm[to].push([D.me.nick,tx,1]);cm();toast('Mensagem enviada ✅');draw()}

/* ---------- Editar perfil: foto + banner + nickname + bio ---------- */
function edit(){
  const PM=window.ProfileMedia;
  if(PM)PM.begin();   // novo rascunho; avatar e banner são independentes
  modal(`<h3>Editar perfil</h3>
    <div class="pm-modal-body">
      ${PM?PM.areaBlock('avatar'):''}
      ${PM?PM.areaBlock('banner'):''}
      <label class="l">Nickname exclusivo na escola</label>
      <input class="fi" id="ek" value="${D.me.nick}">
      <label class="l">Biografia</label>
      <textarea class="fi" id="eb" rows="3">${D.me.bio}</textarea>
    </div>
    <button type="button" class="btn" data-pm-lock data-pm-save-label onclick="saveP()">Salvar</button>
    <button type="button" class="btn gh" data-pm-lock onclick="cancelEdit()">Cancelar</button>`);
}
function cancelEdit(){if(window.ProfileMedia)ProfileMedia.discard();cm()}
async function saveP(){
  const k=$('#ek').value.trim().toLowerCase();
  if(!/^[a-z0-9._]{3,20}$/.test(k))return toast('Nickname inválido (3–20: letras, números, . e _)');
  if(['clara.m','davi.r','prof.carlos','cemso'].includes(k))return toast('Esse nickname já está em uso na escola');
  /* 1) foto/banner → Supabase Storage + public.profiles. Se falhar, nada mais é alterado. */
  if(window.ProfileMedia){
    const r=await ProfileMedia.save();
    if(!r.ok)return toast(r.error);
  }
  /* 2) nickname e bio (fluxo existente) */
  D.posts.forEach(p=>{if(p.u==D.me.nick)p.u=k});
  D.me.nick=k;D.me.bio=$('#eb').value;
  cm();toast('Perfil atualizado ✅');draw()
}
