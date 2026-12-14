/* =========================================================
   Aulas ao vivo — sem sessões seed, sem "Prof. Carlos Lima".
   ========================================================= */
D.liveSessions = D.liveSessions || [];

const _me2      = () => D.me || {};
const _meName2  = () => _me2().name || _me2().nick || '';
const _meTurma2 = () => _me2().turma || '';

const _turmas = () =>
  (D.turmas && D.turmas.length
    ? D.turmas.map(t => t.name)
    : (D.classes || []).map(c => c[0]));

function liveDate(x){
  if (!x) return 'Data a definir';
  const [y,m,d] = x.split('-');
  return `${d}/${m}/${y}`;
}

function livePanel(role, room){
  const all  = D.liveSessions || [];
  const mine = _meTurma2();
  const list = role == 'teacher'
    ? all.filter(x => !room || x.className == room)
    : role == 'student'
      ? all.filter(x => x.className === mine)
      : all;

  const isTeacher = role == 'teacher';

  return `${role == 'inst'
    ? `<div class="grid g4">
        ${stat('🎥','#eeecff', all.length, 'Aulas cadastradas')}
        ${stat('🟢','#d9f5e6', all.filter(x => x.status == 'Ao vivo').length, 'Ao vivo')}
        ${stat('📅','#dff3ff', all.filter(x => x.status == 'Agendada').length, 'Agendadas')}
        ${stat('🏫','#fdecc8', new Set(all.map(x => x.className)).size, 'Turmas')}
      </div>` : ''}

    <div class="live-note">${
      role == 'student'
        ? 'Acesse as aulas associadas à sua turma. O botão de entrada mostra a sala de espera; a transmissão ao vivo precisa ser conectada a um provedor de videoconferência.'
        : role == 'teacher'
          ? 'Agende e acompanhe encontros da turma. A transmissão ainda não está conectada a um provedor externo.'
          : 'Visão institucional das sessões cadastradas. O protótipo usa dados locais e não monitora transmissões reais.'
    }</div>

    ${isTeacher
      ? `<div style="display:flex;justify-content:flex-end;margin:10px 0">
          <span class="btn" onclick="liveCreate('${room || mine || ''}')">＋ Agendar aula ao vivo</span>
        </div>`
      : ''}

    ${list.length
      ? list.map(x => `<div class="live-card">
          <div class="live-head">
            <div>
              <b>${x.title}</b>
              <div class="sub">${x.subject} · ${x.className} · ${x.teacher || ''}</div>
              <div class="sub">${liveDate(x.date)} às ${x.time} · ${x.duration} min</div>
            </div>
            <span class="live-state ${x.status=='Ao vivo'?'live':x.status=='Agendada'?'sched':''}">
              ${x.status == 'Ao vivo' ? '● ' : ''}${x.status}
            </span>
          </div>
          ${role == 'inst'
            ? `<div class="sub" style="margin-top:8px">Participantes registrados: ${x.participants || 0}</div>`
            : ''}
          <div class="live-actions">
            ${role == 'student'
              ? `<span class="btn sm ${x.status=='Encerrada'?'gh':''}" onclick="liveJoin('${x.id}')">
                  ${x.status == 'Encerrada' ? 'Aula encerrada'
                    : x.status == 'Ao vivo'  ? 'Entrar na sala de espera'
                    : 'Ver detalhes'}
                </span>
                <span class="btn sm gh" onclick="toast('Lembrete criado para ${x.time}')">🔔 Lembrar-me</span>`
              : ''}
            ${isTeacher
              ? `${x.status == 'Agendada' ? `<span class="btn sm" onclick="liveSet('${x.id}','Ao vivo')">Iniciar sessão</span>` : ''}
                 ${x.status == 'Ao vivo'  ? `<span class="btn sm er" onclick="liveSet('${x.id}','Encerrada')">Encerrar sessão</span>` : ''}
                 <span class="btn sm gh" onclick="liveInfo('${x.id}')">Gerenciar</span>`
              : ''}
          </div>
        </div>`).join('')
      : empty(role == 'student'
          ? 'Nenhuma aula ao vivo agendada para sua turma.'
          : 'Nenhuma aula ao vivo cadastrada.')}`;
}

