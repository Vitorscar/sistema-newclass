/* =========================================================
   Instituição — Controle de entrada · Responsáveis · Auditoria
   100% Supabase (via D). Nenhum nome de pessoa fixo.
   ---------------------------------------------------------
   CONTRATO:
   D.entries  [ [nome, turma, hora, terminal, resultado], ... ]
              resultado ∈ 'Válido' | 'Manual' | 'Expirado' | 'Reutilizado'
   D.stu      [ [nome, turma, matrícula], ... ]
   D.gd       [ [responsável, estudante, relação, vínculo], ... ]
              vínculo ∈ 'Validado' | 'Pendente'
   D.audit    [ [quando, quem, ação], ... ]
   D.terminal { name }   (opcional)
   ========================================================= */

/* Defaults defensivos */
D.entries = D.entries || [];
D.stu     = D.stu     || [];
D.gd      = D.gd      || [];
D.audit   = D.audit   || [];

/* Nome do terminal vem da config; rótulo é UI, não dado */
const _terminal = () =>
  (D.terminal && D.terminal.name) || 'Portaria principal';

/* ---------- Tela principal ---------- */
function entrada(){
  const T = ['Leitura','Histórico','Inválidas'];
  if (!T.includes(S.et)) S.et = 'Leitura';

  const ok  = D.entries.filter(vOk);
  const bad = D.entries.filter(e => !vOk(e));
  const q   = (S.lib || '').toLowerCase();
  const terminal = _terminal();
  let b = '';

  if (S.et == 'Leitura') {
    const results = q
      ? D.stu.filter(s => (s[0] || '').toLowerCase().includes(q))
      : [];

    b = `<div class="grid g11">
      <div class="card">
        <h3>Terminal · ${terminal}</h3>
        <div class="stat" style="margin-bottom:12px">
          <div class="ic" style="background:#d9f5e6">🚪</div>
          <div><b>${ok.length}</b><span>entradas hoje · ${bad.length} tentativas inválidas</span></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <span class="btn" onclick="scan('ok')">📷 Ler QR válido</span>
          <span class="btn gh" onclick="scan('exp')">QR expirado</span>
          <span class="btn gh" onclick="scan('dup')">QR reutilizado</span>
        </div>
        <p class="sub" style="font-size:11px">O registro de entrada não substitui a frequência oficial das aulas.</p>
      </div>
      <div class="card">
        <h3>Consulta manual</h3>
        <input class="fi" placeholder="Buscar estudante sem celular…"
          value="${S.lib || ''}"
          oninput="S.lib=this.value;draw();document.querySelector('.fi').focus()">
        ${results.length
          ? results.map(s =>
              `<div class="row">
                <div class="gr">${s[0]}<small>${s[1] || ''}</small></div>
                <span class="btn sm" onclick="man(${D.stu.indexOf(s)})">Registrar</span>
              </div>`).join('')
          : (q ? '<p class="sub">Nenhum estudante encontrado.</p>'
               : '<p class="sub">Digite um nome para buscar.</p>')}
      </div>
    </div>`;
  }

  if (S.et == 'Histórico') {
    b = `<div class="card">${tbl(
      ['Estudante','Turma','Hora','Terminal','Resultado'],
      ok.length
        ? ok.map(e => [e[0], e[1], e[2], e[3], chip('ok', e[4])])
        : []
    )}</div>`;
  }

  if (S.et == 'Inválidas') {
    b = `<div class="card">${tbl(
      ['Estudante','Hora','Terminal','Motivo'],
      bad.length
        ? bad.map(e => [e[0], e[2], e[3], chip('er', e[4])])
        : []
    )}</div>`;
  }

  return tabs(T, 'et') + b;
}

/* ---------- Leitura de QR ---------- */
function scan(kind){
  const t    = hm();
  const term = _terminal();
  const alreadyEntered = s =>
    D.entries.some(e => e[0] == s[0] && e[1] == s[1] && vOk(e));

  if (kind == 'ok') {
    const s = D.stu.find(x => !alreadyEntered(x));
    if (!s) return toast('Todos os estudantes já registraram entrada');
    D.entries.unshift([s[0], s[1], t, term, 'Válido']);
    lg('Entrada registrada: ' + s[0]);
    toast('✅ ' + s[0] + ' · entrada às ' + t);
  }
  else if (kind == 'exp') {
    /* QR expirado — sem pessoa associada */
    D.entries.unshift(['—', '—', t, term, 'Expirado']);
    toast('❌ QR expirado: leitura recusada');
  }
  else {
    /* QR reutilizado — usa um estudante que JÁ entrou hoje.
       Não fabrica pessoa: se ninguém entrou, registra sem nome. */
    const s = D.stu.find(alreadyEntered);
    D.entries.unshift([
      s ? s[0] : '—',
      s ? s[1] : '—',
      t, term, 'Reutilizado',
    ]);
    toast('⚠️ Código já utilizado: leitura recusada');
  }

  draw();
}

/* ---------- Registro manual ---------- */
function man(i){
  const s = D.stu[i];
  if (!s) return toast('Estudante não encontrado');

  const already = D.entries.some(e =>
    e[0] == s[0] && e[1] == s[1] && vOk(e));
  if (already) return toast('Entrada já registrada hoje');

  D.entries.unshift([s[0], s[1], hm(), 'Consulta manual', 'Manual']);
  lg('Entrada manual: ' + s[0]);
  toast('Entrada manual registrada ✅');
  draw();
}

/* ---------- Responsáveis ---------- */
function resp(){
  return `<div class="card">
    <h3>Responsáveis e vínculos</h3>
    <p class="sub">O responsável só vê o estudante após validação da escola.</p>
    ${tbl(
      ['Responsável','Estudante','Relação','Vínculo',''],
      D.gd.length
        ? D.gd.map((g, i) => [
            g[0], g[1], g[2],
            chip(g[3] == 'Validado' ? 'ok' : 'wn', g[3]),
            `<span class="btn sm ${g[3] == 'Validado' ? 'er' : ''}" onclick="gv(${i})">${
              g[3] == 'Validado' ? 'Revogar' : 'Validar'
            }</span>`,
          ])
        : []
    )}
  </div>`;
}

function gv(i){
  const g = D.gd[i];
  if (!g) return;
  g[3] = g[3] == 'Validado' ? 'Pendente' : 'Validado';
  lg((g[3] == 'Validado' ? 'Vínculo validado: ' : 'Vínculo revogado: ') + g[0]);
  toast('Vínculo atualizado');
  draw();
}

/* ---------- Auditoria ---------- */
function audit(){
  return `<div class="card">
    <h3>Auditoria de operações</h3>
    ${tbl(['Quando','Quem','Ação'], D.audit)}
  </div>`;
}