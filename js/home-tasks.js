/* Card "Tarefa" do Início do aluno.
   Fonte principal: homework estruturado do Performance Report nativo
   publicado mais recente (performance_reports.content: manual_homework,
   homework[] de unidades e writing), com conclusão gravada em
   performance_report_progress.homework_done (visível ao professor).
   Fallback legado: sem relatório nativo com homework, a lição do PDF
   (resources.type='rep') da aula mais recente, com conclusão local.
   Precedência: a fonte da aula mais recente vence; em empate, a nativa —
   nunca duplica a tarefa da mesma aula. Segunda fonte real: palavras
   marcadas como "ainda não uso" (word_of_day_answers.answer='nao_uso').
   Prazo: véspera da próxima aula, derivada de student_next_lesson_days. */
(function () {
  'use strict';

  function doneKey(studentId) { return 'dc-home-tasks-done:' + studentId; }
  function loadDone(studentId) {
    try { return new Set(JSON.parse(localStorage.getItem(doneKey(studentId)) || '[]')); }
    catch (e) { return new Set(); }
  }
  function saveDone(studentId, done) {
    try { localStorage.setItem(doneKey(studentId), JSON.stringify([...done])); } catch (e) {}
  }

  function spToday() {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date());
    const v = Object.fromEntries(parts.map(p => [p.type, p.value]));
    return new Date(Date.UTC(+v.year, +v.month - 1, +v.day));
  }

  function dueLabel(days, en) {
    if (days === 0) return en ? 'For today, before your lesson' : 'Para hoje, antes da sua aula';
    if (!Number.isInteger(days) || days < 1) {
      return en ? 'Before your next lesson' : 'Antes da sua próxima aula';
    }
    const due = spToday();
    due.setUTCDate(due.getUTCDate() + days - 1); // véspera da próxima aula
    const fmt = new Intl.DateTimeFormat(en ? 'en-US' : 'pt-BR', {
      timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long'
    }).format(due);
    return (en ? 'By ' : 'Até ') + fmt;
  }

  function lessonOrigin(lesson, en) {
    if (!lesson || !lesson.lesson_date) return '';
    const [y, m, d] = String(lesson.lesson_date).split('-');
    if (!y || !m || !d) return '';
    return (en ? 'From the lesson on ' : 'Da aula de ') + (en ? m + '/' + d : d + '/' + m);
  }

  async function fetchTasks(profile) {
    const tasks = [];
    let hasLessons = false;
    const { data: lessons, error } = await sb.from('lessons')
      .select('id, title, topic, lesson_date, created_at')
      .eq('student_id', profile.id).is('archived_year', null)
      .order('created_at', { ascending: false })
      .limit(12);
    if (error) throw error;
    hasLessons = !!(lessons && lessons.length);
    let nativeLessonDate = null;
    const nativeTasks = [];
    if (hasLessons) {
      try {
        const { data: nativeReports, error: nativeError } = await sb.from('performance_reports')
          .select('lesson_id, content, published_at')
          .in('lesson_id', lessons.map(l => l.id));
        if (!nativeError && nativeReports && nativeReports.length) {
          const byLesson = new Map(lessons.map(l => [l.id, l]));
          const sorted = nativeReports
            .filter(r => byLesson.has(r.lesson_id))
            .sort((a, b) => {
              const la = byLesson.get(a.lesson_id), lb = byLesson.get(b.lesson_id);
              return String(lb.lesson_date || '').localeCompare(String(la.lesson_date || '')) ||
                String(b.published_at || '').localeCompare(String(a.published_at || ''));
            });
          const report = sorted[0];
          const content = (report && report.content) || {};
          const units = Array.isArray(content.homework) ? content.homework : [];
          const manual = typeof content.manual_homework === 'string' ? content.manual_homework.trim() : '';
          const writing = content.writing && content.writing.prompt ? content.writing : null;
          if (report && (units.length || manual || writing)) {
            const lesson = byLesson.get(report.lesson_id);
            nativeLessonDate = lesson.lesson_date || '';
            const { data: progress } = await sb.from('performance_report_progress')
              .select('reviewed, homework_done')
              .eq('lesson_id', report.lesson_id)
              .maybeSingle();
            if ((units.length || manual) && !(progress && progress.homework_done)) {
              nativeTasks.push({
                id: 'native:' + report.lesson_id, kind: 'native', lesson,
                units, manual, reviewed: !!(progress && progress.reviewed),
                completable: true
              });
            }
            if (writing) {
              const { data: submission, error: subError } = await sb.from('text_submissions')
                .select('id, status')
                .eq('report_lesson_id', report.lesson_id)
                .maybeSingle();
              if (!subError && !submission) {
                nativeTasks.push({
                  id: 'writing:' + report.lesson_id, kind: 'writing', lesson,
                  prompt: writing.prompt, completable: false
                });
              }
            }
          }
        }
      } catch (e) { /* nativo indisponível: cai para o fallback legado */ }
    }
    if (hasLessons) {
      const { data: reports, error: repError } = await sb.from('resources')
        .select('id, lesson_id, created_at')
        .in('lesson_id', lessons.map(l => l.id))
        .eq('type', 'rep')
        .order('created_at', { ascending: false })
        .limit(12);
      if (repError) throw repError;
      if (!reports || !reports.length) tasks.push(...nativeTasks);
      if (reports && reports.length) {
        // Só o relatório mais recente: os anteriores já foram superados.
        // Se o nativo da mesma aula (ou de aula mais recente) já tinha
        // homework concluído, não ressuscita a tarefa pelo PDF.
        const report = reports[0];
        const lesson = lessons.find(l => l.id === report.lesson_id);
        if (nativeLessonDate && lesson && String(lesson.lesson_date || '') <= nativeLessonDate) {
          // Precedência do nativo (mesma aula ou mais recente): sem duplicar pelo PDF.
          tasks.push(...nativeTasks);
        } else {
        tasks.push({
          id: 'rep:' + report.id,
          kind: 'report',
          lesson,
          completable: true
          });
        }
      }
    }
    try {
      const { data: words, error: wordError } = await sb.from('word_of_day_answers')
        .select('day_index')
        .eq('student_id', profile.id)
        .eq('answer', 'nao_uso');
      if (!wordError && words && words.length) {
        tasks.push({ id: 'vocab', kind: 'vocab', count: words.length, completable: false });
      }
    } catch (e) { /* vocabulário é complementar; não derruba o card */ }
    return { tasks, hasLessons };
  }

  function taskHtml(task, days, en) {
    const due = '<div class="home-task-due">' + escapeHtml(dueLabel(days, en)) + '</div>';
    if (task.kind === 'report') {
      const topic = task.lesson && (task.lesson.topic || task.lesson.title);
      const origin = lessonOrigin(task.lesson, en);
      return '<div class="home-task" data-task-id="' + escapeHtml(task.id) + '">' +
        '<label class="home-task-check"><input type="checkbox" data-home-task-done="' + escapeHtml(task.id) + '" aria-label="' +
          (en ? 'Mark homework as done' : 'Marcar lição de casa como feita') + '"></label>' +
        '<div class="home-task-body">' +
          '<strong>' + (en ? 'Do the homework from your performance report' : 'Fazer a lição de casa do relatório de desempenho') + '</strong>' +
          (topic ? '<div class="home-task-meta">' + escapeHtml(topic) + (origin ? ' · ' + escapeHtml(origin) : '') + '</div>'
                 : (origin ? '<div class="home-task-meta">' + escapeHtml(origin) + '</div>' : '')) +
          due +
          '<a class="home-task-action" href="aluno.html">' + (en ? 'Open the report in My lessons' : 'Abrir o relatório em Minhas aulas') + '</a>' +
        '</div></div>';
    }
    if (task.kind === 'native') {
      const origin = lessonOrigin(task.lesson, en);
      const unitsHtml = task.units.length
        ? '<div class="home-task-meta">' + (en ? 'Review the assigned unit' + (task.units.length > 1 ? 's' : '') + ':' : 'Revise a' + (task.units.length > 1 ? 's unidades indicadas' : ' unidade indicada') + ':') + '</div>' +
          task.units.map(u =>
            '<a class="home-task-action" href="guias-gramatica.html?unit=' + encodeURIComponent(u.material_id || '') + '">' +
              escapeHtml((u.book ? (en ? 'Book ' : 'Livro ') + u.book + ' · ' : '') + (u.title || u.unit || '')) + '</a>'
          ).join(' ')
        : '';
      return '<div class="home-task" data-task-id="' + escapeHtml(task.id) + '">' +
        '<label class="home-task-check"><input type="checkbox" data-home-task-native="' + escapeHtml(task.lesson.id) +
          '" data-reviewed="' + (task.reviewed ? '1' : '0') + '" aria-label="' +
          (en ? 'Mark homework as done' : 'Marcar lição de casa como feita') + '"></label>' +
        '<div class="home-task-body">' +
          '<strong>' + escapeHtml(task.manual || (en ? 'Homework from your performance report' : 'Lição de casa do seu relatório de desempenho')) + '</strong>' +
          (origin ? '<div class="home-task-meta">' + escapeHtml(origin) + '</div>' : '') +
          unitsHtml + due +
        '</div></div>';
    }
    if (task.kind === 'writing') {
      const origin = lessonOrigin(task.lesson, en);
      return '<div class="home-task" data-task-id="' + escapeHtml(task.id) + '">' +
        '<span class="home-task-check home-task-check-static" aria-hidden="true"></span>' +
        '<div class="home-task-body">' +
          '<strong>' + (en ? 'Writing Practice: ' : 'Prática de escrita: ') + escapeHtml(task.prompt) + '</strong>' +
          (origin ? '<div class="home-task-meta">' + escapeHtml(origin) + '</div>' : '') +
          due +
          '<a class="home-task-action" href="aluno.html">' + (en ? 'Write in My lessons' : 'Escrever em Minhas aulas') + '</a>' +
        '</div></div>';
    }
    return '<div class="home-task" data-task-id="vocab">' +
      '<span class="home-task-check home-task-check-static" aria-hidden="true"></span>' +
      '<div class="home-task-body">' +
        '<strong>' + (en
          ? 'Review the vocabulary from your lessons (' + task.count + (task.count === 1 ? ' word' : ' words') + ')'
          : 'Revisar o vocabulário das suas aulas (' + task.count + (task.count === 1 ? ' palavra' : ' palavras') + ')') + '</strong>' +
        '<div class="home-task-meta">' + (en ? 'Words you marked as “not using yet”' : 'Palavras que você marcou como “ainda não uso”') + '</div>' +
        due +
        '<a class="home-task-action" href="recursos.html?s=vocab">' + (en ? 'Open Vocabulary' : 'Abrir Vocabulário') + '</a>' +
      '</div></div>';
  }

  window.renderHomeTasks = async function (profile, lessonDays) {
    const holder = document.getElementById('home-tasks-container');
    if (!holder || !profile) return;
    const en = getLang() === 'en';
    try {
      const { tasks, hasLessons } = await fetchTasks(profile);
      const done = loadDone(profile.id);
      const pending = tasks.filter(t => !done.has(t.id));
      if (!holder.isConnected) return;
      if (!pending.length) {
        // Sem aulas ainda, o card some; com aulas e nada pendente, confirma que está em dia.
        holder.innerHTML = hasLessons
          ? '<section class="home-tasks home-tasks-empty" aria-label="' + (en ? 'Tasks' : 'Tarefas') + '">' +
              '<span class="home-tasks-kicker">' + (en ? 'Before your next lesson' : 'Para fazer antes da próxima aula') + '</span>' +
              '<p>' + (en ? 'Nothing pending — you are all caught up ✓' : 'Nada pendente — você está em dia ✓') + '</p></section>'
          : '';
        return;
      }
      holder.innerHTML =
        '<section class="home-tasks" aria-label="' + (en ? 'Tasks' : 'Tarefas') + '">' +
          '<div class="home-tasks-head"><span class="home-tasks-kicker">' +
            (en ? 'Before your next lesson' : 'Para fazer antes da próxima aula') + '</span>' +
            '<span class="home-tasks-count">' + pending.length + ' ' +
              (en ? (pending.length === 1 ? 'pending' : 'pending') : (pending.length === 1 ? 'pendente' : 'pendentes')) +
            '</span></div>' +
          pending.map(t => taskHtml(t, lessonDays, en)).join('') +
        '</section>';
      holder.querySelectorAll('[data-home-task-native]').forEach(box => {
        box.addEventListener('change', async () => {
          if (window.__dcGuestDemo) {
            box.checked = false;
            portalAlert(guestDemoNotice());
            return;
          }
          box.disabled = true;
          try {
            const { error } = await sb.from('performance_report_progress').upsert({
              lesson_id: box.dataset.homeTaskNative,
              reviewed: box.dataset.reviewed === '1',
              homework_done: true,
              updated_at: new Date().toISOString()
            }, { onConflict: 'lesson_id' });
            if (error) throw error;
            renderHomeTasks(profile, lessonDays);
          } catch (e) {
            box.checked = false;
            box.disabled = false;
            portalAlert(en ? 'Unable to save. Please try again.' : 'Não foi possível salvar. Tente novamente.');
          }
        });
      });
      holder.querySelectorAll('[data-home-task-done]').forEach(box => {
        box.addEventListener('change', () => {
          if (window.__dcGuestDemo) {
            box.checked = false;
            portalAlert(guestDemoNotice());
            return;
          }
          const current = loadDone(profile.id);
          current.add(box.dataset.homeTaskDone);
          saveDone(profile.id, current);
          renderHomeTasks(profile, lessonDays);
        });
      });
    } catch (error) {
      console.error('Falha ao carregar tarefas:', error);
      if (holder.isConnected) holder.innerHTML = '';
    }
  };
})();
/* Card Tarefa: homework nativo com fallback para PDF. */
