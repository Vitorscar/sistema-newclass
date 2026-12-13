/* ============================================================================
   Perfil — mídia (foto de perfil + banner)
   Etapa atual: seleção, validação, pré-visualização e remoção LOCAIS.
   NÃO faz upload, NÃO toca no Supabase (Storage, tabelas, RLS).
   As imagens escolhidas são "temporárias" (blob: URLs) e não são salvas.

   Estado:
     applied  -> o que o perfil está exibindo agora (local, só na sessão)
     pending  -> o que está sendo editado no modal (descartável)
   Cada entrada: { file, url, name, size, posX, posY, removed }
   ============================================================================ */
(function (global) {
  'use strict';

  const MB = 1024 * 1024;
  const ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];
  const KINDS = {
    avatar: { label: 'Foto de perfil', maxBytes: 5 * MB, field: 'avatar_url' },
    banner: { label: 'Banner',         maxBytes: 8 * MB, field: 'banner_url' }, // banner_url: referência futura
  };

  const applied = { avatar: null, banner: null };
  let pending = null;
  let picker  = null;

  /* ---------- utilidades ---------- */

  const eh = s => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]));
  const ea = s => (typeof escapeAttr === 'function' ? escapeAttr(s) : String(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
  const notify = msg => { if (typeof toast === 'function') toast(msg); };
  const fmtSize = b => (b / MB).toFixed(1).replace('.', ',') + ' MB';
  const profile = () => (typeof S !== 'undefined' && S.profile) || {};
  const revokeUrl = e => { if (e && e.url) { try { URL.revokeObjectURL(e.url); } catch (_) {} } };

  /* ---------- validação ---------- */

  async function sniffMime(file) {
    const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
    if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
        b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
    return null;
  }

  function canDecode(file) {
    return new Promise(resolve => {
      const u = URL.createObjectURL(file);
      const img = new Image();
      img.onload  = () => { URL.revokeObjectURL(u); resolve(img.naturalWidth > 0 && img.naturalHeight > 0); };
      img.onerror = () => { URL.revokeObjectURL(u); resolve(false); };
      img.src = u;
    });
  }

  /** Retorna null se válido, ou a mensagem de erro. */
  async function validate(kind, file) {
    const rule = KINDS[kind];
    if (!rule || !file) return 'Nenhum arquivo selecionado.';
    if (!ACCEPT.includes(file.type)) return 'Formato não aceito. Use JPG, PNG ou WebP.';
    if (file.size === 0) return 'O arquivo está vazio.';
    if (file.size > rule.maxBytes) {
      return `${rule.label}: arquivo muito grande (${fmtSize(file.size)}). O máximo é ${rule.maxBytes / MB} MB.`;
    }
    let sniff;
    try { sniff = await sniffMime(file); } catch (_) { return 'Não foi possível ler o arquivo.'; }
    if (!sniff) return 'O conteúdo não é uma imagem JPG, PNG ou WebP válida.';
    if (!(await canDecode(file))) return 'Não foi possível abrir a imagem. O arquivo pode estar corrompido.';
    return null;
  }

  /* ---------- estado (pending / applied) ---------- */

  function ensure() {
    if (!pending) pending = { avatar: applied.avatar, banner: applied.banner };
    return pending;
  }

  /** Revoga a URL do pending[kind] se ela não for a mesma que está aplicada. */
  function dropPending(kind) {
    const cur = pending && pending[kind];
    if (cur && cur.url && !(applied[kind] && applied[kind].url === cur.url)) revokeUrl(cur);
  }

  function stage(kind, entry) {
    ensure();
    dropPending(kind);
    pending[kind] = entry;
  }

  function begin() { discard(); ensure(); }

  function discard() {
    if (!pending) return;
    Object.keys(KINDS).forEach(dropPending);
    pending = null;
  }

  function commit() {
    if (!pending) return;
    Object.keys(KINDS).forEach(k => {
      if (pending[k] !== applied[k]) {
        const old = applied[k];
        if (old && old.url && old.url !== (pending[k] && pending[k].url)) revokeUrl(old);
        applied[k] = pending[k];
      }
    });
    pending = null;
  }

  /** Valor efetivo de avatar/banner. preview=true lê o pending (modal). */
  function effective(kind, preview) {
    const e = (preview && pending ? pending : applied)[kind];
    if (e && e.removed) return { url: '', temporary: true, removed: true, posX: 50, posY: 50 };
    if (e && e.url)     return { url: e.url, temporary: true, removed: false, local: true, posX: e.posX, posY: e.posY };
    return { url: profile()[KINDS[kind].field] || '', temporary: false, removed: false, posX: 50, posY: 50 };
  }

  /* ---------- seleção ---------- */

  function pick(kind, origin) {
    if (!KINDS[kind]) return;
    if (picker) { picker.remove(); picker = null; }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = ACCEPT.join(',');
    input.hidden = true;
    input.setAttribute('aria-hidden', 'true');

    function cleanup() { input.remove(); if (picker === input) picker = null; }

    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      cleanup();
      if (f) handle(kind, f, origin);     // sem arquivo = seleção cancelada
    });
    input.addEventListener('cancel', cleanup);

    document.body.appendChild(input);
    picker = input;
    input.click();
  }

  async function handle(kind, file, origin) {
    setBusy(kind, true);
    const err = await validate(kind, file);
    setBusy(kind, false);

    if (err) {
      setMsg(kind, err);
      notify(err);
      return;                               // arquivo inválido nunca chega ao perfil
    }

    if (origin === 'cover') begin();        // fluxo direto pela canetinha
    stage(kind, {
      file, url: URL.createObjectURL(file), name: file.name, size: file.size,
      posX: 50, posY: 50, removed: false,
    });

    if (origin === 'cover') openBannerModal();
    else refresh(kind);
  }

  function remove(kind) {
    if (!KINDS[kind]) return;
    stage(kind, { removed: true });
    refresh(kind);
  }

  function frame(axis, value) {
    ensure();
    let e = pending.banner;
    if (!e || !e.url) return;
    if (e === applied.banner) e = pending.banner = Object.assign({}, e); // não altera o aplicado antes de confirmar
    const v = Math.min(100, Math.max(0, Number(value) || 0));
    if (axis === 'x') e.posX = v; else e.posY = v;
    const img = document.querySelector('#pm-body-banner .pm-banner-prev img');
    if (img) img.style.objectPosition = `${e.posX}% ${e.posY}%`;
  }

  /* ---------- UI: áreas do modal ---------- */

  const $id = id => document.getElementById(id);

  function setBusy(kind, on) {
    const el = $id('pm-area-' + kind);
    if (el) el.classList.toggle('is-loading', !!on);
  }
  function setMsg(kind, text) {
    const el = $id('pm-msg-' + kind);
    if (el) el.textContent = text || '';
  }
  function refresh(kind) {
    const el = $id('pm-body-' + kind);
    if (el) el.innerHTML = areaInner(kind);
    setMsg(kind, '');
  }

  function areaInner(kind) {
    const v = effective(kind, true);
    const e = pending && pending[kind];
    const has = !!v.url;
    const tag = e
      ? `<span class="pm-tag">${e.removed ? 'Remoção temporária' : 'Temporária · ainda não salva'}</span>`
      : '';

    if (kind === 'avatar') {
      const name = (profile().full_name || 'Estudante').trim();
      return `<div class="pm-avatar-prev" role="img" aria-label="Pré-visualização da foto de perfil">${has ? `<img src="${ea(v.url)}" alt="">` : eh((name[0] || 'E').toUpperCase())}</div>
        <div class="pm-side">
          ${tag}
          <div class="pm-actions">
            <button type="button" class="btn gh pm-btn" onclick="ProfileMedia.pick('avatar','edit')">${has ? 'Trocar foto' : 'Escolher foto'}</button>
            <button type="button" class="btn gh pm-btn" onclick="ProfileMedia.remove('avatar')" ${has ? '' : 'disabled'}>Remover</button>
          </div>
          <p class="pm-hint">JPG, PNG ou WebP · até 5 MB</p>
        </div>`;
    }

    const canFrame = !!(e && e.url);
    return `<div class="pm-banner-prev${has ? ' has-img' : ''}" role="img" aria-label="Pré-visualização do banner">
        ${has ? `<img src="${ea(v.url)}" alt="" style="object-position:${v.posX}% ${v.posY}%">` : '<span class="pm-default">NEWCLASS</span>'}
      </div>
      ${tag}
      <div class="pm-actions">
        <button type="button" class="btn gh pm-btn" onclick="ProfileMedia.pick('banner','edit')">${has ? 'Trocar banner' : 'Escolher banner'}</button>
        <button type="button" class="btn gh pm-btn" onclick="ProfileMedia.remove('banner')" ${has ? '' : 'disabled'}>Remover</button>
      </div>
      <div class="pm-frame">
        <label>Enquadramento horizontal
          <input type="range" min="0" max="100" value="${v.posX}" ${canFrame ? '' : 'disabled'} oninput="ProfileMedia.frame('x',this.value)">
        </label>
        <label>Enquadramento vertical
          <input type="range" min="0" max="100" value="${v.posY}" ${canFrame ? '' : 'disabled'} oninput="ProfileMedia.frame('y',this.value)">
        </label>
      </div>
      <p class="pm-hint">JPG, PNG ou WebP · até 8 MB · recomendado 1080 × 540 (2:1)</p>`;
  }

  function areaBlock(kind) {
    const title = kind === 'avatar' ? 'Foto de perfil' : 'Banner';
    return `<section class="pm-area pm-${kind}" id="pm-area-${kind}" aria-labelledby="pm-title-${kind}">
      <h4 class="pm-title" id="pm-title-${kind}">${title}</h4>
      <div class="pm-body" id="pm-body-${kind}">${areaInner(kind)}</div>
      <p class="pm-msg" id="pm-msg-${kind}" role="alert" aria-live="polite"></p>
    </section>`;
  }

  /* ---------- UI: capa e avatar no perfil ---------- */

  const PENCIL = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';

  function coverHtml() {
    const v = effective('banner');
    const img = v.url
      ? `<img class="tt-cover-img" src="${ea(v.url)}" alt="Banner do perfil" style="object-position:${v.posX}% ${v.posY}%">`
      : '';
    return `<div class="tt-cover${v.url ? ' has-img' : ''}"${v.url ? '' : ' role="img" aria-label="Banner NEWCLASS"'}>
      ${img}
      ${v.url && v.temporary ? '<span class="tt-cover-tag">Temporária</span>' : ''}
      <button type="button" class="tt-cover-edit" aria-label="Editar banner do perfil" title="Editar banner" onclick="ProfileMedia.pick('banner','cover')">${PENCIL}</button>
    </div>`;
  }

  function avatarHtml(initial) {
    const v = effective('avatar');
    return `<div class="tt-avatar${v.url ? ' has-img' : ''}">${v.url
      ? `<img class="tt-avatar-img" src="${ea(v.url)}" alt="Foto de perfil">`
      : eh(initial)}</div>`;
  }

  /* ---------- fluxo da canetinha (modal só do banner) ---------- */

  function openBannerModal() {
    modal(`<h3>Editar banner</h3>
      <p class="sub">Confira a pré-visualização antes de confirmar. Nesta etapa a imagem é temporária.</p>
      <div class="pm-modal-body">${areaBlock('banner')}</div>
      <button type="button" class="btn" onclick="ProfileMedia.confirmBanner()">Confirmar</button>
      <button type="button" class="btn gh" onclick="ProfileMedia.cancel()">Cancelar</button>`);
  }

  function confirmBanner() {
    commit();
    if (typeof cm === 'function') cm();
    notify('Banner atualizado (visualização temporária)');
    if (typeof draw === 'function') draw();
  }

  function cancel() {
    discard();
    if (typeof cm === 'function') cm();
  }

  /** Para a futura etapa de upload: arquivos locais aplicados. */
  function getFiles() {
    return {
      avatar: applied.avatar && applied.avatar.file || null,
      banner: applied.banner && applied.banner.file || null,
      removed: { avatar: !!(applied.avatar && applied.avatar.removed), banner: !!(applied.banner && applied.banner.removed) },
    };
  }

  global.ProfileMedia = {
    ACCEPT, KINDS,
    pick, remove, frame,
    begin, discard, commit, cancel, confirmBanner,
    effective, areaBlock, coverHtml, avatarHtml,
    validate, getFiles,
  };
})(window);
