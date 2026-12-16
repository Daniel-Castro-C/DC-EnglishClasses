/* Teacher-only demonstration. No authorization is persisted or transmitted.
 * A simulated consent must NEVER unlock a real recording. */
(() => {
  'use strict';
  let preference = null;
  const copy = {
    pt: {
      title: 'Antes de começarmos', saved: 'Acompanhamento pedagógico',
      notice: 'Esta aula poderá ser transcrita para auxiliar na preparação de anotações pedagógicas e feedback individualizado. A fala será processada no computador do professor, sem envio a serviços externos de inteligência artificial. A transcrição e as anotações poderão ficar no histórico local. O áudio temporário será descartado após a revisão.',
      remembered: 'Você autorizou a transcrição em uma aula anterior. Ela poderá ser utilizada nesta aula. Você pode entrar sem transcrição ou retirar sua autorização a qualquer momento, sem prejuízo à aula.',
      accept: 'Autorizar e entrar', enter: 'Entrar na aula', decline: 'Entrar sem transcrição', cancel: 'Cancelar',
      yes: 'Simulação: aula autorizada. Nenhuma chamada ou captura foi iniciada.',
      no: 'Simulação: aula sem transcrição. Nenhuma chamada ou captura foi iniciada.',
      demo: 'ALUNO DE TESTE • Nenhum dado real será registrado'
    },
    en: {
      title: 'Before we begin', saved: 'Learning support',
      notice: 'This lesson may be transcribed to help your teacher prepare learning notes and individual feedback. Speech will be processed on the teacher’s computer, without sending it to external AI services. Transcripts and notes may remain in local history. Temporary audio will be deleted after review.',
      remembered: 'You authorized transcription in a previous lesson. It may be used in this lesson. You can join without transcription or withdraw your permission at any time without affecting your lesson.',
      accept: 'Authorize and join', enter: 'Join lesson', decline: 'Join without transcription', cancel: 'Cancel',
      yes: 'Simulation: permission granted. No call or audio capture has started.',
      no: 'Simulation: lesson without transcription. No call or audio capture has started.',
      demo: 'TEST STUDENT • No real data will be recorded'
    }
  };
  function transition(choice) {
    if (choice === 'accept') preference = true;
    if (choice === 'decline') preference = false;
    return preference;
  }
  window.classroomConsentPreview = function(lang) {
    if (window.__dcTeacherTestMode !== true) return false;
    if (document.getElementById('classroom-consent-preview')) return true;
    const c = copy[lang === 'en' ? 'en' : 'pt'];
    const dialog = document.createElement('dialog');
    dialog.id = 'classroom-consent-preview';
    dialog.className = 'portal-dialog classroom-consent-preview';
    dialog.setAttribute('aria-labelledby', 'classroom-consent-title');
    dialog.setAttribute('aria-describedby', 'classroom-consent-message');
    const previous = document.activeElement;
    dialog.innerHTML = `<div class="portal-dialog-content"><span class="portal-dialog-mark" aria-hidden="true">✓</span>
      <p class="classroom-consent-test">${c.demo}</p><h2 id="classroom-consent-title">${preference === true ? c.saved : c.title}</h2>
      <p id="classroom-consent-message">${preference === true ? c.remembered : c.notice}</p>
      <div class="portal-dialog-actions classroom-consent-actions"><button type="button" class="portal-dialog-accept" data-choice="accept">${preference === true ? c.enter : c.accept}</button>
      <button type="button" class="portal-dialog-cancel" data-choice="decline">${c.decline}</button>
      <button type="button" class="portal-dialog-cancel" data-choice="cancel">${c.cancel}</button></div></div>`;
    function finish(choice) {
      if (!dialog.open) return;
      transition(choice);
      dialog.close();
      dialog.remove();
      previous?.focus?.();
      if (choice !== 'cancel') portalAlert(choice === 'accept' ? c.yes : c.no);
    }
    dialog.addEventListener('cancel', e => { e.preventDefault(); finish('cancel'); });
    dialog.addEventListener('close', () => dialog.remove());
    dialog.querySelectorAll('[data-choice]').forEach(button => button.addEventListener('click', () => finish(button.dataset.choice)));
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector('[data-choice="decline"]').focus();
    return true;
  };
})();
