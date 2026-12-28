/* Melhorias do Painel do Professor (varredura 28/12/2026).
   Módulo aditivo e defensivo: não altera dados nem o admin.js.
   Identidade visual existente: verde #1E3D2F, dourado #B69A69. */
(function () {
  'use strict';
  var GREEN = '#1E3D2F', GOLD = '#B69A69';
  var css = [
    '.dc-imp-search{display:flex;gap:8px;align-items:center;margin:10px 0}',
    '.dc-imp-search input{flex:1;padding:9px 12px;border:1px solid ' + GOLD + ';border-radius:10px;font:inherit;background:#fff;color:' + GREEN + '}',
    '.dc-imp-search select{padding:9px;border:1px solid ' + GOLD + ';border-radius:10px;font:inherit;background:#fff;color:' + GREEN + '}',
    '.dc-imp-global{margin:12px 0 4px}.dc-imp-global input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid ' + GOLD + ';border-radius:10px;font:inherit}',
    '.dc-imp-global small{opacity:.75}',
    '.dc-imp-group{border:1px solid ' + GOLD + ';border-radius:12px;margin:8px 0;background:#fff}',
    '.dc-imp-group>summary{cursor:pointer;padding:10px 14px;font-weight:700;color:' + GREEN + '}',
    '.dc-imp-badge{display:inline-block;background:' + GREEN + ';color:#fff;border-radius:999px;padding:1px 9px;font-size:12px;margin-left:8px}',
    '.dc-imp-vencida{border-left:5px solid #B3261E}.dc-imp-hoje{border-left:5px solid ' + GOLD + '}.dc-imp-futura{border-left:5px solid #9DB8A8;opacity:.85}',
    '.dc-imp-danger{opacity:.65;font-size:.92em}.dc-imp-danger:hover{opacity:1;color:#B3261E}',
    '.dc-imp-config>summary{cursor:pointer;padding:8px 10px;font-weight:700;color:' + GREEN + '}',
    '.dc-imp-steps{background:#F3EFE6;border:1px solid ' + GOLD + ';border-radius:12px;padding:12px 16px;margin:10px 0;color:' + GREEN + '}',
    '.dc-imp-note{font-size:.9em;opacity:.8;margin:6px 0}'
  ].join('\n');
  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  function norm(s) { return (s || '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function main() { return document.getElementById('main-content'); }
  function heading() { var h = main() && main().querySelector('h1,h2'); return h ? h.textContent.trim() : ''; }

  /* 4. Menu: Adicionar aluno junto de Alunos; raridades em Configurações */
  function reorganizeMenu() {
    var nav = document.getElementById('nav-container');
    if (!nav) return;
    var items = Array.prototype.slice.call(nav.querySelectorAll('.nav-item'));
    if (!items.length) return;
    if (nav.querySelector('.dc-imp-config')) { injectGlobalSearch(nav); return; }
    function byLabel(t) { return items.filter(function (b) { return b.textContent.indexOf(t) > -1; })[0]; }
    var add = byLabel('Adicionar aluno');
    if (add) add.style.display = 'none';
    var configNames = ['Diagnóstico Técnico', 'Gerenciamento de Armazenamento', 'Encerramento do Ano Letivo', 'Identidade Visual'];
    var configItems = configNames.map(byLabel).filter(Boolean);
    if (configItems.length) {
      var details = document.createElement('details');
      details.className = 'dc-imp-config';
      var summary = document.createElement('summary');
      summary.textContent = 'Configurações';
      details.appendChild(summary);
      configItems[0].before(details);
      configItems.forEach(function (b) { details.appendChild(b); });
    }
    injectGlobalSearch(nav);
  }

  /* 2. Busca global + Ctrl+K */
  var ROUTES = [
    ['aluno', 'Alunos'], ['turma', 'Turmas'], ['agenda', 'Agenda'], ['comunicado', 'Comunicados'],
    ['guia', 'Guias de Gramática'], ['gramatica', 'Guias de Gramática'], ['duvida', 'Pergunte ao Daniel'],
    ['pergunta', 'Pergunte ao Daniel'], ['texto', 'Textos para Correção'], ['correcao', 'Textos para Correção'],
    ['material', 'Banco de Aulas e Materiais'], ['aula', 'Banco de Aulas e Materiais']
  ];
  function injectGlobalSearch(nav) {
    if (document.getElementById('dc-imp-global')) return;
    var wrap = document.createElement('div');
    wrap.className = 'dc-imp-global';
    wrap.innerHTML = '<input id="dc-imp-global" type="search" placeholder="Buscar aluno, aula, material…" aria-label="Busca global"><small>Ctrl+K · Enter abre o módulo e filtra</small>';
    nav.before(wrap);
    var input = wrap.querySelector('input');
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var q = norm(input.value);
      var route = ROUTES.filter(function (r) { return q.indexOf(r[0]) > -1; })[0];
      var label = route ? route[1] : 'Alunos';
      var btn = Array.prototype.slice.call(document.querySelectorAll('#nav-container .nav-item'))
        .filter(function (b) { return b.textContent.indexOf(label) > -1; })[0];
      if (btn) btn.click();
      setTimeout(function () {
        var filter = document.querySelector('.dc-imp-search input, #main-content input[type=search], #main-content input[type=text]');
        if (filter) { filter.value = input.value; filter.dispatchEvent(new Event('input', { bubbles: true })); }
      }, 600);
    });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.focus(); input.select(); }
    });
  }

  /* 3/8. Busca instantânea genérica por módulo */
  var FILTER_MODULES = [
    { match: /Guias de Gramática/i, placeholder: 'Buscar guia por título ou nível…', level: true },
    { match: /Comunicados/i, placeholder: 'Buscar comunicado…' },
    { match: /Pergunte ao Daniel/i, placeholder: 'Buscar por aluno ou tema…' },
    { match: /Textos para Correção/i, placeholder: 'Buscar texto por aluno…' },
    { match: /Banco de Aulas/i, placeholder: 'Buscar aula, aluno ou tema…', instantExisting: true }
  ];
  function itemCandidates(root) {
    return Array.prototype.slice.call(root.querySelectorAll(
      'li, tr, article, .card, .box, [class*=item], [class*=row], [class*=card]'))
      .filter(function (el) { return el.textContent.trim().length > 3 && !el.querySelector('h1'); });
  }
  function injectFilter() {
    var root = main(); if (!root) return;
    var mod = FILTER_MODULES.filter(function (m) { return m.match.test(heading()); })[0];
    if (!mod || root.querySelector('.dc-imp-search')) return;
    var wrap = document.createElement('div');
    wrap.className = 'dc-imp-search';
    wrap.innerHTML = '<input type="search" placeholder="' + mod.placeholder + '" aria-label="' + mod.placeholder + '">' +
      (mod.level ? '<select aria-label="Filtrar por nível"><option value="">Todos os níveis</option><option>A1</option><option>A2</option><option>B1</option><option>B2</option><option>C1</option></select>' : '');
    var h = root.querySelector('h1,h2');
    if (h && h.parentNode) h.parentNode.after(wrap); else root.prepend(wrap);
    var input = wrap.querySelector('input'), select = wrap.querySelector('select');
    function apply() {
      var q = norm(input.value), lvl = select ? select.value : '';
      itemCandidates(root).forEach(function (el) {
        if (el.contains(wrap)) return;
        var t = norm(el.textContent);
        var show = (!q || t.indexOf(q) > -1) && (!lvl || el.textContent.indexOf(lvl) > -1);
        el.style.display = show ? '' : 'none';
      });
    }
    input.addEventListener('input', apply);
    if (select) select.addEventListener('change', apply);
    if (mod.instantExisting) {
      /* Banco de Aulas: dispara a busca existente ao digitar + aviso do Baixar todos */
      Array.prototype.slice.call(root.querySelectorAll('input')).forEach(function (inp) {
        if (inp === input) return;
        inp.addEventListener('input', function () {
          clearTimeout(inp._dcT);
          inp._dcT = setTimeout(function () {
            var btn = Array.prototype.slice.call(root.querySelectorAll('button'))
              .filter(function (b) { return /buscar/i.test(b.textContent); })[0];
            if (btn) btn.click();
          }, 400);
        });
      });
      Array.prototype.slice.call(root.querySelectorAll('button,a')).forEach(function (b) {
        if (/baixar todos/i.test(b.textContent) && !b.dataset.dcImp) {
          b.dataset.dcImp = '1';
          var note = document.createElement('div');
          note.className = 'dc-imp-note';
          note.textContent = 'Atenção: “Baixar todos” baixa o acervo inteiro e ignora a busca/filtro atual.';
          b.after(note);
        }
      });
    }
  }

  /* 1. Central de pendências: agrupar por aluno + vencidas/hoje/futuras + contador */
  function groupPendencies() {
    var panel = document.getElementById('crm-pendencias');
    if (!panel || panel.dataset.dcImp) return;
    var list = document.getElementById('report-pending-list');
    if (!list) return;
    var items = Array.prototype.slice.call(list.children)
      .filter(function (el) { return el.textContent.trim() && !/Verificando|Não foi possível/i.test(el.textContent); });
    if (items.length < 2) return;
    panel.dataset.dcImp = '1';
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var groups = {};
    items.forEach(function (el) {
      var text = el.textContent.trim();
      var name = text.split(/[\n·—-]/)[0].trim().slice(0, 60) || 'Sem aluno';
      var m = text.match(/(\d{4})-(\d{2})-(\d{2})|(\d{2})\/(\d{2})\/(\d{4})/);
      if (m) {
        var d = m[1] ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(+m[6], +m[5] - 1, +m[4]);
        el.classList.add(d < today ? 'dc-imp-vencida' : d.getTime() === today.getTime() ? 'dc-imp-hoje' : 'dc-imp-futura');
      }
      (groups[name] = groups[name] || []).push(el);
    });
    var names = Object.keys(groups);
    if (names.length === items.length && items.length < 4) { delete panel.dataset.dcImp; return; }
    list.innerHTML = '';
    names.sort().forEach(function (name) {
      var details = document.createElement('details');
      details.className = 'dc-imp-group';
      if (groups[name].some(function (el) { return el.classList.contains('dc-imp-vencida'); })) details.open = true;
      var summary = document.createElement('summary');
      summary.innerHTML = name.replace(/</g, '&lt;') + '<span class="dc-imp-badge">' + groups[name].length + '</span>';
      details.appendChild(summary);
      groups[name].forEach(function (el) { details.appendChild(el); });
      list.appendChild(details);
    });
    var count = document.getElementById('report-pending-count');
    if (count) count.textContent = items.length + (items.length === 1 ? ' pendência' : ' pendências');
    var stat = document.getElementById('report-pending-stat');
    if (stat) stat.textContent = String(items.length);
  }

  /* 5. Agenda: feriados recolhidos */
  function collapseHolidays() {
    if (!/Agenda/i.test(heading())) return;
    var root = main();
    Array.prototype.slice.call(root.querySelectorAll('h2,h3,h4')).forEach(function (h) {
      if (!/feriado|sem aula/i.test(h.textContent) || h.dataset.dcImp) return;
      h.dataset.dcImp = '1';
      var section = h.closest('section,div');
      if (!section || section.querySelector('details')) return;
      var details = document.createElement('details');
      var summary = document.createElement('summary');
      summary.textContent = h.textContent + ' (clique para abrir)';
      summary.style.cssText = 'cursor:pointer;font-weight:700;color:' + GREEN;
      section.before(details);
      details.appendChild(summary);
      details.appendChild(section);
      var parent = details.parentNode;
      if (parent && parent.children.length > 1) parent.appendChild(details);
    });
  }

  /* 6. Datas ISO → dd/mm/aaaa (somente texto visível) */
  function formatDates() {
    var root = main(); if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) {
      if (/\d{4}-\d{2}-\d{2}/.test(node.nodeValue) && node.parentNode.tagName !== 'INPUT') {
        node.nodeValue = node.nodeValue.replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3/$2/$1');
      }
    }
  }

  /* 7/9. Ações destrutivas: menor peso + confirmação; passos da correção */
  function tameDestructive() {
    Array.prototype.slice.call(document.querySelectorAll('button,a')).forEach(function (b) {
      if (!/^\s*(excluir|descartar|apagar|remover)/i.test(b.textContent) || b.dataset.dcImp) return;
      b.dataset.dcImp = '1';
      b.classList.add('dc-imp-danger');
      b.addEventListener('click', function (e) {
        if (!window.confirm('Confirmar: ' + b.textContent.trim() + '? Esta ação pode não ter volta.')) {
          e.preventDefault(); e.stopImmediatePropagation();
        }
      }, true);
    });
    if (/Textos para Correção/i.test(heading())) {
      var root = main();
      if (!root.querySelector('.dc-imp-steps')) {
        var steps = document.createElement('div');
        steps.className = 'dc-imp-steps';
        steps.innerHTML = '<strong>Fluxo de correção:</strong> 1) Gere o prompt → 2) Cole na IA e copie o HTML → 3) Gere o PDF → 4) Anexe o PDF corrigido → 5) Envie ao aluno.';
        var h = root.querySelector('h1,h2');
        if (h && h.parentNode) h.parentNode.after(steps);
      }
      var send = Array.prototype.slice.call(root.querySelectorAll('button'))
        .filter(function (b) { return /enviar correção/i.test(b.textContent); })[0];
      var del = Array.prototype.slice.call(root.querySelectorAll('button'))
        .filter(function (b) { return /excluir texto/i.test(b.textContent); })[0];
      if (send && del && send.parentNode === del.parentNode) del.style.marginLeft = '48px';
    }
  }

  /* 10. Turmas: destacar dias/horários e nível já presentes no cartão */
  function enrichClassCards() {
    if (!/Turmas/i.test(heading())) return;
    itemCandidates(main()).forEach(function (el) {
      if (el.dataset.dcImpCard) return;
      var t = el.textContent;
      var sched = t.match(/(seg|ter|qua|qui|sex|sáb|dom)[^\n]{0,40}\d{1,2}[:h]\d{0,2}/i);
      var level = t.match(/\b(A1|A2|B1|B2|C1|C2)\b/);
      if (!sched && !level) return;
      el.dataset.dcImpCard = '1';
      var badge = document.createElement('div');
      badge.className = 'dc-imp-note';
      badge.textContent = [sched ? '🗓 ' + sched[0].trim() : '', level ? 'Nível ' + level[1] : ''].filter(Boolean).join(' · ');
      el.prepend(badge);
    });
  }

  var scheduled = false;
  function injectAddStudent() {
    if (!/^Alunos/i.test(heading())) return;
    var m = main(); if (!m || m.querySelector('.dc-imp-add-student')) return;
    var h = m.querySelector('h1,h2'); if (!h) return;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'dc-imp-add-student';
    btn.textContent = '+ Adicionar aluno';
    btn.style.cssText = 'margin:10px 0;padding:10px 18px;border:1px solid ' + GOLD + ';border-radius:10px;background:' + GREEN + ';color:#fff;font:inherit;font-weight:700;cursor:pointer';
    btn.onclick = function () { if (typeof openStudentRegistration === 'function') openStudentRegistration(); };
    h.after(btn);
  }

  function run() {
    scheduled = false;
    try {
      reorganizeMenu(); groupPendencies(); injectFilter(); injectAddStudent();
      collapseHolidays(); formatDates(); tameDestructive(); enrichClassCards();
    } catch (e) { /* defensivo: nunca quebrar o painel */ }
  }
  function schedule() { if (!scheduled) { scheduled = true; setTimeout(run, 350); } }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', schedule);
  schedule();
})();
