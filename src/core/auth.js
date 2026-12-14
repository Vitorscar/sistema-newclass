/* =========================================================
 * NEWCLASS — Serviço de autenticação (Supabase)
 * ---------------------------------------------------------
 * Requer:
 *   • window.NC_SUPABASE.client inicializado
 *   • Edge Functions publicadas no Supabase:
 *     login, activate-account, admin-provision, admin-create-student
 * ========================================================= */
(() => {
  'use strict';

  /* ---------- Constantes ---------- */
  const ALLOWED_ROLES = new Set(['student', 'teacher', 'inst', 'family', 'admin']);
  const PROFILE_COLUMNS = 'id, full_name, role, institution_id, avatar_url, bio';
  const EDITABLE_PROFILE_FIELDS = ['full_name', 'avatar_url', 'bio'];

  /* ---------- Helpers internos ---------- */

  const getClient = () => {
    const client = window.NC_SUPABASE?.client;
    if (!client) throw new Error('SUPABASE_NOT_CONFIGURED');
    return client;
  };

  const getAppState = () => (typeof S !== 'undefined' ? S : null);

  const setDisplayName = (profile) => {
    if (typeof R === 'undefined') return;
    if (!profile?.role || !profile?.full_name) return;
    if (R[profile.role]) R[profile.role].u = profile.full_name;
  };

  const applyProfile = (profile) => {
    const state = getAppState();
    if (!state) return;
    Object.assign(state, {
      login: 0,
      role: profile.role,
      profile,
      v: 'home',
      p: null,
    });
    setDisplayName(profile);
  };

  const clearAppState = () => {
    const state = getAppState();
    if (!state) return;
    Object.assign(state, {
      login: 1,
      profile: null,
      role: 'student',
    });
  };

  const cleanString = (value, fieldName, maxLength = 200) => {
    const err = `INVALID_${fieldName.toUpperCase()}`;
    if (typeof value !== 'string') throw new Error(err);
    const cleaned = value.trim();
    if (!cleaned || cleaned.length > maxLength) throw new Error(err);
    return cleaned;
  };

  const validatePassword = (password) => {
    if (typeof password !== 'string' || password.length < 10) {
      throw new Error('PASSWORD_TOO_SHORT');
    }
    if (password.length > 128) throw new Error('INVALID_PASSWORD');
    return password;
  };

  /* ---------- Edge Functions: invocação + tratamento de erro ---------- */

  const readFunctionError = async (error) => {
    const response = error?.context;

    if (response && typeof response.json === 'function') {
      try {
        const body = await response.json();
        if (typeof body?.error === 'string') return body.error;
        if (typeof body?.message === 'string') return body.message;
      } catch (_) {
        /* mantém mensagem genérica */
      }
    }

    return error?.message || 'EDGE_FUNCTION_FAILED';
  };

  const invokeFunction = async (name, body) => {
    const client = getClient();
    if (!client.functions?.invoke) throw new Error('SUPABASE_FUNCTIONS_UNAVAILABLE');

    const { data, error } = await client.functions.invoke(name, { body });
    if (error) throw new Error(await readFunctionError(error));
    if (!data || typeof data !== 'object') throw new Error('INVALID_FUNCTION_RESPONSE');
    return data;
  };

  /* ---------- Perfil + sessão ---------- */

  const loadProfile = async (userId) => {
    if (typeof userId !== 'string' || !userId) throw new Error('AUTH_USER_MISSING');
    const client = getClient();

    const { data, error } = await client
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error('PROFILE_NOT_PROVISIONED');
    if (!ALLOWED_ROLES.has(data.role)) throw new Error('INVALID_PROFILE_ROLE');
    return data;
  };

  const discardSession = async (client) => {
    try {
      await client.auth.signOut({ scope: 'local' });
    } catch (_) {
      /* não mascara o erro original */
    }
    clearAppState();
  };

  /* =========================================================
   * API pública
   * ========================================================= */
  window.NEWCLASS_AUTH = {
    isConfigured() {
      return Boolean(window.NC_SUPABASE?.client);
    },

    async signIn(email, password) {
      const client = getClient();
      const cleanEmail = cleanString(email, 'email', 254).toLowerCase();
      if (typeof password !== 'string' || !password) throw new Error('INVALID_PASSWORD');

      const { data, error } = await client.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) throw error;

      try {
        const profile = await loadProfile(data.user?.id);
        applyProfile(profile);
        return profile;
      } catch (err) {
        await discardSession(client);
        throw err;
      }
    },

    /*
     * Restaura uma sessão já salva pelo Supabase. O perfil é sempre carregado
     * do banco; não se confia em papel/nome guardado apenas no navegador.
     */
    async restore() {
      const client = window.NC_SUPABASE?.client;
      if (!client) return false;

      const { data, error } = await client.auth.getSession();
      if (error) throw error;

      const userId = data.session?.user?.id;
      if (!userId) return false;

      try {
        applyProfile(await loadProfile(userId));
        return true;
      } catch (err) {
        await discardSession(client);
        console.error('Sessão NEWCLASS sem perfil válido:', err);
        return false;
      }
    },

    async signOut() {
      const client = window.NC_SUPABASE?.client;
      if (client) {
        const { error } = await client.auth.signOut();
        if (error) throw error;
      }
      clearAppState();
      if (typeof draw === 'function') draw();
    },

    async resetPassword(email) {
      const client = getClient();
      const cleanEmail = cleanString(email, 'email', 254).toLowerCase();
      const redirectTo = `${window.location.origin}${window.location.pathname}`;
      const { error } = await client.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
      if (error) throw error;
    },

    async updatePassword(password) {
      const client = getClient();
      const safePassword = validatePassword(password);
      const { data, error } = await client.auth.updateUser({ password: safePassword });
      if (error) throw error;
      if (window.NC_SUPABASE) window.NC_SUPABASE.passwordRecovery = false;
      return data?.user ?? null;
    },

    async updateMyProfile(fields) {
      const client = getClient();
      const state = getAppState();
      if (!state?.profile?.id) throw new Error('AUTH_REQUIRED');
      if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
        throw new Error('INVALID_PROFILE_FIELDS');
      }

      const allowed = {};
      for (const key of EDITABLE_PROFILE_FIELDS) {
        if (Object.prototype.hasOwnProperty.call(fields, key)) {
          allowed[key] = fields[key];
        }
      }
      if (Object.keys(allowed).length === 0) throw new Error('NO_ALLOWED_PROFILE_FIELDS');

      if ('full_name' in allowed &&
          (typeof allowed.full_name !== 'string' || allowed.full_name.length > 200)) {
        throw new Error('INVALID_FULL_NAME');
      }
      if ('avatar_url' in allowed && allowed.avatar_url !== null &&
          (typeof allowed.avatar_url !== 'string' ||
           allowed.avatar_url.length > 500 ||
           !allowed.avatar_url.startsWith('https://'))) {
        throw new Error('INVALID_AVATAR_URL');
      }
      if ('bio' in allowed &&
          (typeof allowed.bio !== 'string' || allowed.bio.length > 500)) {
        throw new Error('INVALID_BIO');
      }

      const { data, error } = await client
        .from('profiles')
        .update(allowed)
        .eq('id', state.profile.id)
        .select(PROFILE_COLUMNS)
        .single();
      if (error) throw error;

      state.profile = data;
      setDisplayName(data);
      return data;
    },

    /* ---------- Login / ativação via Edge Functions ---------- */

    async signInWithEdge({ school_code, cie, password } = {}) {
      const client = getClient();

      const schoolCode = cleanString(school_code, 'school_code', 10).toUpperCase();
      const studentCie = cleanString(cie, 'cie', 20).toUpperCase();
      if (typeof password !== 'string' || !password) throw new Error('INVALID_PASSWORD');

      const result = await invokeFunction('login', {
        school_code: schoolCode,
        cie: studentCie,
        password,
      });

      const { access_token, refresh_token } = result;
      if (typeof access_token !== 'string' || typeof refresh_token !== 'string') {
        throw new Error('INVALID_LOGIN_RESPONSE');
      }

      const { data, error } = await client.auth.setSession({
        access_token,
        refresh_token,
      });
      if (error) throw error;

      try {
        const profile = await loadProfile(data.session?.user?.id || data.user?.id);
        applyProfile(profile);
        return profile;
      } catch (err) {
        await discardSession(client);
        throw err;
      }
    },

    async activationLookup({ school_code, enrollment_code } = {}) {
      return invokeFunction('activate-account', {
        step: 'lookup',
        school_code: cleanString(school_code, 'school_code', 10).toUpperCase(),
        enrollment_code: cleanString(enrollment_code, 'enrollment_code', 32).toUpperCase(),
      });
    },

    /*
     * Inclui `full_name` no body — a Edge Function retorna 400 sem esse campo.
     */
    async activationComplete({ school_code, enrollment_code, cie, password, full_name } = {}) {
      return invokeFunction('activate-account', {
        step: 'activate',
        school_code: cleanString(school_code, 'school_code', 10).toUpperCase(),
        enrollment_code: cleanString(enrollment_code, 'enrollment_code', 32).toUpperCase(),
        cie: cleanString(cie, 'cie', 20).toUpperCase(),
        password: validatePassword(password),
        full_name: cleanString(full_name, 'full_name', 200),
      });
    },

    /*
     * Provisiona conta (teacher/family/inst/admin). Só admin pode chamar.
     */
    async provisionAccount({ email, password, role, full_name, institution_code } = {}) {
      return invokeFunction('admin-provision', {
        email: cleanString(email, 'email', 254).toLowerCase(),
        password: validatePassword(password),
        role: cleanString(role, 'role', 20).toLowerCase(),
        full_name: cleanString(full_name, 'full_name', 200),
        institution_code: institution_code
          ? cleanString(institution_code, 'institution_code', 10).toUpperCase()
          : null,
      });
    },

    /*
     * Pré-cadastra alunos (sem auth.user). Gera CIE + matrícula pending.
     * Aceita 1 aluno { full_name, enrollment_code, education_level } ou
     * array { students: [...] } (até 200 por chamada).
     */
    async createStudents({ students, institution_code } = {}) {
      const payload = Array.isArray(students)
        ? { students, institution_code: institution_code || null }
        : { students: [students], institution_code: institution_code || null };
      return invokeFunction('admin-create-student', payload);
    },

    /*
     * Reset por CIE. Backend responde genericamente (não revela existência).
     */
    async requestPasswordResetByCie({ school_code, cie } = {}) {
      await invokeFunction('login', {
        mode: 'reset',
        school_code: cleanString(school_code, 'school_code', 10).toUpperCase(),
        cie: cleanString(cie, 'cie', 20).toUpperCase(),
      });
      return true;
    },
  };
})();


