/* Isolated demonstration only; never reads or writes Supabase, session storage or real profiles. */
(function(root){
  'use strict';
  const quota=1_000_000_000,milestones=[10,30,50,100,150,200];
  const assets=[
    {id:'a',name:'Class #40 · Slides.pptx',owner:'Aluno de teste',kind:'Slides',bytes:18_400_000,year:2026,links:1},
    {id:'b',name:'Class #39 · Exercises.pdf',owner:'Aluno de teste',kind:'Exercícios',bytes:3_200_000,year:2026,links:1},
    {id:'c',name:'Class #39 · Relatório de desempenho.pdf',owner:'Aluno de teste',kind:'Relatórios de desempenho',bytes:650_000,year:2026,links:1},
    {id:'d',name:'Class #24 · Slides.pptx',owner:'Turma de teste',kind:'Slides',bytes:12_000_000,year:2026,links:2},
    {id:'e',name:'Arquivo sem vínculo.pdf',owner:'Sem vínculo',kind:'Sem vínculo',bytes:2_100_000,year:2026,links:0},
    {id:'f',name:'Class #41 · Slides (planejamento).pptx',owner:'Aluno de teste',kind:'Slides',bytes:1_600_000,year:2027,links:1}
  ];
  const protectedAssets=[
    {name:'Outros materiais (valor residual ilustrativo)',bytes:230_911_794,count:403},
    {name:'Fotos dos alunos',bytes:8_234_363,count:5},
    {name:'Materiais do visitante',bytes:3_487_881,count:7},
    {name:'Fotos da landing page',bytes:1_957_399,count:1},
    {name:'Assinatura',bytes:11_455,count:1}
  ];
  const demoStudents=[
    {id:'s1',name:'Aluno de teste',last:40,completed:40,words:24,guides:7,unlocked:true,owed:1},
    {id:'s2',name:'Integrante A — turma de teste',last:24,completed:24,words:16,guides:0,unlocked:false,owed:0},
    {id:'s3',name:'Integrante B — turma de teste',last:24,completed:22,words:19,guides:0,unlocked:false,owed:0}
  ];
  function initial(){return{files:assets.map(x=>({...x})),students:demoStudents.map(x=>({...x,earned:badges(x.completed),archived:false,yearReview:null,newClasses:0})),brand:'2026',previewBrand:null};}
  function badges(count){return milestones.filter(n=>count>=n);}
  function summaries(state){const materials=state.files.reduce((n,f)=>n+f.bytes,protectedAssets[0].bytes);const total=materials+protectedAssets.slice(1).reduce((n,f)=>n+f.bytes,0);const count=state.files.length+protectedAssets.reduce((n,x)=>n+x.count,0);return{materials,total,free:quota-total,pct:total/quota*100,count};}
  function warning(pct){return pct>=95?'Crítico':pct>=85?'Atenção alta':pct>=70?'Atenção':'Capacidade disponível';}
  function filterFiles(state,{owner='',kind='',orphan=false}={}){return state.files.filter(f=>(!owner||f.owner===owner)&&(!kind||f.kind===kind)&&(!orphan||f.links===0)).sort((a,b)=>b.bytes-a.bytes);}
  function removeSelection(state,ids,confirmed){if(!confirmed||!Array.isArray(ids)||!ids.length)throw Error('Confirme os arquivos selecionados.');const selected=new Set(ids);return{...state,files:state.files.filter(f=>!selected.has(f.id))};}
  function validCount(n){return Number.isSafeInteger(n)&&n>=0&&n<=10000;}
  function consolidate(state,id,{last,completed,backup,review,code,removeMaterials=false}){
    if(!validCount(last)||!validCount(completed))throw Error('Informe números inteiros entre 0 e 10.000.');
    if(!backup||!review||code!=='ENCERRAR')throw Error('Confirme a revisão, o backup local e digite ENCERRAR.');
    const target=state.students.find(s=>s.id===id);
    if(!target||target.archived)throw Error('Histórico já consolidado ou indisponível.');
    // Keep previously earned milestones even when correcting untrustworthy historical counts.
    const earned=[...new Set([...target.earned,...badges(completed)])].sort((a,b)=>a-b);
    const students=state.students.map(s=>s.id===id?{...s,last,completed,earned,archived:true,yearReview:{completed,saved:s.words,guides:s.guides,badges:earned.length,grammarUnlocked:s.unlocked},newClasses:0}:s);
    // Individual deletion only; a shared file cannot be removed while another member still uses it.
    const files=removeMaterials&&id==='s1'?state.files.filter(f=>!(f.year===2026&&f.owner==='Aluno de teste'&&f.links===1)):state.files;
    return{...state,students,files};
  }
  function addClass(state,id){const s=state.students.find(x=>x.id===id);if(!s?.archived)throw Error('Consolide o histórico primeiro.');return{...state,students:state.students.map(x=>x.id===id?{...x,last:x.last+1,completed:x.completed+1,newClasses:x.newClasses+1,earned:[...new Set([...x.earned,...badges(x.completed+1)])].sort((a,b)=>a-b)}:x)};}
  function chooseBrand(state,brand,confirmed){if(!['2026','2027'].includes(brand)||!confirmed)throw Error('Confirme a alteração da identidade visual.');return{...state,brand,previewBrand:null};}
  function previewBrand(state,brand){if(brand!==null&&!['2026','2027'].includes(brand))throw Error('Identidade inválida.');return{...state,previewBrand:brand};}
  function displayBrand(state){return state.previewBrand??state.brand;}
  function duration(n){return Math.floor(n*50/60)+'h'+String(n*50%60).padStart(2,'0')+'m';}
  root.YearEndPreview={initial,summaries,warning,filterFiles,removeSelection,consolidate,addClass,chooseBrand,previewBrand,displayBrand,duration,badges,protectedAssets,quota};
})(typeof window==='undefined'?globalThis:window);
