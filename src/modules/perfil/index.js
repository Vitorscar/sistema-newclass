function perfil(){
  const me   = D.me || {};
  const nick = me.nick || '';
  const name = me.name || me.nome || nick || 'Usuário';
  const mp   = (D.posts || []).filter(p => p.u == nick);
  const pv   = me.pv || (D.me.pv = {});
  const PM   = window.ProfileMedia;

  /* ---------- Capa ---------- */
  const cover = PM
    ? PM.coverHtml()
    : (me.bannerUrl
        ? `<div class="tt-cover has-img" style="background-image:url('${me.bannerUrl}');background-size:cover;background-position:center" role="img" aria-label="Banner"></div>`
        : `<div class="tt-cover" role="img" aria-label="Banner NEWCLASS"></div>`);

  /* ---------- Avatar (container + img separados) ---------- */
  const initial = (name[0] || '?').toUpperCase();
  const avatar = PM
    ? PM.avatarHtml(initial)
    : (me.avatarUrl
        ? `<div class="tt-avatar has-img"><img class="tt-avatar-img" src="${me.avatarUrl}" alt="${name}" loading="lazy"></div>`
        : `<div class="tt-avatar" aria-hidden="true">${initial}</div>`);

  /* ---------- Identidade ---------- */
  const verified = me.verified ? chip('ok','✓ Verificada') : '';
  const roleLine = [me.role, me.turma].filter(Boolean).join(' · ');
  const handle   = `@${nick}${roleLine ? ' · ' + roleLine : ''}`;

  /* ---------- Números reais ---------- */
  const connections  = me.connections ?? 0;
  const groupsCount  = (D.groups || []).filter(g => g[3]).length;
  const achievements = (me.achievements || [])
    .map(a => typeof a === 'string' ? a : (a.icon ? `${a.icon} ${a.label}` : a.label))
    .filter(Boolean);

  const achievementsCard = achievements.length
    ? `<div class="card"><h3>Conquistas</h3>${achievements
        .map(c => `<div class="row"><div class="gr">${c}</div></div>`).join('')}</div>`
    : '';

  /* ---------- Posts ---------- */
  const postsHtml = mp.length
    ? mp.map(p => {
        const cmCount = (p.cm || []).length;
        return `<div class="tt-video">
          <div class="tt-play">${p.videoUrl
            ? `<video src="${p.videoUrl}" controls playsinline preload="metadata"></video>`
            : (p.e || '▶')}</div>
          <div class="tt-video-content">
            <div class="tt-caption">${p.tx || ''}</div>
            <div class="tt-views">▶ ${p.l || 0} visualizações</div>
            <div class="tt-interactions">
              <button type="button" onclick="lk(${p.id})">${p.lk ? '❤️' : '🤍'} Curtir</button>
              <button type="button" onclick="cmt(${p.id})">💬 ${cmCount}</button>
              <button type="button" onclick="toast('Compartilhado na comunidade escolar')">↗</button>
            </div>
          </div>
        </div>`;
      }).join('')
    : empty('Você ainda não publicou. Use o botão + para criar seu primeiro conteúdo!');

  /* ---------- Privacidade ---------- */
  const privacyRows = [['marca','Permitir que colegas me marquem'],['busca','Aparecer na busca da escola'],['dm','Receber mensagens de colegas']]
    .map(x => `<div class="row"><div class="gr">${x[1]}</div>
      <span class="btn sm ${pv[x[0]] ? '' : 'gh'}" onclick="D.me.pv.${x[0]}=!D.me.pv.${x[0]};draw()">${pv[x[0]] ? 'Ativado' : 'Desativado'}</span>
    </div>`).join('');

  const menu = S.profileMenu ? `<div class="tt-menu" role="menu">
    <button type="button" role="menuitem" onclick="profileCompose('post')">✍️ Criar publicação</button>
    <button type="button" role="menuitem" onclick="profileCompose('video')">🎬 Publicar vídeo</button>
    <button type="button" role="menuitem" onclick="profileCompose('message')">💬 Enviar mensagem</button>
  </div>` : '';

  return `<div class="tt-profile">${cover}
    <div class="tt-head">
      <div class="tt-identity">${avatar}
        <div class="tt-actions">
          <span class="btn gh tt-edit" onclick="edit()">Editar perfil</span>
          <span class="btn gh" onclick="toast('Compartilhamento interno disponível')">↗ Compartilhar</span>
        </div>
      </div>
      <div class="tt-name">${name} ${verified}</div>
      <div class="tt-handle">${handle}</div>
      <div class="tt-stats">
        <span><b>${mp.length}</b> publicações</span>
        <span><b>${connections}</b> conexões</span>
        <span><b>${groupsCount}</b> grupos</span>
      </div>
      ${me.bio ? `<p class="tt-bio">${me.bio}</p>` : ''}
      ${achievements.length ? `<div class="chk tt-achievements">${achievements
        .map(c => `<span class="chip c-wn">${c}</span>`).join('')}</div>` : ''}
      <div class="tt-divider"></div>
      <div class="tt-tabs"><span>▦ Publicações</span></div>
    </div>
    <div class="tt-videos">${postsHtml}</div>
    <div class="tt-lower">
      <div class="card"><h3>Privacidade</h3>${privacyRows}
        <p class="tt-hint">Seu nome real fica vinculado ao cadastro institucional e visível à escola.</p>
      </div>
      ${achievementsCard}
    </div>
    <p class="tt-safe">Perfil escolar privado · publicações visíveis somente para a comunidade autorizada da escola.</p>
    <button type="button" class="tt-plus" aria-label="Criar conteúdo" onclick="toggleProfileMenu()">+</button>
    ${menu}
  </div>`;
}