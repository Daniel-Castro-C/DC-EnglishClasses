// The public visitor portal has no Supabase client, authentication or data access.
// All examples are local and read-only. This module replaces supabaseClient.js
// only inside the independently generated visitor build.
(function(){
  'use strict';
  const visitorId='visitor-demo-local';
  const profile={id:visitorId,email:'visitante@demo.invalid',full_name:'Visitante',role:'student',avatar_url:null,preferred_language:null,preferred_theme:null,permanent_lesson_link:null,lesson_weekday:null,lesson_time:null,has_seen_onboarding:true,lesson_topics_seen_at:'2026-01-01T00:00:00Z'};
  // Exactly one fictional class, independent of actual student accounts.
  const demoLessonDate=new Date(Date.now()-2*864e5).toISOString().slice(0,10); // aula fictícia de 2 dias atrás
  const lesson={id:'demo-music',student_id:visitorId,title:'Class #1',topic:'Music and Concerts',lesson_date:demoLessonDate,created_at:'2026-01-01T12:00:00Z'};
  const resourceSlots=[
    {id:'demo-music-slides',lesson_id:lesson.id,name:'Music and Concerts — Modo Demonstração',type:'ppt',file_path:'demo/Music and Concerts - Modo Demonstração.pdf',created_at:'2026-01-01T12:01:00Z'},
    {id:'demo-music-report',lesson_id:lesson.id,name:'Relatório de desempenho — Music and Concerts',type:'rep',file_path:'demo/Music and Concerts - Relatório de desempenho - Modo Demonstração.pdf',created_at:'2026-01-01T12:02:00Z'}
  ];
  const word={term:'confidence',definition:'The feeling that you can do something successfully.',example:'I feel more confident when I practice English.'};
  const demoAssetKeys={
    'demo/Music and Concerts - Modo Demonstração.pdf':'music_slides',
    'demo/Music and Concerts - Relatório de desempenho - Modo Demonstração.pdf':'music_report',
    'demo/Teamwork - Text Correction - Modo Demonstração.pdf':'teamwork_correction',
    'demo/Grammar-Guide-Sample.pdf':'grammar_guide',
    'demo/Grammar-Basic-PT.pdf':'grammar_basic_pt',
    'demo/Grammar-Basic-EN.pdf':'grammar_basic_en',
    'demo/Grammar-Intermediate-EN.pdf':'grammar_intermediate_en',
    'demo/Grammar-Advanced-EN.pdf':'grammar_advanced_en'
  };
  const demoPrefix='https://dgwbjgngewymzgedlzix.supabase.co';
  let demoAssetsPromise=null;
  async function demoAssets(){
    if(!demoAssetsPromise){
      // Only the public landing_demo_assets table is read. Never connect to student tables.
      demoAssetsPromise=fetch(demoPrefix+'/rest/v1/landing_demo_assets?select=asset_key,file_path&asset_key=in.(music_slides,music_report,teamwork_correction,grammar_guide,grammar_basic_pt,grammar_basic_en,grammar_intermediate_en,grammar_advanced_en)',{
        headers:{apikey:'sb_publishable_Zlgeqn4PhdY11rZPD6i8-w_T42hrmgN'}
      }).then(r=>{if(!r.ok)throw new Error('Asset listing unavailable');return r.json()})
        .then(rows=>Object.fromEntries(rows.filter(r=>Object.values(demoAssetKeys).includes(r.asset_key)&&typeof r.file_path==='string'&&r.file_path.startsWith(r.asset_key+'/')).map(r=>[r.asset_key,r.file_path])))
        .catch(()=>({}));
    }
    return demoAssetsPromise;
  }
  async function demoPdfUrl(file){
    const key=demoAssetKeys[file];
    const map=await demoAssets();
    if(key&&map[key])return demoPrefix+'/storage/v1/object/public/landing-demo-materials/'+map[key].split('/').map(encodeURIComponent).join('/');
    if(key==='teamwork_correction')return '/visit/'+file.split('/').map(encodeURIComponent).join('/');
    return null;
  }
  window.__dcDemoPdfUrl=demoPdfUrl;
  const deny=()=>({data:null,error:{message:'Ação indisponível no modo visitante. Nenhum dado foi enviado.'}});
  const resolveQuery=async(table,params,head,single)=>{
    let data=[];
    let resources=[];
    if((table==='lessons'&&!head)||table==='resources'){
      const map=await demoAssets();
      resources=resourceSlots.filter(r=>!!map[demoAssetKeys[r.file_path]]);
    }
    switch(table){
      case 'profiles':data=[profile];break;
      case 'lessons':data=[{...lesson,resources}];break;
      case 'resources':data=resources;break;
      case 'word_of_day':data=[word];break;
      case 'performance_reports':data=[{lesson_id:lesson.id,published_at:'2026-01-01T12:03:00Z',content:{
        manual_homework:'Escrever 5 frases sobre seus planos para o fim de semana usando going to.',
        homework:[{unit:'1.1',material_id:'demo-grammar-basic',title:'Grammar Guide — Basic · Unit 1.1',sublevel:'A1',book:'1'}],
        writing:null
      }}];break;
      case 'performance_report_progress':data=[];break;
      case 'text_submissions':data=[];break;
      case 'app_settings':data=[{key:'grammar_guides_locked',value:'false'},{key:'portal_visual_identity',value:'2027'}];break;
      case 'grammar_materials':{
        const map=await demoAssets();
        data=[
          {id:'demo-grammar-basic',level:'basico',sublevel:'A1',title:'Grammar Guide — Basic',file_path:map.grammar_basic_pt?'demo/Grammar-Basic-PT.pdf':'demo/Grammar-Basic-EN.pdf',file_path_en:map.grammar_basic_pt&&map.grammar_basic_en?'demo/Grammar-Basic-EN.pdf':null,video_visible:false},
          {id:'demo-grammar-intermediate',level:'intermediario',sublevel:'B1',title:'Grammar Guide — Intermediate',file_path:'demo/Grammar-Intermediate-EN.pdf',video_visible:false},
          {id:'demo-grammar-advanced',level:'avancado',sublevel:'C1',title:'Grammar Guide — Advanced',file_path:'demo/Grammar-Advanced-EN.pdf',video_visible:false}
        ].filter(row=>map[demoAssetKeys[row.file_path]]);
        break;
      }
      default:data=[];
    }
    for(const [name,value] of params){
      if(name==='student_id'&&table==='lessons')data=data.filter(x=>x.student_id===value);
      if(name==='lesson_id'&&table==='resources')data=data.filter(x=>x.lesson_id===value);
      if(name==='in_lesson_id'&&(table==='resources'||table==='performance_reports'))data=data.filter(x=>value.includes(x.lesson_id));
      if(name==='lesson_id'&&table==='performance_report_progress')data=data.filter(x=>x.lesson_id===value);
      if(name==='report_lesson_id'&&table==='text_submissions')data=data.filter(x=>x.report_lesson_id===value);
      if(name==='type'&&table==='resources')data=data.filter(x=>x.type===value);
      if(name==='id'&&table==='profiles')data=data.filter(x=>x.id===value);
      if(name==='role'&&table==='profiles')data=data.filter(x=>x.role===value);
      if(name==='key'&&table==='app_settings')data=data.filter(x=>x.key===value);
      if(name==='level'&&table==='grammar_materials')data=data.filter(x=>x.level===value);
    }
    // Public fixtures are never persisted or fetched from the production database.
    return {data:head?null:single?(data[0]||null):data,error:null,count:data.length};
  };
  function tableQuery(table){
    const params=[];let head=false;let isWrite=false;let first=0,last=Infinity;
    const q={
      select(_fields,opts){if(opts&&opts.head)head=true;return this},
      eq(col,v){params.push([col,v]);return this},
      in(col,v){params.push(['in_'+col,v]);return this},
      gte(){return this},lte(){return this},gt(){return this},lt(){return this},
      neq(){return this},order(){return this},limit(n){last=Math.min(last,first+n);return this},range(a,b){first=a;last=b+1;return this},
      or(){return this},not(){return this},is(){return this},contains(){return this},
      insert(){isWrite=true;return this},update(){isWrite=true;return this},upsert(){isWrite=true;return this},delete(){isWrite=true;return this},
      single(){return Promise.resolve(isWrite?deny():resolveQuery(table,params,head,true))},
      maybeSingle(){return Promise.resolve(isWrite?deny():resolveQuery(table,params,head,true))},
      then(onOk,onBad){return Promise.resolve(isWrite?deny():resolveQuery(table,params,head,false)).then(result=>({...result,data:Array.isArray(result.data)?result.data.slice(first,last):result.data})).then(onOk,onBad)}
    };
    return q;
  }
  const fakeUser={id:visitorId};
  const sb={
    // Only fixed public fixture values; never call the production RPC endpoints.
    rpc:async(name,params={})=>{
      if(params.p_student&&params.p_student!==visitorId)return deny();
      if(name==='completed_lesson_count')return {data:1,error:null};
      if(name==='portal_history_progress')return {data:{completed:1,award_floor:1},error:null};
      if(name==='student_next_lesson_days')return {data:3,error:null}; // próxima aula fictícia em 3 dias: tarefa vence na véspera
      return deny();
    },
    auth:{
      getSession:async()=>({data:{session:{user:fakeUser}},error:null}),
      getUser:async()=>({data:{user:fakeUser},error:null}),
      signOut:async()=>({error:null}),
      signInWithPassword:async()=>deny(),
      updateUser:async()=>deny()
    },
    from:tableQuery,
    storage:{
      from:()=>({
        createSignedUrl:async (file,_ttl,options)=>{
          const url=typeof file==='string'?await demoPdfUrl(file):null;
          return url?{data:{signedUrl:options?.download&&url.startsWith('https:')?url+'?download='+encodeURIComponent(options.download):url},error:null}:{data:null,error:{message:'Arquivo indisponível na demonstração.'}};
        },
        upload:async()=>deny(),remove:async()=>deny(),download:async()=>deny()
      })
    }
  };
  window.__dcGuestDemo=true;
  // A visitor has no first-access feature notification to acknowledge.
  window.__dcLessonTopicsSeen=true;
  window.__dcDemoReadOnlyNotice=function(){
    let el=document.getElementById('visitor-readonly-alert');
    if(el){el.hidden=false;window.clearTimeout(window.__dcDemoAlertTimer);window.__dcDemoAlertTimer=window.setTimeout(()=>{el.hidden=true},5500)}
  };
  window.addEventListener('click',e=>{
    const element=e.target.closest('button, input, a');
    if(!element)return;
    const action=(element.getAttribute('onclick')||'')+' '+(element.id||'');
    if(/submitRequest|submitQuestion|sendQuestion|saveProfile|saveName|changePassword|upload|submitText|setStudyStatus|removeQuestion|deleteQuestion|saveStatus|req-submit|ask-submit/i.test(action)){
      e.preventDefault();e.stopImmediatePropagation();window.__dcDemoReadOnlyNotice();
    }
  },true);
  window.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();window.__dcDemoReadOnlyNotice()},true);
  window.emailjs={init(){},send:async()=>{throw Error('Email desativado para visitantes')}};
  function disableVisitorFiles(root){
    if(!root?.querySelectorAll)return;
    const fields=[...(root.matches?.('input[type=file]')?[root]:[]),...root.querySelectorAll('input[type=file]')];
    fields.forEach(el=>{el.disabled=true;el.title='Envio disponível apenas para alunos matriculados'});
  }
  window.addEventListener('DOMContentLoaded',()=>{
    disableVisitorFiles(document);
    new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)disableVisitorFiles(node);}).observe(document.body,{childList:true,subtree:true});
  });
  window.sb=sb;
  window.requireSession=async()=>({user:fakeUser});
  window.getMyProfile=async()=>({...profile});
  window.signOutAndRedirect=async()=>{window.location.href='../'};
  window.STORAGE_BUCKET='materiais';
  window.AVATARS_BUCKET='avatars';
})();
const sb=window.sb,STORAGE_BUCKET='materiais',AVATARS_BUCKET='avatars';