/* =========================================================
 * Shared pieces — 100% Supabase (via `D`)
 * ---------------------------------------------------------
 * CONTRATO DE DADOS (todas as chaves opcionais):
 *
 * Identidade
 *   D.me          { nick, name, role, turma, bio, verified,
 *                   connections, avatarUrl, bannerUrl, achievements[], pv }
 *   D.posts       [{ id, u, tx, videoUrl, l, lk, cm[] }]
 *   D.groups      [ , , , ativo ]
 *   D.dm          { [nick]: [[from, text, isMine], ...] }
 *
 * Atividades
 *   D.acts        [{ id, t, s, ty, d, due, pts, cl[], p[] }]
 *   D.subs        [{ id, a, n, tx, st, g, fb, c, h[] }]
 *                 st ∈ 'pendente' | 'entregue' | 'corrigida'
 *   D.hist        [[aluno, nota, data], ...]
 *
 * Connect
 *   D.msgs        [[name, text, isMine], ...]
 *   D.q           [{ id, n, tx, r }]              r falsy ⇒ pendente
 *   D.rooms       [{ id, name }]
 *   D.plantao     { teacher, open, nextAt, slots: [{ day, start, end }] }
 *
 * Agenda
 *   D.events      [{ date:'YYYY-MM-DD', title, color, type }]
 *   D.calendar    { days[], hours[] }             opcional
 *
 * Biblioteca
 *   D.materials   [{ title, subject, kind:'PDF'|'Vídeo'|'Slides'|'Link', url, opens }]
 *   D.subjects    [ 'Matemática', ... ]
 *
 * Progresso
 *   D.chart       { labels[], values[] }
 *   D.goals       [{ label, pct }]
 *   D.bySubject   [{ subject, pct, grade }]
 *
 * Analytics / institucional / admin
 *   D.schedule      [{ time, title }]             "Meu dia"
 *   D.stats         { ... }                       dashboards
 *   D.usage         [{ day, pct }]
 *   D.difficulties  [{ topic, detail, pct }]
 *   D.participation [{ turma, pct }]
 *   D.turmas        [{ name, period, coordinator, students, participation }]
 *   D.tickets       [{ title, origin, status, tone }]
 *   D.settings      [{ label, value, active }]
 *   D.ins           [[nome, plano, status, alunos]]
 *   D.stu           [[nome, turma]]
 *   D.tea           [[nome, disciplina, turmas]]
 *
 * C                 [[nome, código, cor, professor, ...]]  (salas, externo)
 * CC                { status: classeCss }                 (cores, externo)
 * ========================================================= */