function liveJoin(id){
  const x = D.liveSessions.find(v => v.id == id);
  if (!x) return;
  modal(`<h3>${x.status == 'Ao vivo' ? 'Sala de espera' : 'Detalhes da aula'}</h3>
    <p><b>${x.title}</b></p>
    <p class="sub">${x.subject} · ${x.className}<br>${liveDate(x.date)} às ${x.time} · ${x.duration} min</p>
    <div class="alert">Esta demonstração não está conectada a um serviço de videoconferência. Nenhum áudio ou vídeo será iniciado.</div>
    <span class="btn" onclick="cm();toast('Lembrete salvo nesta sessão de demonstração')">${x.status == 'Ao vivo' ? 'Continuar' : 'Confirmar lembrete'}</span>
    <span class="btn gh" onclick="cm()">Fechar</span>`);
}

function liveCreate(room){
  const subjects = D.subjects || [];
  const turmas   = _turmas();
  modal(`<h3>Agendar aula ao vivo</h3>
    <label class="l">Título</label>
    <input class="fi" id="lvtitle" placeholder="Ex.: Revisão para a prova">
    <label class="l">Disciplina</label>
    <select class="fi" id="lvsubject">
      ${subjects.length
        ? subjects.map(s => `<option>${s}</option>`).join('')
        : '<option value="">—</option>'}
    </select>
    <label class="l">Turma</label>
    <select class="fi" id="lvclass">
      ${turmas.length
        ? turmas.map(t => `<option ${t==room?'selected':''}>${t}</option>`).join('')
        : '<option value="">—</option>'}
    </select>
    <div class="grid g11">
      <div><label class="l">Data</label><input class="fi" id="lvdate" type="date"></div>
      <div><label class="l">Horário</label><input class="fi" id="lvtime" type="time" value="14:00"></div>
    </div>
    <label class="l">Duração (minutos)</label>
    <input class="fi" id="lvduration" type="number" min="10" max="180" value="45">
    <p class="live-note">Agendamento local de demonstração. O link de videoconferência só poderá ser criado após configurar uma integração.</p>
    <span class="btn" onclick="liveSave()">Salvar agendamento</span>
    <span class="btn gh" onclick="cm()">Cancelar</span>`);
}

function liveSave(){
  const title = $('#lvtitle').value.trim();
  const date  = $('#lvdate').value;
  const time  = $('#lvtime').value;
  if (!title || !date || !time) return toast('Preencha título, data e horário');

  D.liveSessions.unshift({
    id: 'lv' + Date.now(),
    title,
    subject: $('#lvsubject').value,
    className: $('#lvclass').value,
    teacher: _meName2(),      // ← nome do professor logado, não fixo
    date, time,
    duration: Math.max(10, Math.min(180, +$('#lvduration').value || 45)),
    status: 'Agendada',
    participants: 0,
  });
  cm();
  toast('Agendamento incluído ✅');
  draw();
}

function liveSet(id, status){
  const x = D.liveSessions.find(v => v.id == id);
  if (!x) return;
  x.status = status;
  toast(status == 'Ao vivo' ? 'Sessão marcada como ao vivo (sem transmissão conectada)' : 'Sessão encerrada');
  draw();
}

function liveInfo(id){
  const x = D.liveSessions.find(v => v.id == id);
  if (!x) return;
  modal(`<h3>Gerenciar aula</h3>
    <p><b>${x.title}</b></p>
    <p class="sub">${x.subject} · ${x.className} · ${liveDate(x.date)} às ${x.time}</p>
    <p>Status: ${chip(x.status == 'Ao vivo' ? 'er' : x.status == 'Agendada' ? 'pr' : 'mu', x.status)}</p>
    <div class="live-note">Integração de vídeo pendente. Dados desta tela são locais e temporários.</div>
    <span class="btn gh" onclick="cm()">Fechar</span>`);
}

VW.student.learn = TB([
  ['Visão geral', learnOv],
  ['Minhas salas', () => VW.student.salas()],
  ['Atividades',  () => VW.student.atv()],
  ['Materiais',   lib],
  ['Aulas ao vivo', () => livePanel('student')],
  ['Desempenho',  () => VW.student.prog()],
]);
VW.inst.live = () => livePanel('inst');
R.inst.m.push(['live','🎥','Aulas ao vivo']);