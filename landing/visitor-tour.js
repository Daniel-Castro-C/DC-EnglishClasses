// Guided tour layered over the real portal HTML, not a mock UI.
// No changes are made to the student pages themselves.
(function(){
  'use strict';
  const overlay=document.createElement('div');
  overlay.className='visitor-tour-overlay';
  overlay.setAttribute('hidden','');
  const shade=document.createElement('div');shade.className='visitor-tour-shade';overlay.append(shade);
  const tip=document.createElement('section');
  tip.className='visitor-tour-tooltip';tip.setAttribute('hidden','');tip.setAttribute('role','dialog');tip.setAttribute('aria-label','Tour guiado');
  tip.innerHTML='<div class="visitor-tour-counter"></div><h3></h3><p></p><div class="visitor-tour-progress"></div><div class="visitor-tour-actions"><button type="button" data-tour="skip">Pular</button><button type="button" data-tour="back">Anterior</button><button type="button" class="primary" data-tour="next">Próximo →</button></div>';
  document.body.append(overlay,tip);
  const banner=document.createElement('div');banner.className='visitor-ribbon';
  banner.innerHTML='<span><b>MODO VISITANTE</b> · Ambiente demonstrativo, com dados de exemplo e sem acesso às contas dos alunos</span><span class="visitor-ribbon-actions"><button type="button" id="visitor-restart">↻ Rever tour</button><a href="../#horarios">Indicar disponibilidade →</a></span>';
  document.body.insertBefore(banner,document.body.firstChild);
  const notification=document.createElement('div');notification.id='visitor-readonly-alert';notification.className='visitor-readonly-alert';notification.hidden=true;notification.textContent='Esta ação está disponível somente para alunos matriculados. Nenhuma informação foi enviada.';
  document.body.appendChild(notification);
  // The visitor logo and the student sidebar are the original elements.
  const logo=document.querySelector('.sidebar .side-brand small');if(logo)logo.textContent='Portal do aluno · Demonstração';
  const steps=[
    {page:'home.html',target:'.dashboard-heading',title:'Bem-vindo ao seu portal',text:'Conheça o ambiente real do aluno.'},
    {page:'home.html',target:'.achievements-wall',title:'Mural de conquistas',text:'O mural mostra a quantidade de aulas que você já realizou.'},
    {page:'home.html',target:'.dashboard-hero',title:'Continue aprendendo',text:'Os conteúdos das aulas ficam organizados para você revisar quando quiser.'},
    {page:'aluno.html',target:'.student-lesson-item',title:'Materiais das aulas',text:'Aqui ficam todos os materiais das aulas realizadas.'},
    {page:'aluno.html',target:'.student-material-dropdown, .student-no-materials',title:'Materiais para experimentar',text:'Disponibilizamos slides e relatórios de desempenho de demonstração. Abra um material e use “Visualizar” ou “Baixar” para conhecer como são os arquivos.'},
    {page:'guias-gramatica.html',target:'#grammar-level-cards',title:'Guias de Gramática',text:'Consulte os guias de gramática organizados por nível, pesquise conteúdos e acompanhe o que já estudou. Na demonstração, você pode explorar amostras dos materiais.'},
    {page:'assuntos.html',target:'#lesson-topic-form',title:'Sugira o tema para sua aula',text:'Sugira um assunto, escolha quando gostaria de trabalhá-lo e conheça as opções de material de apoio. Nenhuma sugestão é enviada na demonstração.'},
    {page:'recursos.html?s=texto',target:'.student-writing-page .student-howto',title:'Aprimorando a Escrita',text:'Escreva em inglês e envie seu texto para o professor. Ele aponta os trechos que precisam de revisão e devolve uma correção para você aprender com seus próprios erros.'},
    {page:'recursos.html?s=texto',target:'#visitor-writing-example',title:'Exemplo de texto corrigido',text:'Este exemplo demonstra como você recebe a correção. Clique em “Visualizar exemplo” para abrir o PDF e conhecer as marcações e orientações.',showExample:true},
    {page:'recursos.html?s=texto',target:'#nav-container',title:'Explore o portal',text:'Use os mesmos menus do portal do aluno. Quando terminar, indique os horários compatíveis com sua rotina.'}
  ];
  // Vercel cleanUrls redirects /visit/home.html to /visit/home.
  // Compare logical routes rather than literal URLs, including on reload and replay.
  const routePath=pathname=>pathname.replace(/\/+$/,'').replace(/\.html$/i,'');
  const currentPage=routePath(location.pathname).split('/').pop();
  function isOnStepPage(page){
    const target=new URL(page,location.href),current=new URL(location.href);
    current.searchParams.delete('visitorTour');
    target.searchParams.sort();current.searchParams.sort();
    return routePath(target.pathname)===routePath(current.pathname) && target.search===current.search;
  }
  let index=-1,focused=null,revision=0,previousFocus=null;
  const tourKey='dcVisitorTourCurrent',wasStarted='dcVisitorTourCompleted';
  const safeGet=key=>{try{return sessionStorage.getItem(key)}catch(_){return null}};
  const safeSet=(key,value)=>{try{sessionStorage.setItem(key,value)}catch(_){}};
  const safeRemove=key=>{try{sessionStorage.removeItem(key)}catch(_){}};
  function consumeEntry(){
    const url=new URL(location.href),value=url.searchParams.get('visitorTour');
    if(value===null)return null;
    url.searchParams.delete('visitorTour');
    try{history.replaceState(null,'',url.pathname+url.search+url.hash)}catch(_){}
    const i=Number(value);return value!==''&&Number.isInteger(i)&&i>=0&&i<steps.length?i:null;
  }
  function removeHighlight(){if(focused){focused.classList.remove('visitor-tour-focus');focused=null}}
  function close(){revision++;removeHighlight();overlay.hidden=true;tip.hidden=true;index=-1;try{sessionStorage.removeItem(tourKey);sessionStorage.setItem(wasStarted,'yes')}catch(_){}if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});}
  function goTo(i){
    if(i<0||i>=steps.length){close();return}
    safeSet(tourKey,String(i));
    if(!isOnStepPage(steps[i].page)){
      const next=new URL(steps[i].page,location.href);next.pathname=routePath(next.pathname);next.searchParams.set('visitorTour',String(i));
      location.assign(next.href);return;
    }
    const run=++revision;
    if(index<0)previousFocus=document.activeElement;
    index=i;tip.dataset.retry='false';overlay.hidden=true;tip.hidden=false;
    tip.style.left='16px';tip.style.top='16px';tip.style.bottom='auto';
    const next=tip.querySelector('[data-tour=example]');
    if(next)next.remove();
    if(steps[i].showExample){
      const btn=document.createElement('button');
      btn.type='button';btn.className='primary';
      btn.dataset.tour='example';btn.textContent='Visualizar exemplo ↗';
      const actions=tip.querySelector('.visitor-tour-actions');
      actions.insertBefore(btn,actions.querySelector('[data-tour=next]'));
    }tip.querySelector('.visitor-tour-counter').textContent='ETAPA '+(i+1)+' DE '+steps.length;
    tip.querySelector('h3').textContent=steps[i].title;tip.querySelector('p').textContent=steps[i].text;
    tip.querySelector('.visitor-tour-progress').innerHTML=steps.map((_,k)=>'<i class="'+(k<=i?'on':'')+'"></i>').join('');
    tip.querySelector('[data-tour=back]').disabled=i===0;
    const advance=tip.querySelector('[data-tour=next]');
    advance.textContent=i===steps.length-1?'Concluir ✓':'Próximo →';advance.disabled=true;
    removeHighlight();
    const start=Date.now();
    const findTarget=()=>{
      if(index!==i||run!==revision)return;
      const selector=steps[i].target==='#nav-container'&&innerWidth<=860?'#mobile-menu-btn':steps[i].target;
      const target=document.querySelector(selector);
      if(!target||!target.getClientRects().length||target.getBoundingClientRect().width===0){
        // Never obscure an empty or still-loading renderer. Allow the visitor to continue.
        if(Date.now()-start<10000){setTimeout(findTarget,100);return}
        tip.hidden=false;
        tip.style.left='16px';tip.style.top='16px';tip.style.bottom='auto';
        tip.querySelector('p').textContent='Este elemento não está disponível neste momento. Você pode avançar para a próxima etapa ou explorar livremente.';
        advance.disabled=false;advance.focus({preventScroll:true});
        return;
      }
      // Expand the real lesson resource dropdown to reveal actual preview/download actions.
      if(steps[i].target.includes('.student-material-dropdown')){
        if(target.tagName==='DETAILS')target.open=true;
        else tip.querySelector('p').textContent='Os slides e o relatório de desempenho serão disponibilizados aqui assim que forem publicados.';
      }
      focused=target;target.classList.add('visitor-tour-focus');
      target.scrollIntoView({block:'center',behavior:'instant'});
      requestAnimationFrame(()=>{
        if(run!==revision||index!==i)return;
        overlay.hidden=false;tip.hidden=false;
        position(target);
        advance.disabled=false;advance.focus({preventScroll:true});
      });
    };
    findTarget();
  }
  function position(target){
    if(tip.hidden)return;
    const r=target.getBoundingClientRect(),w=Math.min(360,innerWidth-32),h=tip.offsetHeight||230;
    const x=Math.max(0,r.left-4),y=Math.max(0,r.top-4);
    Object.assign(shade.style,{left:x+'px',top:y+'px',width:Math.max(0,Math.min(innerWidth,r.right+4)-x)+'px',height:Math.max(0,Math.min(innerHeight,r.bottom+4)-y)+'px'});
    let left,top;
    if(innerWidth<=860){
      left=16;top=r.bottom+h+12<=innerHeight?r.bottom+12:r.top-h-12>=16?r.top-h-12:Math.max(16,innerHeight-h-16);
    }else{
      left=r.right+w+20<innerWidth-10?r.right+17:r.left-w-17>=16?r.left-w-17:Math.max(16,innerWidth-w-16);
      top=Math.max(16,Math.min(innerHeight-h-16,r.top));
    }
    tip.style.left=Math.min(Math.max(16,left),innerWidth-w-12)+'px';
    tip.style.top=Math.max(16,Math.min(innerHeight-h-16,top))+'px';tip.style.bottom='auto';
  }
  tip.addEventListener('click',e=>{
    const action=e.target.closest('[data-tour]')?.dataset.tour;
    if(!action)return;
    if(action==='example'){
      const file='demo/Teamwork - Text Correction - Modo Demonstração.pdf';
      // Open immediately in the user's click to avoid popup blockers on async asset lookup.
      const tab=window.open('about:blank','_blank');
      Promise.resolve(window.__dcDemoPdfUrl?.(file)).then(url=>{
        if(!url){tab?.close();window.__dcDemoReadOnlyNotice?.();return}
        if(tab){tab.opener=null;tab.location.replace(url)}
        else window.location.href=url;
      }).catch(()=>{tab?.close();window.__dcDemoReadOnlyNotice?.()});
    }else if(action==='skip')close();else if(action==='back')goTo(index-1);else if(tip.dataset.retry==='true')goTo(index);else goTo(index+1);
  });
  banner.querySelector('#visitor-restart').addEventListener('click',()=>{
    safeRemove(wasStarted);safeRemove(tourKey);
    goTo(0);
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&index>=0)close()});
  addEventListener('resize',()=>{if(focused)position(focused)});
  addEventListener('scroll',()=>{if(focused)position(focused)},true);
  // Visitor-only enhancements follow the actual portal renderer. Never change
  // authenticated student screens or leak supplied real student documents.
  function updateVisitorContent(){
    if(currentPage==='recursos'){
      const page=document.querySelector('.student-writing-page');
      if(page&&!document.getElementById('visitor-writing-example')){
        const anchor=page.querySelector('.student-side-stack');
        if(anchor){
          const section=document.createElement('section');
          section.className='student-panel';
          section.id='visitor-writing-example';
          section.innerHTML='<div class="student-panel-head"><h2>Exemplo de texto corrigido</h2></div>'+
            '<p class="student-muted">Conheça um exemplo fictício do processo de correção: texto inicial, pontos a revisar e versão corrigida. Nenhuma informação de alunos reais é utilizada.</p>'+
            '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:13px">'+
            '<a class="btn-dark-sm" href="/visit/demo/Teamwork%20-%20Text%20Correction%20-%20Modo%20Demonstra%C3%A7%C3%A3o.pdf" data-visitor-example="preview" target="_blank" rel="noopener noreferrer">Visualizar exemplo ↗</a>'+
            '<a class="btn-ghost" href="/visit/demo/Teamwork%20-%20Text%20Correction%20-%20Modo%20Demonstra%C3%A7%C3%A3o.pdf" data-visitor-example="download" download="Teamwork - Text Correction - Modo Demonstração.pdf">Baixar PDF ↓</a></div>';
          anchor.append(section);
        }
      }
    }
  }
  // Observe content changes rather than imposing arbitrary delays on asynchronous modules.
  const contentRoot=document.getElementById('main-content');
  if(contentRoot){
    const observer=new MutationObserver(()=>{updateVisitorContent()});
    observer.observe(contentRoot,{childList:true,subtree:true});
    updateVisitorContent();
  }


  document.addEventListener('click',event=>{
    const a=event.target.closest('[data-visitor-example]');
    if(!a||!window.__dcDemoPdfUrl)return;
    event.preventDefault();
    const file='demo/Teamwork - Text Correction - Modo Demonstração.pdf';
    const type=a.dataset.visitorExample;
    const tab=type==='preview'?window.open('about:blank','_blank'):null;
    window.__dcDemoPdfUrl(file).then(url=>{
      if(!url){tab?.close();window.__dcDemoReadOnlyNotice?.();return}
      if(type==='preview'){if(tab){tab.opener=null;tab.location.replace(url)}else window.location.href=url}
      else{const link=document.createElement('a');link.href=url.startsWith('https:')?url+'?download='+encodeURIComponent('Teamwork - Text Correction - Modo Demonstração.pdf'):url;link.download='Teamwork - Text Correction - Modo Demonstração.pdf';document.body.append(link);link.click();link.remove()}
    }).catch(()=>tab?.close());
  });
  // Use the portal's existing download controls with explicit demonstration filenames.
  if(window.__dcGuestDemo){
    window.downloadResource=async function(filePath){
      const safeFiles={
        'demo/Music and Concerts - Modo Demonstração.pdf':'Music and Concerts - Modo Demonstração.pdf',
        'demo/Music and Concerts - Relatório de desempenho - Modo Demonstração.pdf':'Music and Concerts - Relatório de desempenho - Modo Demonstração.pdf'
      };
      const name=safeFiles[filePath];
      if(!name){window.__dcDemoReadOnlyNotice?.();return}
      const url=await window.__dcDemoPdfUrl(filePath);
      if(!url){window.__dcDemoReadOnlyNotice?.();return}
      const a=document.createElement('a');
      a.href=url.startsWith('https:')?url+'?download='+encodeURIComponent(name):url;
      a.download=name;
      document.body.append(a);a.click();a.remove();
    };
  }
  // Explicit landing entry always starts a fresh tour, even if the visitor has
  // already completed it. URL continuation also works with blocked session storage.
  const entry=consumeEntry(),saved=safeGet(tourKey);
  let internal=false;
  try{const ref=new URL(document.referrer);internal=ref.origin===location.origin&&ref.pathname.startsWith('/visit/')}catch(_){}
  if(entry!==null){safeRemove(wasStarted);goTo(entry)}
  else if(saved!==null&&Number.isInteger(Number(saved))&&Number(saved)>=0&&Number(saved)<steps.length){goTo(Number(saved))}
  else if(!internal||!safeGet(wasStarted)){goTo(0)}
})();
