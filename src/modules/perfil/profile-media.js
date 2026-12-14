/* ============================================================================
   Perfil — mídia (foto de perfil + banner)
   - Seleção, validação e pré-visualização locais (blob: URLs).
   - Ao SALVAR: envia ao Supabase Storage (buckets avatars/banners) e grava
     avatar_url / banner_url / banner_pos_x / banner_pos_y em public.profiles.
   - Sem cliente Supabase ou sem sessão: cai no modo local (temporário).
   Requer: supabase/profile_media.sql executado.
   ============================================================================ */
(function (global) {
  'use strict';

  const MB = 1024 * 1024;
  const ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];
  const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const KINDS = {
    avatar: { label: 'Foto de perfil', maxBytes: 5 * MB, field: 'avatar_url', bucket: 'avatars' },
    banner: { label: 'Banner',         maxBytes: 8 * MB, field: 'banner_url', bucket: 'banners' },
  };

  /* applied: só usado no modo local. pending: rascunho do modal. */
  const applied = { avatar: null, banner: null };
  let pending = null;
  let picker  = null;
  let saving  = false;

  /* ---------- utilidades ---------- */

  const eh = s => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]));
  const ea = s => (typeof escapeAttr === 'function' ? escapeAttr(s) : String(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
  const notify = msg => { if (typeof toast === 'function') toast(msg); };
  const fmtSize = b => (b / MB).toFixed(1).replace('.', ',') + ' MB';
  const num = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== undefined ? Number(v) : d);
  const revokeUrl = e => { if (e && e.url) { try { URL.revokeObjectURL(e.url); } catch (_) {} } };
  const $id = id => document.getElementById(id);

  /** Cliente Supabase já existente no projeto (NÃO cria outro). Ajuste aqui se o nome for diferente. */
  function client() {
    const c = global.NC_SUPABASE || global.supabaseClient || global.sb ||
      (global.NEWCLASS_AUTH && (global.NEWCLASS_AUTH.client || global.NEWCLASS_AUTH.supabase)) || null;
    return c && c.storage && typeof c.from === 'function' ? c : null;
  }

  /** Fonte do perfil: S.profile (Supabase) ou D.me (protótipo). */
  function profileSrc() {
    if (typeof S !== 'undefined' && S.profile) return S.profile;
    if (typeof D !== 'undefined' && D.me) return D.me;
    return {};
  }

  async function userId(c) {
    if (typeof S !== 'undefined' && S.profile && S.profile.id) return S.profile.id;
    const r = await c.auth.getUser();
    return r && r.data && r.data.user ? r.data.user.id : null;
  }

  function friendly(err) {
    const m = String((err && (err.message || err.error_description)) || err || '').toLowerCase();
    if (m.includes('bucket not found')) return 'Armazenamento não configurado. Execute o SQL de perfil no Supabase.';
    if (m.includes('row-level security') || m.includes('not authorized') || m.includes('permission')) return 'Sem permissão para salvar a imagem. Entre novamente.';
    if (m.includes('column') && m.includes('does not exist')) return 'Colunas do perfil ausentes. Execute o SQL de perfil no Supabase.';
    if (m.includes('payload too large') || m.includes('exceeded')) return 'A imagem excede o limite permitido.';
    if (m.includes('mime')) return 'Tipo de imagem não permitido.';
    if (m.includes('sessão')) return err.message;
    return 'Não foi possível salvar as imagens. Tente novamente.';
  }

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

  /** null = válido; senão, mensagem de erro. */
  async function validate(kind, file) {
    const rule = KINDS[kind];
    if (!rule || !file) return 'Nenhum arquivo selecionado.';
    if (!ACCEPT.includes(file.type)) return 'Formato não aceito. Use JPG, PNG ou WebP.';
    if (file.size === 0) return 'O arquivo está vazio.';
    if (file.size > rule.maxBytes) return `${rule.label}: arquivo muito grande (${fmtSize(file.size)}). O máximo é ${rule.maxBytes / MB} MB.`;
    let sniff;
    try { sniff = await sniffMime(file); } catch (_) { return 'Não foi possível ler o arquivo.'; }
    if (!sniff) return 'O conteúdo não é uma imagem JPG, PNG ou WebP válida.';
    if (!(await canDecode(file))) return 'Não foi possível abrir a imagem. O arquivo pode estar corrompido.';
    return null;
  }

  /* ---------- estado ---------- */

  function ensure() {
    if (!pending) pending = { avatar: applied.avatar, banner: applied.banner };
    return pending;
  }
  function dropPending(kind) {
    const cur = pending && pending[kind];
    if (cur && cur.url && !(applied[kind] && applied[kind].url === cur.url)) revokeUrl(cur);
  }
  function stage(kind, entry) { ensure(); dropPending(kind); pending[kind] = entry; }
  function begin()   { discard(); ensure(); }
  function discard() { if (!pending) return; Object.keys(KINDS).forEach(dropPending); pending = null; }

  /** Modo local: aplica o rascunho na sessão (temporário). */
  function commitLocal() {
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

  /** Valor efetivo (o que exibir). preview=true lê o rascunho. */
  function effective(kind, preview) {
    const e = (preview && pending ? pending : applied)[kind];
    const prof = profileSrc();
    const remote = prof[KINDS[kind].field] || '';
    const rx = kind === 'banner' ? num(prof.banner_pos_x, 50) : 50;
    const ry = kind === 'banner' ? num(prof.banner_pos_y, 50) : 50;
    if (e && e.removed)   return { url: '', temporary: true, removed: true, posX: 50, posY: 50 };
    if (e && e.url)       return { url: e.url, temporary: true, removed: false, local: true, posX: e.posX, posY: e.posY };
    if (e && e.frameOnly) return { url: remote, temporary: false, removed: false, posX: e.posX, posY: e.posY };
    return { url: remote, temporary: false, removed: false, posX: rx, posY: ry };
  }

  /* ---------- seleção ---------- */

  function pick(kind, origin) {
    if (!KINDS[kind] || saving) return;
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
      if (f) handle(kind, f, origin);     // sem arquivo = cancelado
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
    if (err) { setMsg(kind, err); notify(err); return; }   // inválido nunca entra no perfil

    if (origin === 'cover') begin();
    stage(kind, { file, url: URL.createObjectURL(file), name: file.name, size: file.size, posX: 50, posY: 50, removed: false });

    if (origin === 'cover') openBannerModal(); else refresh(kind);
  }

  function remove(kind) {
    if (!KINDS[kind] || saving) return;
    stage(kind, { removed: true });
    refresh(kind);
  }

  function frame(axis, value) {
    ensure();
    const cur = effective('banner', true);
    if (!cur.url || cur.removed) return;
    let e = pending.banner;
    if (!e) e = pending.banner = { frameOnly: true, posX: cur.posX, posY: cur.posY };
    else if (e === applied.banner) e = pending.banner = Object.assign({}, e);
    const v = Math.min(100, Math.max(0, Number(value) || 0));
    if (axis === 'x') e.posX = v; else e.posY = v;
    const img = document.querySelector('#pm-body-banner .pm-banner-prev img');
    if (img) img.style.objectPosition = `${e.posX}% ${e.posY}%`;
  }

  /* ---------- salvar (Supabase) ---------- */

  function lockUi(on) {
    document.querySelectorAll('[data-pm-lock]').forEach(b => { b.disabled = !!on; });
    document.querySelectorAll('.pm-area').forEach(a => a.classList.toggle('is-saving', !!on));
    document.querySelectorAll('[data-pm-save-label]').forEach(b => {
      if (on) { b.dataset.old = b.textContent; b.textContent = 'Salvando…'; }
      else if (b.dataset.old) { b.textContent = b.dataset.old; }
    });
  }

  function storagePath(url, bucket, uid) {
    if (!url) return null;
    const marker = `/object/public/${bucket}/`;
    const i = url.indexOf(marker);
    if (i < 0) return null;
    const p = decodeURIComponent(url.slice(i + marker.length).split('?')[0]);
    return p.startsWith(uid + '/') ? p : null;       // só apaga arquivos do próprio usuário
  }

  /**
   * Persiste as alterações pendentes.
   * Retorna { ok:true, changed, local? } ou { ok:false, error }.
   * Chame ANTES de aplicar nome/bio, e só continue se ok.
   */
  async function save() {
    if (!pending) return { ok: true, changed: false };
    const keys = Object.keys(KINDS).filter(k => pending[k] && pending[k] !== applied[k]);
    if (!keys.length) { pending = null; return { ok: true, changed: false }; }

    const c = client();
    if (!c) { commitLocal(); return { ok: true, changed: true, local: true }; }

    saving = true; lockUi(true);
    const uploaded = [];
    try {
      const uid = await userId(c);
      if (!uid) throw new Error('Sessão não encontrada. Entre novamente.');

      const patch = {};
      const old = [];                                  // objetos antigos a apagar depois
      for (const kind of keys) {
        const e = pending[kind], rule = KINDS[kind];
        const prev = profileSrc()[rule.field] || '';

        if (e.removed) {
          patch[rule.field] = null;
          if (kind === 'banner') { patch.banner_pos_x = 50; patch.banner_pos_y = 50; }
          old.push([rule.bucket, storagePath(prev, rule.bucket, uid)]);
        } else if (e.file) {
          const path = `${uid}/${kind}-${Date.now()}.${EXT[e.file.type] || 'jpg'}`;
          const up = await c.storage.from(rule.bucket).upload(path, e.file, { contentType: e.file.type, cacheControl: '3600', upsert: false });
          if (up.error) throw up.error;
          uploaded.push([rule.bucket, path]);
          patch[rule.field] = c.storage.from(rule.bucket).getPublicUrl(path).data.publicUrl;
          if (kind === 'banner') { patch.banner_pos_x = Math.round(e.posX); patch.banner_pos_y = Math.round(e.posY); }
          old.push([rule.bucket, storagePath(prev, rule.bucket, uid)]);
        } else if (e.frameOnly) {
          patch.banner_pos_x = Math.round(e.posX);
          patch.banner_pos_y = Math.round(e.posY);
        }
      }

      const { error } = await c.from('profiles').update(patch).eq('id', uid);
      if (error) throw error;

      Object.assign(profileSrc(), patch);              // reflete na UI (S.profile ou D.me)
      Object.keys(KINDS).forEach(k => revokeUrl(pending[k]));
      pending = null;

      old.forEach(([bucket, p]) => { if (p) c.storage.from(bucket).remove([p]).catch(() => {}); }); // melhor esforço
      return { ok: true, changed: true };
    } catch (err) {
      console.error('[ProfileMedia] save:', err);
      for (const [bucket, p] of uploaded) { try { await c.storage.from(bucket).remove([p]); } catch (_) {} } // desfaz uploads órfãos
      return { ok: false, error: friendly(err) };
    } finally {
      saving = false; lockUi(false);
    }
  }

  /* ---------- UI: áreas do modal ---------- */

  function setBusy(kind, on) { const el = $id('pm-area-' + kind); if (el) el.classList.toggle('is-loading', !!on); }
  function setMsg(kind, text) { const el = $id('pm-msg-' + kind); if (el) el.textContent = text || ''; }
  function refresh(kind) {
    const el = $id('pm-body-' + kind);
    if (el) el.innerHTML = areaInner(kind);
    setMsg(kind, '');
  }

  function areaInner(kind) {
    const v = effective(kind, true);
    const e = pending && pending[kind];
    const has = !!v.url;
    const persist = !!client();
    let tag = '';
    if (e) {
      tag = e.removed ? (persist ? 'Será removida ao salvar' : 'Remoção temporária')
          : e.frameOnly ? 'Enquadramento alterado'
          : (persist ? 'Nova imagem · será salva ao confirmar' : 'Temporária · ainda não salva');
      tag = `<span class="pm-tag">${tag}</span>`;
    }

    if (kind === 'avatar') {
      const name = String(profileSrc().full_name || profileSrc().nome || 'Estudante').trim();
      return `<div class="pm-avatar-prev" role="img" aria-label="Pré-visualização da foto de perfil">${has ? `<img src="${ea(v.url)}" alt="">` : eh((name[0] || 'E').toUpperCase())}</div>
        <div class="pm-side">
          ${tag}
          <div class="pm-actions">
            <button type="button" class="btn gh pm-btn" data-pm-lock onclick="ProfileMedia.pick('avatar','edit')">${has ? 'Trocar foto' : 'Escolher foto'}</button>
            <button type="button" class="btn gh pm-btn" data-pm-lock onclick="ProfileMedia.remove('avatar')" ${has ? '' : 'disabled'}>Remover</button>
          </div>
          <p class="pm-hint">JPG, PNG ou WebP · até 5 MB</p>
        </div>`;
    }

    const canFrame = has && !v.removed;
    return `<div class="pm-banner-prev${has ? ' has-img' : ''}" role="img" aria-label="Pré-visualização do banner">
        ${has ? `<img src="${ea(v.url)}" alt="" style="object-position:${v.posX}% ${v.posY}%">` : '<span class="pm-default">NEWCLASS</span>'}
      </div>
      ${tag}
      <div class="pm-actions">
        <button type="button" class="btn gh pm-btn" data-pm-lock onclick="ProfileMedia.pick('banner','edit')">${has ? 'Trocar banner' : 'Escolher banner'}</button>
        <button type="button" class="btn gh pm-btn" data-pm-lock onclick="ProfileMedia.remove('banner')" ${has ? '' : 'disabled'}>Remover</button>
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

  /* ---------- UI: capa (com caneta) e avatar ---------- */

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

  /* ---------- fluxo da caneta (modal só do banner) ---------- */

  function openBannerModal() {
    modal(`<h3>Editar banner</h3>
      <p class="sub">Confira a pré-visualização antes de confirmar.</p>
      <div class="pm-modal-body">${areaBlock('banner')}</div>
      <button type="button" class="btn" data-pm-lock data-pm-save-label onclick="ProfileMedia.confirmBanner()">Confirmar</button>
      <button type="button" class="btn gh" data-pm-lock onclick="ProfileMedia.cancel()">Cancelar</button>`);
  }

  async function confirmBanner() {
    const r = await save();
    if (!r.ok) { setMsg('banner', r.error); notify(r.error); return; }
    if (typeof cm === 'function') cm();
    notify(r.local ? 'Banner atualizado (temporário)' : 'Banner salvo ✅');
    if (typeof draw === 'function') draw();
  }

  function cancel() {
    if (saving) return;
    discard();
    if (typeof cm === 'function') cm();
  }

  global.ProfileMedia = {
    ACCEPT, KINDS,
    pick, remove, frame,
    begin, discard, save, cancel, confirmBanner,
    effective, areaBlock, coverHtml, avatarHtml,
    validate,
  };
})(window);
