/* =========================================================
   Teacher data — sem ST hardcoded, sem 'Ana Souza'.
   ========================================================= */

/* ST pode continuar sendo referenciado em algum lugar,
   mas agora é derivado de D.stu (Supabase). */
const ST = {};
(D.stu || []).forEach(s => {
  const turma = s[1] || '';
  (ST[turma] = ST[turma] || []).push(s[0]);
});

/* Defaults de UI do professor */
Object.assign(S, {
  am: 'Deslizar',
  dcc: (D.me && D.me.turma) || (D.turmas && D.turmas[0] && D.turmas[0].name) || '',
  as: '',                        // aluno selecionado — começa vazio
});

/* Helper: aluno corrente (se houver) */
const _curStudent = () => {
  if (!S.as) return null;
  return (D.stu || []).find(s => s[0] === S.as) || null;
};

/* Helper: classe corrente de correção */
const _curClass = () =>
  S.dcc || (D.turmas && D.turmas[0] && D.turmas[0].name) || '';