/* ---------- Utilitários ---------- */

const actRow = (a) => {
  const s = stt(a);
  return `<div class="row click" onclick="go('atvd',${a.id})">
    <div class="gr"><b>${a.t}</b><small>${a.s} · entrega ${a.due} · ${a.pts} pts</small></div>
    ${chip(CC[s], s)}
  </div>`;
};

/* ---------- Agenda ---------- */

const agenda = () => {
  const cal    = D.calendar || {};
  const days   = cal.days  || ['Dia 1', 'Dia 2', 'Dia 3', 'Dia 4', 'Dia 5'];
  const hours  = cal.hours || ['08h', '09h', '10h', '14h', '15h'];
  const events = D.events  || [];

  const bar = `<div style="display:flex;gap:8px;margin-bottom:12px">
    ${['Dia', 'Semana', 'Mês'].map(x =>
      `<span class="btn sm ${S.cal === x ? '' : 'gh'}" onclick="S.cal='${x}';draw()">${x}</span>`
    ).join('')}
    <span class="btn sm lm" onclick="toast('Lembrete criado 🔔')">+ Lembrete</span>
  </div>`;

  const upcoming = events.filter(e => e.type === 'entrega');
  const al = upcoming.length > 2
    ? `<div class="alert">⚠️ ${upcoming.length} entregas nos próximos dias. Considere redistribuir prazos.</div>`
    : '';

  /* Visão: Mês */
  if (S.cal === 'Mês') {
    const byDay = {};
    events.forEach(e => {
      const d = Number((e.date || '').slice(8, 10));
      if (d) (byDay[d] = byDay[d] || []).push(e);
    });

    const cells = Array.from({ length: 30 }, (_, i) => {
      const list = byDay[i + 1] || [];
      const first = list[0];
      return `<div onclick="toast('${list.map(e => e.title).join(' · ') || 'Sem eventos'}')">
        <b>${i + 1}</b>
        ${first
          ? `<div class="ev" style="background:${first.color || '#eeecff'};border:0;min-height:0;padding:3px 5px">${first.title}</div>`
          : ''}
      </div>`;
    }).join('');

    return bar + al + `<div class="card scroll"><div class="mon">
      ${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(x => `<div class="hd">${x}</div>`).join('')}
      ${cells}
    </div></div>`;
  }

  /* Visão: Dia / Semana */
  const cols = S.cal === 'Dia' ? [0] : [0, 1, 2, 3, 4];
  const grid = cols.map(i => `<div class="d">${days[i] || ''}</div>`).join('');

  const rows = hours.map((h, r) => {
    const cells = cols.map(c => {
      const dayEvents = events.filter(e => e.slot && e.slot.col === c && e.slot.row === r);
      const content = dayEvents.map(e =>
        `<div class="ev" style="background:${e.color || '#eeecff'}">${e.title}</div>`
      ).join('');
      return `<div class="cell">${content}</div>`;
    }).join('');
    return `<div class="t">${h}</div>${cells}`;
  }).join('');

  const body = events.length
    ? `<div class="card scroll"><div class="cal" style="grid-template-columns:44px repeat(${cols.length},1fr)">
        <div></div>${grid}${rows}
      </div></div>`
    : empty('Nenhum evento cadastrado ainda.');

  return bar + al + body;
};

/* ---------- Biblioteca ---------- */

const lib = () => {
  const all   = D.materials || [];
  const cats  = ['Todas', ...(D.subjects || [])];
  const term  = (S.lib || '').toLowerCase();
  const list  = all.filter(x =>
    (S.cat === 'Todas' || x.subject === S.cat) &&
    (x.title + x.subject).toLowerCase().includes(term)
  );
  const icon  = { PDF: '📄', 'Vídeo': '🎬', Slides: '📊', Link: '🔗' };

  return `<div class="card">
    <h3>Materiais
      <input class="fi" style="max-width:260px" placeholder="Buscar…"
        value="${S.lib || ''}"
        oninput="S.lib=this.value;draw()">
    </h3>
    <div class="chk" style="margin-bottom:12px">
      ${cats.map(c =>
        `<span class="btn sm ${S.cat === c ? '' : 'gh'}" onclick="S.cat='${c}';draw()">${c}</span>`
      ).join('')}
    </div>
    ${list.length
      ? list.map(x => `<div class="row">
          <div>${icon[x.kind] || '📄'}</div>
          <div class="gr">${x.title}<small>${x.subject} · ${x.kind}${x.opens ? ' · aberto há ' + x.opens + ' dia(s)' : ''}</small></div>
          <span class="btn sm gh" onclick="S.fav['${x.title}']=!S.fav['${x.title}'];draw()">${S.fav[x.title] ? '⭐' : '☆'}</span>
          <span class="btn sm" onclick="toast('Abrindo material…')">Abrir</span>
        </div>`).join('')
      : empty('Nenhum material encontrado.')}
  </div>`;
};

/* ---------- Connect ---------- */

