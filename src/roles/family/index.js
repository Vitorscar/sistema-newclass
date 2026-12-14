/* =========================================================
   Family role — filhos vêm de D.wards / D.gd, não hardcoded.
   ========================================================= */

const _wards = () => {
  if (D.wards && D.wards.length) return D.wards;
  const me = (D.me && (D.me.name || D.me.nick)) || '';
  return (D.gd || [])
    .filter(g => g[0] === me)
    .map(g => {
      const s = (D.stu || []).find(x => x[0] === g[1]);
      return [g[1], s ? s[1] : ''];
    });
};

const _ward = i => _wards()[i] || null;

/* Home */
const fh = VW.family.home;
VW.family.home = () => {
  const K = _wards();
  const k = S.kid || 0;
  const child = K[k];

  if (!child) return empty('Nenhum estudante vinculado.');

  return `<div class="chk" style="margin-bottom:12px">
    ${K.map((x, i) => `<span class="btn sm ${k==i?'':'gh'}"
      onclick="S.kid=${i};draw()">${x[0]}</span>`).join('')}
  </div>` + (fh ? fh() : '');
};

/* Estudantes vinculados */
VW.family.est = () => {
  const K = _wards();
  const inst = (D.institution && (D.institution.short || D.institution.name)) || '';
  return `<div class="grid g3">
    ${K.length
      ? K.map((x, i) => `<div class="card">
          <h3>${x[0]} ${chip('ok','Vinculado')}</h3>
          <p class="sub">${x[1] || '—'}${inst ? ' · ' + inst : ''}</p>
          <span class="btn sm ${(S.kid||0)==i?'':'gh'}"
            onclick="S.kid=${i};go('home')">
            ${(S.kid||0)==i?'Selecionado':'Acompanhar'}
          </span>
        </div>`).join('')
      : empty('Nenhum estudante vinculado.')}
  </div>
  <p class="sub">Vínculos validados pela escola.</p>`;
};

/* Perfil do responsável */
VW.family.perfil = TB([
  ['Perfil', () => {
    const me   = D.me || {};
    const inst = (D.institution && (D.institution.short || D.institution.name)) || '';
    const nKids = _wards().length;
    return `<div class="card">
      <h3>${me.name || me.nick || ''}</h3>
      <p class="sub">Responsável por ${nKids} estudante${nKids==1?'':'s'}${inst?' · '+inst:''}</p>
    </div>`;
  }],
  ['Notificações', notifs],
  ['Preferências', pref],
]);