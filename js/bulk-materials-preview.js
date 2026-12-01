/* Isolated preview: real UI, in-memory test data, no storage/DB network calls. */
const STORAGE_BUCKET='preview';
const requireSession=async()=>null;
const previewFiles=new Map();
const previewRows=[];
const params=new URLSearchParams(location.search);
const demoBook={path:'grammar-books/00000000-0000-4000-8000-000000000001.pdf',name:'Grammar Guides - Livro didático (exemplo).pdf'};
const previewSettings=[{key:'grammar_guides_locked',value:'false'},{key:'grammar_textbook',value:params.get('book')==='empty'?'':JSON.stringify(demoBook)}];
function samplePDF(){
 const parts=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 150] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 const stream='BT /F1 16 Tf 25 75 Td (D.C. English Classes - Sample) Tj ET';
 parts.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');
 let pdf='%PDF-1.4\n',offsets=[0];
 parts.forEach((p,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+p+'\nendobj\n';});
 const x=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF';
 return new Blob([pdf],{type:'application/pdf'});
}
for(const path of ['preview/slides.pdf','preview/exercise.pdf','preview/report.pdf','preview/grammar-pt.pdf','preview/grammar-en.pdf'])previewFiles.set(path,samplePDF());
previewFiles.set(demoBook.path,samplePDF());
previewRows.push({id:'sample-grammar',level:'basico',sublevel:'A1',title:'Material de demonstração',file_path:'preview/grammar-pt.pdf',file_path_en:'preview/grammar-en.pdf',created_at:'2026-11-29'});
const sb={
 storage:{from(){return {async upload(path,file){previewFiles.set(path,file);return {}},async download(path){return previewFiles.has(path)?{data:previewFiles.get(path)}:{error:Error('Arquivo indisponível')};},async remove(paths){paths.forEach(p=>previewFiles.delete(p));return {}},async createSignedUrl(path){return previewFiles.has(path)?{data:{signedUrl:URL.createObjectURL(previewFiles.get(path))}}:{error:Error('Arquivo indisponível')}}}}},
 from(table){
  let filters=[],mode='select',value;
  const target=()=>table==='grammar_materials'?previewRows:table==='app_settings'?previewSettings:[];
  const result=()=>target().filter(row=>filters.every(([key,val])=>row[key]===val));
  return {
   select(){return this;},eq(key,val){filters.push([key,val]);return this;},order(){return this;},
   async range(a,b){return {data:result().slice(a,b+1)};},async single(){return {data:result()[0]||null};},async maybeSingle(){return {data:result()[0]||null};},
   insert(row){if(table==='grammar_materials')previewRows.push({...row,created_at:new Date().toISOString()});return Promise.resolve({});},
   upsert(row){if(table==='app_settings'){const old=previewSettings.find(r=>r.key===row.key);if(old)Object.assign(old,row);else previewSettings.push(row);}return Promise.resolve({});},
   update(v){mode='update';value=v;return this;},delete(){mode='delete';return this;},
   then(resolve){const rows=result();if(mode==='update')rows.forEach(r=>Object.assign(r,value));if(mode==='delete')rows.forEach(r=>{const i=previewRows.indexOf(r);if(i>=0)previewRows.splice(i,1)});resolve({data:rows});}
  };
 }
};
const mode=params.get('view')==='grammar'?'grammar':params.get('view')==='student'?'student':'teacher';
const script=document.createElement('script');script.src=mode==='grammar'?'js/guiasGramatica.js':mode==='student'?'js/aluno.js':'js/admin.js';
script.onload=()=>{
 if(mode==='grammar'){
  myProfile={id:'demo',role:'student',full_name:'Aluno de teste'};grammarUnlocked=true;renderLevelSelection();
 }else if(mode==='student'){
  myProfile={id:'demo',full_name:'Aluno de teste'};
  myLessons=[{id:'1',student_id:'demo',title:'Class #1',topic:'Music and Concerts',lesson_date:'2026-11-16',resources:[{id:'slide',type:'ppt',name:'Class #1 - Slides',file_path:'preview/slides.pdf'},{id:'ex',type:'ex',name:'Class #1 - Exercícios',file_path:'preview/exercise.pdf'}]},{id:'2',student_id:'demo',title:'Class #2',topic:'Daily Routine',lesson_date:'2026-11-23',resources:[{id:'rep',type:'rep',name:'Class #2 - Relatório de desempenho',file_path:'preview/report.pdf'}]}];
  currentResources=myLessons.flatMap(l=>l.resources);renderLessonsPage();
 }else{
  currentView='guias';renderGuiasView();
  const sample=document.getElementById('batch-example');sample.hidden=false;sample.onclick=()=>{
   if(guiasCurrentLevel!=='basico'||guiasDraft().busy)return portalAlert('Selecione o nível Básico antes de carregar o exemplo.');
   const draft=guiasDraft();draft.sublevel='A1';
   const file=name=>new File([samplePDF()],name,{type:'application/pdf'});
   GrammarBatch.addFiles(draft,[file('V1-CH1-U1.1 - EN - STD.pdf'),file('V1-CH1-U1.1 - PT - STD.pdf'),file('V1-CH2-U2.1 - PT - STD.pdf'),file('V1-CH2-U2.1 - EN - STD.pdf'),file('V1-CH2-U2.4 - EN - STD.pdf'),file('V1-CH2-U2.4 - PT - STD.pdf'),file('V1-CH1-U1.1 - EN - TCH.pdf')]);
   renderGrammarBatch();
  };
 }
};
document.head.appendChild(script);