const connect = () => {
  const t      = S.role === 'teacher';
  const rooms  = D.rooms    || [];
  const plant  = D.plantao  || { open: false, teacher: '', slots: [], nextAt: '' };
  const mine   = (D.q || []).filter(q => !q.r);

  const plantLine = plant.open
    ? `🟢 ${plant.teacher} disponível · plantão aberto${plant.slots[0] ? ' até ' + plant.slots[0].end : ''}`
    : `🟡 ${plant.teacher} fora do plantão${plant.nextAt ? ' · próximo: ' + plant.nextAt : ''}. Perguntas entram na fila.`;

  const slotLines = (plant.slots || [])
    .map(s => `${s.day} ${s.start}–${s.end}`)
    .join('<br>') || '—';

  const channels = rooms
    .map(r => `<div class="${r.id === S.room ? 'on' : ''}" onclick="S.room='${r.id}';draw()"># ${r.name}</div>`)
    .join('');

  const messages = (D.msgs || [])
    .map(m => `<div class="m ${m[2] ? 'me' : ''}">
      <small>${m[0]} <a href="#" style="color:inherit"
        onclick="toast('Denúncia enviada à moderação');return false">⋯ denunciar</a></small>${m[1]}
    </div>`)
    .join('');

  const queueMsg = (!t && mine.length)
    ? `<div class="m me" style="opacity:.8"><small>Na fila · posição ${mine.length}</small>${mine[mine.length - 1].tx}</div>`
    : '';

  return `<div class="card" style="padding:0;overflow:hidden">
    <div class="plant ${plant.open ? 'open' : 'closed'}">
      <span>${plantLine}</span>
      ${t
        ? `<span class="btn sm gh" onclick="S.open=!S.open;toast(S.open?'Plantão aberto':'Plantão fechado');draw()">${S.open ? 'Fechar' : 'Abrir'} plantão</span>`
        : ''}
    </div>
    <div class="chat">
      <div class="ch">
        <b style="font-size:11px;color:var(--mu)">CANAIS</b>
        ${channels || '<div style="font-size:12px;color:var(--mu)">—</div>'}
        <br><b style="font-size:11px;color:var(--mu)">PLANTÕES</b>
        <div style="font-size:12px">${slotLines}</div>
        <br><span style="font-size:11px;color:var(--mu)">🔒 Mensagens moderadas pela escola. Denuncie pelo menu ⋯</span>
      </div>
      <div>
        <div class="ml" id="ml">${messages}${queueMsg}</div>
        <div class="inp">
          <input id="mi" placeholder="${plant.open || t ? 'Escreva em #' + S.room : 'Plantão fechado: sua pergunta irá para a fila'}"
            onkeydown="if(event.key=='Enter')send()">
          <span class="btn" onclick="send()">Enviar</span>
        </div>
      </div>
    </div>
  </div>
  ${t
    ? `<div class="card" style="margin-top:14px">
        <h3>Fila de dúvidas ${chip(mine.length ? 'wn' : 'ok', mine.length + ' aberta(s)')}</h3>
        ${mine.length
          ? mine.map(q => `<div class="row">
              <div class="av">${q.n[0]}</div>
              <div class="gr"><b>${q.n}</b><small>${q.tx}</small></div>
              <span class="btn sm" onclick="${S.open ? `ans(${q.id})` : `toast('Abra o plantão para responder')`}">Responder</span>
            </div>`).join('')
          : empty('Fila vazia. Bom trabalho!')}
      </div>`
    : ''}`;
};

function send() {
  const i = $('#mi');
  if (!i || !i.value.trim()) return toast('Digite uma mensagem');

  const me   = D.me || {};
  const name = me.name || me.nick || 'Usuário';

  if (S.role === 'student' && !S.open) {
    D.q = D.q || [];
    D.q.push({ id: Date.now(), n: name, tx: i.value, r: 0 });
    toast('Plantão fechado: pergunta adicionada à fila');
  } else {
    D.msgs = D.msgs || [];
    D.msgs.push([name, i.value, 1]);
    toast('Mensagem enviada');
  }
  draw();
}

function ans(id) {
  const q = (D.q || []).find(x => x.id == id);
  if (!q) return toast('Pergunta não encontrada');

  modal(`<h3>Responder pergunta</h3>
    <p class="sub">${q.tx}</p>
    <textarea class="fi" id="ar" rows="4" placeholder="Sua resposta…"></textarea><br><br>
    <span class="btn" onclick="doans(${id})">Enviar resposta</span>
    <span class="btn gh" onclick="cm()">Cancelar</span>`);
}

function doans(id) {
  const v = $('#ar').value.trim();
  if (!v) return toast('Escreva a resposta');

  const q = (D.q || []).find(x => x.id == id);
  if (!q) return;

  q.r = v;
  const me = D.me || {};
  D.msgs = D.msgs || [];
  D.msgs.push([q.n, q.tx, 0], [me.name || me.nick || 'Professor', v, 1]);

  cm();
  toast('Resposta enviada ao estudante ✅');
  draw();
}

/* ---------- Timer Pomodoro ---------- */

let tt = null;
let sec = 1500;

function fm() {
  const e = $('#tm');
  if (e) {
    e.textContent =
      String(Math.floor(sec / 60)).padStart(2, '0') + ':' +
      String(sec % 60).padStart(2, '0');
  }
}

function tmr(m, r) {
  if (r) { clearInterval(tt); tt = null; sec = 1500; return; }
  if (m) {
    clearInterval(tt); tt = null; sec = m * 60;
    fm(); $('#tb').textContent = 'Iniciar';
    return;
  }
  if (tt) { clearInterval(tt); tt = null; $('#tb').textContent = 'Iniciar'; return; }

  $('#tb').textContent = 'Pausar';
  tt = setInterval(() => {
    sec--;
    fm();
    if (sec <= 0) {
      clearInterval(tt); tt = null;
      toast('Sessão concluída! +25 XP');
      draw();
    }
  }, 1000);
}

/* ---------- Chart ---------- */

function chart() {
  const data = D.chart || {};
  const p    = data.values || [];
  if (!p.length) return empty('Sem dados de evolução ainda.');

  const max  = Math.max(...p, 10);
  const step = 260 / Math.max(p.length - 1, 1);
  const pts  = p.map((v, i) => `${15 + i * step},${100 - (v / max) * 90}`).join(' ');
  const dots = p.map((v, i) =>
    `<circle cx="${15 + i * step}" cy="${100 - (v / max) * 90}" r="4" fill="#5b4bf0"/>`
  ).join('');

  return `<svg viewBox="0 0 300 110" style="width:100%">
    <polyline fill="none" stroke="#5b4bf0" stroke-width="3" points="${pts}"/>
    ${dots}
  </svg>`;
}

/* =========================================================
 * VIEWS
 * ========================================================= */

