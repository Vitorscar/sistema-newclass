/* =========================================================
   Family initial — view inicial do responsável.
   Usa _wards() / _ward(k) do arquivo anterior.
   ========================================================= */

const _fWard = () => _ward(S.kid || 0);

VW.family = Object.assign(VW.family || {}, {
  home(){
    const w = _fWard();
    if (!w) return empty('Nenhum estudante vinculado.');
    const childName = w[0];
    const childClass = w[1] || '';

    const as = mine();
    const en = (D.entries || []).find(e => e[0] === childName && vOk(e));
    const inst = (D.institution && (D.institution.short || D.institution.name)) || '';

    return `<div class="card" style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
      <div class="av" style="width:56px;height:56px;font-size:22px">${ini(childName)}</div>
      <div style="flex:1">
        <b style="font-size:17px">${childName}</b> ${chip('ok','Vinculado')}<br>
        <span class="sub">${childClass}${inst ? ' · ' + inst : ''}</span>
      </div>
      <div>
        <span class="sub">Último registro de entrada</span><br>
        <b>${en ? 'Hoje, ' + en[2] : '—'}</b>
        ${en ? chip('ok','Registrado') : ''}
      </div>
    </div>

    <div class="grid g4" style="margin-top:14px">
      ${stat('✅','#d9f5e6', as.filter(a => sub(a, childName)).length, 'Atividades entregues')}
      ${stat('⏳','#fdecc8', as.filter(a => !sub(a, childName)).length, 'Pendentes')}
      ${stat('📅','#eeecff', (D.stats && D.stats.nextExam) || '—', 'Próxima avaliação')}
      ${stat('📈','#dff3ff', (D.stats && D.stats.avg) || '—', 'Média atual')}
    </div>

    <div class="grid g11" style="margin-top:14px">
      <div class="card"><h3>Atividades</h3>
        ${as.length
          ? as.slice(0, 4).map(a => {
              const s = stt(a);
              return `<div class="row">
                <div class="gr"><b>${a.t}</b><small>${a.s} · ${a.due}</small></div>
                ${chip(CC[s], s)}
              </div>`;
            }).join('')
          : empty('Nenhuma atividade.')}
      </div>
      <div class="card"><h3>Comunicados</h3>
        ${(D.com || []).length
          ? D.com.map(c => `<div class="row">
              <div class="gr"><b>${c[0]}</b><small>${c[1]}</small></div>
            </div>`).join('')
          : empty('Nenhum comunicado.')}
      </div>
    </div>`;
  },

  atv(){
    const w = _fWard();
    if (!w) return empty('Nenhum estudante vinculado.');
    return `<div class="card"><h3>Atividades de ${w[0]}</h3>
      ${mine().map(a => {
        const s = stt(a);
        return `<div class="row">
          <div class="gr"><b>${a.t}</b>
          <small>${a.s} · entrega ${a.due} · ${a.pts} pts</small></div>
          ${chip(CC[s], s)}
        </div>`;
      }).join('') || empty('Nenhuma atividade.')}
      <p class="sub" style="font-size:11px">Somente leitura. O responsável não envia atividades pelo estudante.</p>
    </div>`;
  },

  entrada(){
    const w = _fWard();
    if (!w) return empty('Nenhum estudante vinculado.');
    const l = (D.entries || []).filter(e => e[0] === w[0] && vOk(e));
    return `<div class="card">
      <h3>Registros de entrada ${chip('ok','Habilitado pela escola')}</h3>
      ${tbl(['Data','Hora','Local'], l.map(e => ['Hoje', e[2], e[3]]))}
      <p class="sub" style="font-size:11px">Não substitui o registro oficial de frequência.</p>
    </div>`;
  },
});