const VW = {
  /* ============================================================
   * STUDENT
   * ============================================================ */
  student: {
    home() {
      const me    = D.me       || {};
      const pend  = mine().filter(a => ['Pendente', 'Atrasada'].includes(stt(a)));
      const fb    = (D.subs    || []).filter(s => s.n === me.name && s.st === 'corrigida');
      const sched = D.schedule || [];
      const plant = D.plantao  || {};
      const stats = D.stats    || {};

      const today = sched.length
        ? sched.map(x => `<div class="row"><b style="width:50px">${x.time}</b><div class="gr">${x.title}</div></div>`).join('')
        : empty('Nenhum compromisso hoje.');

      return `<div class="grid g4">
          ${stat('📝', '#eeecff', pend.length, 'Pendentes')}
          ${stat('📅', '#fdecc8', stats.examsWeek ?? 0, 'Provas na semana')}
          ${stat('💬', '#d9f5e6', plant.open ? 'Aberto' : (plant.nextAt || '—'), 'Plantão de ' + (plant.teacher || '—'))}
          ${stat('✅', '#dff3ff', stats.onTimePct ? stats.onTimePct + '%' : '—', 'Entregas no prazo')}
        </div>
        <div class="grid g2" style="margin-top:14px">
          <div>
            <div class="card"><h3>Meu dia</h3>${today}</div>
            <div class="card" style="margin-top:14px">
              <h3>Atividades pendentes <span class="btn sm gh" onclick="go('atv')">Ver todas</span></h3>
              ${pend.length ? pend.map(actRow).join('') : empty('Tudo em dia! 🎉')}
            </div>
          </div>
          <div>
            <div class="card"><h3>Salas</h3>
              ${C.map((c, i) => `<div class="row click" onclick="go('sala',${i})">
                <div class="av" style="background:${c[2]};color:#fff">${c[1][0]}</div>
                <div class="gr">${c[0]}<small>${c[3]}</small></div>
              </div>`).join('')}
            </div>
            <div class="card" style="margin-top:14px">
              <h3>Feedbacks recentes</h3>
              ${fb.length
                ? fb.map(s => `<div class="row click" onclick="go('atvd',${s.a})">
                    <div class="gr"><b>${(D.acts.find(a => a.id == s.a) || {}).t || 'Atividade'}</b>
                    <small>Nota ${s.g}/10 — ver feedback</small></div>
                  </div>`).join('')
                : empty('Sem feedbacks.')}
            </div>
          </div>
        </div>`;
    },

    salas() {
      return `<div class="grid g3">${C.map((c, i) =>
        `<div class="course" onclick="go('sala',${i})">
          <div class="h" style="background:${c[2]}"><small>${c[1]}</small><b>${c[0]}</b></div>
          <div class="f">${c[3]}</div>
        </div>`
      ).join('')}</div>`;
    },

    sala() {
      const c = C[S.p];
      if (!c) return empty('Sala não encontrada.');

      const T   = ['Mural', 'Atividades', 'Materiais', 'Notas', 'Pessoas', 'Discussões'];
      const me  = D.me || {};
      const acts = mine().filter(x => x.s === c[0]);
      const subs = (D.subs || []).filter(s =>
        s.n === me.name &&
        s.st === 'corrigida' &&
        (D.acts.find(a => a.id == s.a) || {}).s === c[0]
      );
      const mats   = (D.materials || []).filter(x => x.subject === c[0]);
      const people = (D.stu || []).filter(s => s[1] === me.turma);

      let b = '';
      if (S.tab === 'Mural') {
        const feed = (D.posts || []).filter(p => p.sc === c[0] || p.sala === c[0]);
        b = feed.length
          ? feed.map(p => `<div class="row"><div class="gr"><b>${p.n || p.u}</b><small>${p.tx}</small></div></div>`).join('')
          : empty('Nenhum aviso publicado.');
      }
      if (S.tab === 'Atividades') {
        b = acts.length ? acts.map(actRow).join('') : empty('Nenhuma atividade nesta sala ainda.');
      }
      if (S.tab === 'Materiais') {
        b = mats.length
          ? mats.map(x => `<div class="row"><div class="gr">${x.title}<small>${x.kind}</small></div>
              <span class="btn sm" onclick="toast('Abrindo…')">Abrir</span></div>`).join('')
          : empty('Sem materiais.');
      }
      if (S.tab === 'Notas') {
        b = subs.length
          ? subs.map(s => `<div class="row">
              <div class="gr">${(D.acts.find(a => a.id == s.a) || {}).t}<small>${s.fb || ''}</small></div>
              ${chip('ok', s.g + '/10')}
            </div>`).join('')
          : empty('Sem notas lançadas.');
      }
      if (S.tab === 'Pessoas') {
        b = `<div class="row"><div class="av">${(c[3] || '?')[0]}</div>
              <div class="gr">${c[3] || '—'}<small>Professor(a)</small></div></div>`
          + people.map(s => `<div class="row"><div class="av">${s[0][0]}</div>
              <div class="gr">${s[0]}<small>Estudante · ${s[1]}</small></div></div>`).join('');
        if (!people.length && !c[3]) b = empty('Sem pessoas vinculadas.');
      }
      if (S.tab === 'Discussões') {
        b = `<span class="btn sm" onclick="go('connect')">Abrir no Connect</span>`;
      }

      return `<span class="btn sm gh" onclick="go('salas')">← Salas</span>
        <div class="card" style="margin-top:10px">
          <div style="background:${c[2]};color:#fff;border-radius:12px;padding:18px;margin-bottom:12px">
            <small>${c[1]}</small><h2 style="margin:0">${c[0]}</h2>${c[3]}
          </div>
          ${tabs(T)}${b}
        </div>`;
    },

    atv() {
      const T = ['Todas', 'Pendente', 'Entregue', 'Corrigida', 'Atrasada'];
      const l = mine().filter(a => S.f1 === 'Todas' || stt(a) === S.f1);

      return `<div class="chk" style="margin-bottom:12px">
        ${T.map(t =>
          `<span class="btn sm ${S.f1 === t ? '' : 'gh'}" onclick="S.f1='${t}';draw()">${t}</span>`
        ).join('')}
      </div>
      <div class="card">${l.length ? l.map(actRow).join('') : empty('Nenhuma atividade nesta situação.')}</div>`;
    },

    atvd() {
      const a = (D.acts || []).find(x => x.id == S.p);
      if (!a) return empty('Atividade não encontrada.');

      const s  = sub(a);
      const st = stt(a);

      return `<span class="btn sm gh" onclick="go('atv')">← Atividades</span>
        <div class="grid g2" style="margin-top:10px">
          <div class="card">
            <h3>${a.t} ${chip(CC[st], st)}</h3>
            <p class="sub">${a.s} · ${a.ty} · entrega ${a.due} · ${a.pts} pontos</p>
            <p>${a.d || ''}</p>
            <div class="row"><div>📎</div><div class="gr">enunciado_${a.id}.pdf<small>Anexo do professor</small></div>
              <span class="btn sm gh" onclick="toast('Download simulado')">Baixar</span></div>
            ${s
              ? `<h3 style="margin-top:16px">Sua entrega</h3>
                 <div class="card" style="background:var(--bg)">${s.tx}</div>
                 ${s.st === 'corrigida'
                   ? `<div class="card" style="margin-top:12px;border-color:#9fe0bd">
                       <h3>Feedback do professor ${chip('ok', s.g + '/' + a.pts)}</h3>${s.fb}</div>`
                   : `<p class="sub">Aguardando correção do professor.</p>`}`
              : `<label class="l">Sua resposta</label>
                 <textarea class="fi" id="rs" rows="5" placeholder="Digite sua resposta…">${S.drafts[a.id] || ''}</textarea>
                 <div style="margin:10px 0">
                   <span class="btn gh sm" onclick="S.drafts[${a.id}]=$('#rs').value;S.att=!S.att;draw()">${S.att ? '✓ resposta.pdf anexado' : '📎 Anexar arquivo'}</span>
                 </div>
                 <span class="btn" onclick="ask(${a.id})">Enviar atividade</span>`}
          </div>
          <div class="card">
            <h3>Histórico de submissões</h3>
            ${s && s.h && s.h.length
              ? s.h.map(h => `<div class="row"><div class="gr">${h}</div></div>`).join('')
              : empty('Nenhuma submissão.')}
          </div>
        </div>`;
    },

    connect,

    agenda,

    lib,

    id: idv,

    perfil,

    com() {
      const rooms = D.studyRooms || [];
      return `<div class="grid g2">
        <div class="card">
          <h3>Salas de estudo <span class="btn sm lm" onclick="toast('Sala criada')">+ Criar</span></h3>
          ${rooms.length
            ? rooms.map(x => `<div class="row">
                <div class="gr"><b>${x.name}</b><small>${x.info || ''}</small></div>
                ${chip(x.status === 'Ativa' ? 'ok' : 'pr', x.status)}
                <span class="btn sm" onclick="toast('Entrando…')">Entrar</span>
              </div>`).join('')
            : empty('Nenhuma sala ativa.')}
          <p class="sub">Grupos moderados pela escola.</p>
        </div>
        <div class="card">
          <h3>Foco · Pomodoro</h3>
          <div class="timer" id="tm">25:00</div>
          <div style="display:flex;gap:8px;justify-content:center">
            <span class="btn" id="tb" onclick="tmr()">Iniciar</span>
            <span class="btn gh" onclick="tmr(5)">5 min</span>
            <span class="btn gh" onclick="tmr(25)">25 min</span>
          </div>
        </div>
      </div>`;
    },

    prog() {
      const goals  = D.goals     || [];
      const subs   = D.bySubject || [];
      const chartD = D.chart     || {};
      const avg    = chartD.values && chartD.values.length
        ? (chartD.values.reduce((a, b) => a + b, 0) / chartD.values.length).toFixed(1)
        : '—';
      const delta  = chartD.values && chartD.values.length > 1
        ? (chartD.values[chartD.values.length - 1] - chartD.values[0]).toFixed(1)
        : '—';

      return `<div class="grid g2">
        <div class="card">
          <h3>Evolução das notas</h3>
          ${chart()}
          <p class="sub">Média atual ${avg}${delta !== '—' ? ' · variação ' + delta + ' pts' : ''}</p>
        </div>
        <div class="card">
          <h3>Metas de estudo</h3>
          ${goals.length
            ? goals.map(m => `<div class="row">
                <div class="gr">${m.label}<div class="bar" style="margin-top:6px"><i style="width:${m.pct}%"></i></div></div>
              </div>`).join('')
            : empty('Nenhuma meta definida.')}
        </div>
      </div>
      <div class="card" style="margin-top:14px">
        <h3>Por disciplina</h3>
        ${subs.length
          ? subs.map(x => `<div class="row">
              <div class="gr">${x.subject}</div>
              <div style="width:50%"><div class="bar"><i style="width:${x.pct}%"></i></div></div>
              <b>${x.grade}</b>
            </div>`).join('')
          : empty('Sem dados por disciplina.')}
      </div>`;
    },
  },

  /* ============================================================
   * TEACHER
   * ============================================================ */
  teacher: {
    home() {
      const pend  = (D.subs || []).filter(s => s.st === 'entregue').length;
      const stats = D.stats || {};

      return `<div class="grid g4">
          ${stat('🏫', '#eeecff', stats.classes     ?? (D.turmas || []).length, 'Turmas')}
          ${stat('🎓', '#dff3ff', stats.students    ?? (D.stu    || []).length, 'Estudantes')}
          ${stat('📥', '#fdecc8', pend, 'Para corrigir')}
          ${stat('❓', '#d9f5e6', (D.q || []).filter(q => !q.r).length, 'Dúvidas na fila')}
        </div>
        <div class="card" style="margin-top:14px">
          <h3>Ações rápidas</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <span class="btn" onclick="go('criar')">Criar atividade</span>
            <span class="btn gh" onclick="go('corr')">Corrigir entregas</span>
            <span class="btn gh" onclick="go('connect')">Responder dúvidas</span>
          </div>
        </div>
        <div class="card" style="margin-top:14px">
          <h3>Entregas recentes</h3>
          ${(D.subs || []).length
            ? D.subs.slice().reverse().map(s => `<div class="row click" onclick="S.sel=${s.id};go('corr')">
                <div class="av">${s.n[0]}</div>
                <div class="gr">${s.n}<small>${(D.acts.find(a => a.id == s.a) || {}).t || ''} · ${s.c || ''}</small></div>
                ${chip(s.st === 'corrigida' ? 'ok' : 'wn', s.st)}
              </div>`).join('')
            : empty('Nenhuma entrega recebida.')}
        </div>`;
    },

    salas() {
      const turmas = D.turmas || [];
      return `<div class="grid g3">
        ${turmas.length
          ? turmas.map(t => `<div class="card">
              <h3>${t.name}</h3>
              <p class="sub">${t.students ?? (D.stu || []).filter(s => s[1] === t.name).length} estudantes</p>
              <div class="bar"><i style="width:${t.participation ?? 0}%"></i></div>
              <p class="sub">Participação da turma</p>
              <span class="btn sm gh" onclick="toast('Aviso publicado em ${t.name}')">Publicar aviso</span>
              <span class="btn sm gh" onclick="go('criar')">Atividade</span>
            </div>`).join('')
          : empty('Nenhuma turma cadastrada.')}
      </div>`;
    },

    criar() {
      const d = S.drafts.n || {};
      return `<div class="grid g2">
        <div class="card">
          <h3>Nova atividade</h3>
          <label class="l">Duplicar anterior</label>
          <select class="fi" onchange="dup(this.value)">
            <option value="">— selecionar —</option>
            ${(D.acts || []).map(a => `<option value="${a.id}">${a.t}</option>`).join('')}
          </select>
          <label class="l">Título</label>
          <input class="fi" id="t" value="${d.t || ''}">
          <label class="l">Descrição e instruções</label>
          <textarea class="fi" id="ds" rows="3">${d.d || ''}</textarea>
          <div class="grid g11">
            <div><label class="l">Tipo</label>
              <select class="fi" id="ty">
                <option>Exercícios</option>
                <option>Redação</option>
                <option>Prova</option>
                <option>Projeto</option>
              </select></div>
            <div><label class="l">Pontuação</label>
              <input class="fi" id="pt" type="number" value="${d.pts || 10}"></div>
            <div><label class="l">Publicação</label>
              <input class="fi" id="pb" type="date"></div>
            <div><label class="l">Prazo</label>
              <input class="fi" id="du" type="date"></div>
          </div>
          <label class="l">Anexo</label>
          <span class="btn sm gh" onclick="toast('enunciado.pdf anexado')">📎 Anexar arquivo</span>
          <label class="l">Turmas</label>
          <div class="chk">
            ${(D.turmas || []).map(t =>
              `<label><input type="checkbox" name="tm" value="${t.name}">${t.name}</label>`
            ).join('') || '—'}
          </div>
          <br>
          <span class="btn gh" onclick="prev()">Pré-visualizar</span>
          <span class="btn" onclick="pub()">Publicar</span>
        </div>
        <div class="card">
          <h3>Publicadas</h3>
          ${(D.acts || []).length
            ? D.acts.map(a => `<div class="row">
                <div class="gr">${a.t}<small>${(a.cl || []).join(', ')} · ${a.due}</small></div>
              </div>`).join('')
            : empty('Nenhuma atividade publicada.')}
        </div>
      </div>`;
    },

    corr() {
      const l = (D.subs || []).filter(s =>
        (S.f1 === 'Todas' || s.c === S.f1) &&
        (S.f2 === 'Todas' || s.st === S.f2)
      );
      const x       = (D.subs || []).find(s => s.id == S.sel);
      const turmas  = ['Todas', ...((D.turmas || []).map(t => t.name))];

      return `<div class="grid g2">
        <div class="card">
          <h3>Entregas</h3>
          <div style="display:flex;gap:8px;margin-bottom:10px">
            <select class="sel" onchange="S.f1=this.value;draw()">
              ${turmas.map(o => `<option ${o === S.f1 ? 'selected' : ''}>${o}</option>`).join('')}
            </select>
            <select class="sel" onchange="S.f2=this.value;draw()">
              ${['Todas', 'entregue', 'corrigida'].map(o =>
                `<option ${o === S.f2 ? 'selected' : ''}>${o}</option>`
              ).join('')}
            </select>
          </div>
          ${l.length
            ? l.map(s => `<div class="row click" onclick="S.sel=${s.id};draw()">
                <div class="av">${s.n[0]}</div>
                <div class="gr">${s.n}<small>${(D.acts.find(a => a.id == s.a) || {}).t || ''} · ${s.c || ''}</small></div>
                ${chip(s.st === 'corrigida' ? 'ok' : 'wn', s.st)}
              </div>`).join('')
            : empty('Nenhuma entrega com esses filtros.')}
        </div>
        <div class="card">
          ${x
            ? `<h3>${x.n} ${chip(x.st === 'corrigida' ? 'ok' : 'wn', x.st)}</h3>
               <p class="sub">${(D.acts.find(a => a.id == x.a) || {}).t || ''}</p>
               <div class="card" style="background:var(--bg)">${x.tx}</div>
               <div class="row"><div>📎</div>
                 <div class="gr">resposta_${x.n.split(' ')[0].toLowerCase()}.pdf</div>
                 <span class="btn sm gh" onclick="toast('Abrindo arquivo…')">Abrir</span></div>
               ${x.st === 'corrigida'
                 ? `<h3 style="margin-top:12px">Nota ${x.g}/10</h3><p>${x.fb || ''}</p>`
                 : `<h3 style="margin-top:12px">Rubrica</h3>
                    ${[['Correção', 4], ['Raciocínio', 3], ['Apresentação', 3]].map(r =>
                      `<label class="l">${r[0]} (0–${r[1]})</label>
                       <input class="fi rb" type="number" min="0" max="${r[1]}" value="${r[1] - 1}" oninput="tot()">`
                    ).join('')}
                    <b id="tt" style="display:block;margin:10px 0">Total: 7/10</b>
                    <label class="l">Feedback</label>
                    <textarea class="fi" id="fb" rows="3" placeholder="Comentário ao estudante…"></textarea><br>
                    <span class="btn" onclick="ret(${x.id})">Devolver atividade</span>`}`
            : empty('Selecione uma entrega.')}
        </div>
      </div>
      <div class="card" style="margin-top:14px">
        <h3>Histórico de correções</h3>
        ${(D.hist || []).length
          ? D.hist.map(h => `<div class="row"><div class="gr">${h[0]}<small>${h[2]}</small></div>${chip('ok', h[1])}</div>`).join('')
          : empty('Nenhuma correção registrada.')}
      </div>`;
    },

    connect,

    agenda,

    acomp() {
      const diff = D.difficulties || [];
      return `<div class="card scroll">
        <h3>Dificuldades identificadas</h3>
        ${diff.length
          ? diff.map(x => `<div class="row">
              <div class="gr"><b>${x.topic}</b><small>${x.detail || ''}</small></div>
              <div style="width:40%"><div class="bar"><i style="width:${x.pct}%;background:#e8960c"></i></div></div>
              <b>${x.pct}%</b>
            </div>`).join('')
          : empty('Nenhuma dificuldade identificada ainda.')}
        <p class="sub">Indicadores de apoio pedagógico, sem ranking de estudantes.</p>
      </div>`;
    },
  },

  /* ============================================================
   * INSTITUTION
   * ============================================================ */
  inst: {
    home() {
      const s     = D.stats || {};
      const usage = D.usage || [];

      return `<div class="grid g4">
          ${stat('🎓', '#eeecff', s.students   ?? '—', 'Estudantes')}
          ${stat('👩‍🏫', '#dff3ff', s.teachers   ?? '—', 'Professores')}
          ${stat('🏫', '#d9f5e6', s.classes    ?? '—', 'Turmas')}
          ${stat('📝', '#fdecc8', s.activities ?? (D.acts || []).length, 'Atividades publicadas')}
        </div>
        <div class="card" style="margin-top:14px">
          <h3>Uso da plataforma</h3>
          ${usage.length
            ? `<div class="bars">${usage.map(x =>
                `<div style="height:${x.pct * 1.4}px"><span>${x.pct}%</span><em>${x.day}</em></div>`
              ).join('')}</div>`
            : empty('Sem dados de uso.')}
        </div>`;
    },

    pessoas() {
      const q   = (S.lib || '').toLowerCase();
      const stu = (D.stu || []).filter(s => s[0].toLowerCase().includes(q));

      return `<div class="grid g11">
        <div class="card">
          <h3>Estudantes <span class="btn sm lm" onclick="toast('Importação registrada ✅')">Importar CSV</span></h3>
          <input class="fi" placeholder="Buscar por nome…" value="${S.lib || ''}"
            oninput="S.lib=this.value;draw()">
          <table><tr><th>Nome</th><th>Turma</th></tr>
            ${stu.length
              ? stu.map(s => `<tr class="click" onclick="stud(${D.stu.indexOf(s)})">
                  <td>${s[0]}</td><td>${s[1]}</td></tr>`).join('')
              : `<tr><td colspan="2">${empty('Nenhum estudante encontrado.')}</td></tr>`}
          </table>
        </div>
        <div class="card">
          <h3>Professores <span class="btn sm gh" onclick="toast('Convite enviado')">+ Convidar</span></h3>
          <table><tr><th>Nome</th><th>Disciplina</th><th>Turmas</th></tr>
            ${(D.tea || []).length
              ? D.tea.map(t => `<tr><td>${t[0]}</td><td>${t[1]}</td><td>${t[2]}</td></tr>`).join('')
              : `<tr><td colspan="3">${empty('Nenhum professor cadastrado.')}</td></tr>`}
          </table>
        </div>
      </div>`;
    },

    turmas() {
      const turmas = D.turmas || [];
      return `<div class="grid g3">
        ${turmas.length
          ? turmas.map(t => `<div class="card">
              <h3>${t.name} ${chip('pr', t.period || '—')}</h3>
              <p class="sub">${t.coordinator ? 'coordenação: ' + t.coordinator : ''}</p>
              <p>${t.students ?? (D.stu || []).filter(s => s[1] === t.name).length} estudantes</p>
              <span class="btn sm gh" onclick="toast('Turma ${t.name} aberta')">Gerenciar</span>
            </div>`).join('')
          : empty('Nenhuma turma cadastrada.')}
      </div>`;
    },

    entrada,

    resp,

    audit,

    rel() {
      const s    = D.stats         || {};
      const part = D.participation || {};

      return `<div class="grid g4">
          ${stat('📈', '#eeecff', s.weeklyUsage ?? '—', 'Uso semanal')}
          ${stat('📥', '#d9f5e6', s.onTimePct    ?? '—', 'Entregas no prazo')}
          ${stat('📝', '#fdecc8', s.activities   ?? '—', 'Atividades')}
          ${stat('💬', '#dff3ff', s.messages     ?? '—', 'Mensagens/sem.')}
        </div>
        <div class="card" style="margin-top:14px">
          <h3>Participação por turma</h3>
          ${part.length
            ? part.map(x => `<div class="row">
                <div class="gr">${x.turma}</div>
                <div style="width:55%"><div class="bar"><i style="width:${x.pct}%"></i></div></div>
                <b>${x.pct}%</b>
              </div>`).join('')
            : empty('Sem dados de participação.')}
          <p class="sub">Relatórios agregados por turma. Dados individuais não são comparados.</p>
        </div>`;
    },
  },

  /* ============================================================
   * ADMIN
   * ============================================================ */
  admin: {
    home() {
      const s     = D.stats || {};
      const plans = { Pro: 0, Básico: 0, Trial: 0 };
      (D.ins || []).forEach(i => {
        if (plans[i[1]] != null) plans[i[1]]++;
      });

      return `<div class="grid g4">
          ${stat('🏢', '#eeecff', (D.ins || []).length, 'Instituições')}
          ${stat('🎓', '#dff3ff', s.students ?? '—', 'Estudantes')}
          ${stat('✅', '#d9f5e6', (D.ins || []).filter(i => i[2] === 'Ativa').length, 'Ativas')}
          ${stat('🛟', '#fdecc8', (D.tickets || []).filter(t => t.status !== 'Resolvido').length, 'Chamados abertos')}
        </div>
        <div class="card" style="margin-top:14px">
          <h3>Planos</h3>
          ${Object.entries(plans).map(([p, n]) =>
            `<div class="row"><div class="gr">${p}</div><b>${n}</b></div>`
          ).join('')}
        </div>`;
    },

    insts() {
      return `<div class="card"><h3>Instituições cadastradas</h3>
        <div class="scroll"><table>
          <tr><th>Nome</th><th>Plano</th><th>Situação</th><th>Alunos</th></tr>
          ${(D.ins || []).length
            ? D.ins.map((i, k) => `<tr class="click" onclick="inst(${k})">
                <td><b>${i[0]}</b></td>
                <td>${chip('pr', i[1])}</td>
                <td>${chip(i[2] === 'Ativa' ? 'ok' : i[2] === 'Suspensa' ? 'er' : 'wn', i[2])}</td>
                <td>${i[3]}</td>
              </tr>`).join('')
            : `<tr><td colspan="4">${empty('Nenhuma instituição cadastrada.')}</td></tr>`}
        </table></div>
      </div>`;
    },

    novo() {
      return `<div class="card" style="max-width:560px">
        <h3>Cadastrar instituição</h3>
        <label class="l">Nome</label><input class="fi" id="n1">
        <label class="l">Rede / cidade</label><input class="fi" id="n2">
        <label class="l">Plano</label>
        <select class="fi" id="n3"><option>Trial</option><option>Básico</option><option>Pro</option></select>
        <label class="l">E-mail do administrador</label><input class="fi" id="n4" type="email"><br><br>
        <span class="btn" onclick="newI()">Cadastrar</span>
      </div>`;
    },

    sup() {
      const tickets = D.tickets || [];
      return `<div class="card"><h3>Chamados</h3>
        ${tickets.length
          ? tickets.map(c => `<div class="row click" onclick="toast('Chamado aberto')">
              <div class="gr"><b>${c.title}</b><small>${c.origin || ''}</small></div>
              ${chip(c.tone || 'wn', c.status)}
            </div>`).join('')
          : empty('Nenhum chamado aberto.')}
      </div>`;
    },

    cfg() {
      const settings = D.settings || [];
      return `<div class="card"><h3>Configurações globais</h3>
        ${settings.length
          ? settings.map(c => `<div class="row">
              <div class="gr">${c.label}</div>
              ${chip(c.active ? 'ok' : 'er', c.value || (c.active ? 'Ativo' : 'Inativo'))}
              <span class="btn sm gh" onclick="toast('Configuração salva')">Editar</span>
            </div>`).join('')
          : empty('Nenhuma configuração definida.')}
      </div>`;
    },
  },
};