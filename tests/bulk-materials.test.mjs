import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import vm from 'node:vm';
const context=vm.createContext({window:{},Blob,TextEncoder,Uint32Array,Uint8Array,DataView,Set,Map,URL,console,setTimeout,clearTimeout,crypto:globalThis.crypto});
for(const file of ['bulk-materials','grammar-batch'])vm.runInContext(readFileSync('js/'+file+'.js','utf8'),context);
const {BulkMaterials:B,GrammarBatch:G}=context.window;
const plain=v=>JSON.parse(JSON.stringify(v));
const f=(name,size=5)=>({name,size,lastModified:10});

test('lesson archive ignores filters/pagination, enforces recipient and excludes archived history',()=>{
 const lessons=[{student_id:'a',lesson_date:'2026-11-16',title:'Class #1',topic:'Food',resources:[{name:'Slides',file_path:'a/one.pdf'},{name:'Report',file_path:'a/report.pdf'}]},
 {student_id:'b',group_id:'group',lesson_date:'2026-11-16',title:'Class #1',resources:[{name:'Private report',file_path:'b/report.pdf'}]},
 {student_id:'a',archived_year:2025,resources:[{name:'Archived',file_path:'a/archive.pdf'}]}];
 assert.deepEqual(plain(B.lessonEntries(lessons,{studentId:'a'}).map(r=>r.path)),['a/one.pdf','a/report.pdf']);
 assert.deepEqual(plain(B.lessonEntries(lessons,{groupId:'group',studentNames:{b:'Barbara'}}).map(r=>r.folders[0])),['Barbara']);
 assert.deepEqual(plain(B.lessonEntries(lessons,{studentNames:{a:'Ana',b:'Barbara'}}).map(r=>r.folders[0])),['Ana','Ana','Barbara']);
});
test('ZIP has readable UTF-8 names, collision handling, CRC and no traversal',async()=>{
 const entries=[{path:'a/x.pdf',title:'Relatório de desempenho',folders:['../Class #1']},{path:'b/x.pdf',title:'Relatório de desempenho',folders:['../Class #1']},{path:'c/x.pdf',title:'../CON',folders:['../../']},{path:'a/x.pdf',title:'Relatório de desempenho',folders:['../Class #1']}];
 const zip=await B.buildZip(entries,path=>Promise.resolve(new Blob([path])));
 const dir=mkdtempSync(join(tmpdir(),'portal-zip-')),file=join(dir,'materials.zip');
 try{
  writeFileSync(file,Buffer.from(await zip.arrayBuffer()));
  const result=JSON.parse(execFileSync('python3',['-c','import zipfile,json,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps([(x,z.read(x).decode()) for x in z.namelist()]))',file],{encoding:'utf8'}));
  assert.equal(result.length,3);assert.match(result[0][0],/Relatório de desempenho\.pdf$/);assert.match(result[1][0],/Relatório de desempenho \(2\)\.pdf$/);
  assert.equal(result[2][1],'c/x.pdf');assert.ok(result.every(([name])=>!name.split('/').includes('..')&&!name.startsWith('/')));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('ZIP is not produced if one download is unauthorized or missing',async()=>{
 await assert.rejects(B.buildZip([{path:'allowed',title:'A'},{path:'forbidden',title:'B'}],async path=>{if(path==='forbidden')throw Error('denied');return new Blob(['a']);}),e=>e.message==='failed-files'&&e.files.length===1);
 await assert.rejects(B.buildZip([],()=>{}),/empty/);
});
test('grammar archive includes both PT and EN versions and sublevel folders',()=>{
 assert.deepEqual(plain(B.distinct(B.grammarEntries([{title:'Unit 1.1 - Parts of Speech',file_path:'grammar/pt.pdf',file_path_en:'grammar/en.pdf',sublevel:'A1'}])).map(e=>e.name)),['A1/Unit 1.1 - Parts of Speech - PT.pdf','A1/Unit 1.1 - Parts of Speech - EN.pdf']);
});
test('grammar retrieval exhausts all pages and scopes to a selected level',async()=>{
 const pages=[];const client={from(table){assert.equal(table,'grammar_materials');return {select(){return this},eq(col,value){assert.equal(value,'basico');return this},order(){return this},range(a,b){pages.push([a,b]);return {data:a? [{id:'tail'}]:Array.from({length:500},(_,i)=>({id:i}))}}}}};
 assert.equal((await B.loadGrammar(client,'basico')).length,501);assert.deepEqual(pages,[[0,499],[500,999]]);
});
test('batch predicts titles, preserves unit numbering, matches bilingual files out of order',()=>{
 const d=G.newDraft('basico');d.sublevel='A2';
 G.addFiles(d,[f('Unit 1.1 - Parts of Speech (PT).pdf'),f('Unit 1.2 - Nouns - PT.pdf')]);
 G.addFiles(d,[f('Unit 1.2 - Nouns (EN).pdf'),f('Unidade 1.1 - Classes de palavras.pdf')],true);
 assert.equal(d.rows[0].title,'Unit 1.1 - Parts of Speech');
 assert.equal(d.rows[0].english,G.fileKey(d.english[1]));assert.equal(d.rows[1].english,G.fileKey(d.english[0]));
 assert.equal(G.validation(d),'');
 d.rows[0].title='Edited title';assert.equal(d.rows[0].title,'Edited title');
});
test('basic upload blocks missing or unmatched bilingual versions, duplicate titles and ambiguous matches',()=>{
 const d=G.newDraft('basico');G.addFiles(d,[f('Unit 1.1 - One.pdf'),f('Unit 1.1 - Another.pdf')]);
 G.addFiles(d,[f('Unit 1.1 - English.pdf')],true);
 assert.equal(d.rows[0].english,null);assert.match(G.validation(d),/versão em inglês/);
 d.rows[0].english=G.fileKey(d.english[0]);d.rows[1].english=d.rows[0].english;
 assert.match(G.validation(d),/dois guias/);
 const m=G.newDraft('intermediario');m.sublevel='B2';G.addFiles(m,[f('Unit 2.1 - Present Perfect.pdf'),f('Other.pdf')]);m.rows[1].title='Unit 2.1 - Present Perfect';assert.match(G.validation(m),/Título repetido/);
 m.rows[1].title='Other';assert.match(G.validation(m,[{title:'Other',level:'intermediario',sublevel:'B2'}]),/Título repetido/);
 assert.equal(G.validation(m,[{title:'Other',level:'intermediario',sublevel:'B1'}]),'');
});
test('failed bilingual upload never inserts incomplete material and cleans only new attempted files',async()=>{
 const d=G.newDraft('basico');G.addFiles(d,[f('Unit 1 - Intro.pdf')]);G.addFiles(d,[f('Unit 1 - Intro - EN.pdf')],true);
 const uploaded=[],removed=[];let inserts=0;
 const services={uuid:()=> 'new-id',storage:{async upload(path){uploaded.push(path);return {error:uploaded.length===2?Error('offline'):null}},async remove(paths){removed.push(...paths);return {}}},insert:async()=>{inserts++;return {}},lookup:async()=>({data:null})};
 const result=await G.publish(d,services);
 assert.equal(result.success,0);assert.equal(d.rows.length,1);assert.equal(inserts,0);assert.deepEqual(removed,uploaded);assert.ok(removed.every(p=>p.startsWith('grammar/basico/new-id_')));
});
test('partial batch preserves successes and retries only failed rows; no overwrite',async()=>{
 const d=G.newDraft('avancado');G.addFiles(d,[f('First.pdf'),f('Second.pdf')]);let i=0;
 const inserts=[],removed=[];
 const services={uuid:()=> 'id-'+(++i),storage:{async upload(path,file,options){assert.equal(options.upsert,false);return {}},async remove(paths){removed.push(...paths);return {}}},insert:async row=>{inserts.push(row);return {error:row.title==='Second'?Error('fail'):null}},lookup:async()=>({data:null})};
 let r=await G.publish(d,services);assert.equal(r.success,1);assert.equal(d.rows.length,1);assert.equal(d.rows[0].title,'Second');assert.equal(inserts[0].sublevel,'C1');assert.equal(removed.length,1);
 services.insert=async row=>{inserts.push(row);return {}};r=await G.publish(d,services);assert.equal(r.success,1);assert.equal(d.rows.length,0);assert.equal(inserts.filter(x=>x.title==='First').length,1);
});
test('ambiguous insert outcome is reconciled without deleting a published file',async()=>{
 const d=G.newDraft('avancado');G.addFiles(d,[f('First.pdf')]);let removed=0;
 const services={uuid:()=> 'id',storage:{async upload(){return {}},async remove(){removed++;return {}}},insert:async()=>({error:Error('connection')}),lookup:async()=>({data:{id:'id'}})};
 const r=await G.publish(d,services);assert.equal(r.success,1);assert.equal(removed,0);
});
test('real admin, lessons and unlocked grammar pages load the shared ZIP component',()=>{
 for(const file of ['admin.html','aluno.html','guias-gramatica.html'])assert.match(readFileSync(file,'utf8'),/js\/bulk-materials\.js/);
 assert.match(readFileSync('js/aluno.js','utf8'),/lessonEntries\(myLessons,\{studentId:id,studentName:myProfile.full_name\}\)/);
 assert.match(readFileSync('js/guiasGramatica.js','utf8'),/if\(!myProfile\?\.id\|\|!grammarUnlocked\)return/);
 assert.match(readFileSync('js/admin.js','utf8'),/GrammarBatch\.validation\(draft,existing\)/);
});

test('shared storage object is fetched once even when it appears in several student folders',async()=>{
 let requests=0;await B.buildZip([{path:'same.pdf',title:'Shared slides',folders:['Ana']},{path:'same.pdf',title:'Shared slides',folders:['Bia']}],async()=>{requests++;return new Blob(['shared']);});assert.equal(requests,1);
});

test('coded grammar recognizes verified title, language and level; mixed bilingual drag pairs by full code',()=>{
 const d=G.newDraft('basico');
 G.addFiles(d,[f('V1-CH2-U2.1 - EN - STD.pdf'),f('V1-CH1-U1.1 - EN - STD.pdf'),f('V1-CH2-U2.1 - PT - STD.pdf'),f('V1-CH1-U1.1 - PT - STD.pdf'),f('V1-CH1-U1.1 - EN - TCH.pdf')]);
 assert.equal(d.rows.length,2);assert.equal(d.english.length,2);
 assert.equal(d.rows[0].title,'Unit 1.1 - Parts of Speech');assert.equal(d.rows[0].english,G.fileKey(d.english[1]));
 assert.equal(d.rows[1].title,'Unit 2.1 - Subject Pronouns');assert.match(d.message,/Versão diferente de STD/);
 assert.equal(G.validation(d),'');
 d.rows[1].title='Unit 2.1 - ';assert.match(G.validation(d),/Complete o título da unidade 2.1/);
 d.rows[1].title='Unit 2.1 - Título revisado';assert.equal(G.validation(d),'');
 d.rows[0].english=G.fileKey(d.english[0]);d.rows[1].english=G.fileKey(d.english[1]);assert.match(G.validation(d),/mesmo código/);
});
test('coded files fail closed for malformed names, teacher versions, wrong level and duplicate units',()=>{
 const d=G.newDraft('intermediario');d.sublevel='B2';
 G.addFiles(d,[f('V3-CH30-U30.1 - EN - STD.pdf'),f('V3-CH30-U30.1 - PT - STD.pdf'),f('V3-CH21-U21.1 - EN - STD.pdf'),f('V3-CH30-U30.1 - EN - TEACHER.pdf'),f('V3-CH30-U30.2 - EN - STD.docx')]);
 assert.equal(d.rows.length,1);assert.match(d.message,/versão EN/);assert.match(d.message,/B1/);assert.match(d.message,/Formato de código inválido/);
 d.rows[0].title='Unit 30.1 - Título revisado';assert.equal(G.validation(d),'');
 assert.match(G.validation(d,[{title:'Unit 30.1 - Other',level:'intermediario',sublevel:'B2'}]),/Unidade já cadastrada/);
 d.sublevel='B1';assert.match(G.validation(d),/pertence ao nível B2/);
});
test('coded bilingual mismatched full codes cannot pair, even with same unit number',()=>{
 const d=G.newDraft('basico');G.addFiles(d,[f('V1-CH1-U1.1 - PT - STD.pdf'),f('V2-CH1-U1.1 - EN - STD.pdf')]);
 assert.equal(d.rows[0].english,null);
 d.rows[0].english=G.fileKey(d.english[0]);assert.match(G.validation(d),/mesmo código/);
});


test('every official unit is recognized with correct level and full title; invalid gaps are rejected',()=>{
 const chapters=[
 ['A1',1,[1,4,4,4,5,4,5,4,3,4],38],
 ['A2',11,[4,4,5,3,5,5,3,4,5,3],41],
 ['B1',21,[5,4,5,4,5,3,4,3,5],38],
 ['B2',30,[5,3,4,4,5,5,5,4],35],
 ['C1',38,[5,4,5,5,5,5,3,5],37],
 ];
 const ids=new Set();
 for(const [level,start,counts,total] of chapters){
  let count=0;
  const draft=G.newDraft(level.startsWith('A')?'basico':level.startsWith('B')?'intermediario':'avancado');
  draft.sublevel=level;
  const files=[];
  for(let i=0;i<counts.length;i++){
   const ch=start+i;
   for(let n=1;n<=counts[i];n++){
    const unit=ch+'.'+n;
    const name='V1-CH'+ch+'-U'+unit+' - EN - STD.pdf';
    const m=G.codedFile(name);
    assert.equal(m.unit,unit);assert.equal(m.sublevel,level);assert.ok(m.topic,unit);
    assert.equal(m.language,'EN');assert.equal(G.titleFromFile(name),'Unit '+unit+' - '+m.topic);
    assert.ok(!ids.has(unit));ids.add(unit);count++;
    files.push(f(name));
    if(level.startsWith('A'))files.push(f(name.replace(' - EN - ',' - PT - ')));
   }
   assert.match(G.codedFile('V1-CH'+ch+'-U'+ch+'.'+(counts[i]+1)+' - EN - STD.pdf').error,/fora do catálogo/);
  }
  assert.equal(count,total);G.addFiles(draft,files.reverse());assert.equal(draft.rows.length,total);assert.equal(G.validation(draft),'');
  assert.equal(draft.rows[0].meta.unit,start+'.1');
  assert.equal(draft.rows.at(-1).meta.unit,(start+counts.length-1)+'.'+counts.at(-1));
 }
 assert.equal(ids.size,189);
});
test('official title punctuation and spelling are preserved across all levels',()=>{
 for(const [unit,topic] of [
  ['1.1','Parts of Speech'],['3.4',"Possessive Case: 's"],['5.1','Indefinite Article: A / An'],
  ['8.2','Open Questions: What, Where, Who…'],['10.4',"Past Simple: Did / Didn't"],
  ['11.3',"Must / Have To / Mustn't / Don't Have To"],['15.3','Equality: As … As'],
  ['18.2','Present Perfect: Ever, Never, Already, Yet, Just'],['20.3','General Truths & Facts'],
  ['21.1','Past Habits'],['26.2','Passive Voice: Future & By-agent'],['29.5','Subject-Verb Agreement'],
  ['30.1','Future Time Expressions with Be'],['32.3','Verbs of Perception + Object + Verb / -ing'],['37.4','Reduced Relative Clauses'],
  ['38.1','Cleft Sentences: It-clefts'],['43.4','Either…or / Neither…nor'],['45.5','Extreme Adverbs: Non-gradable Adjectives']
 ]){
  const name='V1-CH'+unit.split('.')[0]+'-U'+unit+' - EN - STD.pdf';
  assert.equal(G.titleFromFile(name),'Unit '+unit+' - '+topic);
 }
});

test('student partial ZIP contains valid available files, explicit UTF-8 missing-file report and correct entry count',async()=>{
 let missing;
 const zip=await B.buildZip([{path:'one.pdf',title:'Slides',folders:['Aula 1']},{path:'gone.pdf',title:'Relatório',folders:['Aula 2']},{path:'two.pdf',title:'Exercícios',folders:['Aula 3']}],async path=>{if(path==='gone.pdf')throw Error('missing');return new Blob([path]);},()=>{},{allowPartial:true,onPartial:files=>missing=plain(files)});
 assert.deepEqual(missing,['Aula 2/Relatório.pdf']);
 const dir=mkdtempSync(join(tmpdir(),'portal-partial-')),file=join(dir,'partial.zip');
 try{
  writeFileSync(file,Buffer.from(await zip.arrayBuffer()));
  const result=JSON.parse(execFileSync('python3',['-c','import zipfile,json,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps({x:z.read(x).decode() for x in z.namelist()}))',file],{encoding:'utf8'}));
  assert.equal(result['Aula 1/Slides.pdf'],'one.pdf');assert.equal(result['Aula 3/Exercícios.pdf'],'two.pdf');assert.match(result['ARQUIVOS NAO INCLUIDOS.txt'],/Aula 2\/Relatório.pdf/);
  assert.equal(Object.keys(result).length,3);
 }finally{rmSync(dir,{recursive:true,force:true});}
 await assert.rejects(B.buildZip([{path:'gone.pdf'}],async()=>{throw Error('missing');},()=>{},{allowPartial:true}),/failed-files/);
});
test('temporary storage failures retry but forbidden and missing objects do not',async()=>{
 let calls=0;const pause=async()=>{};
 const data=await B.fetchWithRetry({download:async()=>++calls===1?{error:{statusCode:'503'}}:{data:new Blob(['ok'])}},'file',{pause});
 assert.equal(await data.text(),'ok');assert.equal(calls,2);
 for(const statusCode of ['403','404']){calls=0;await assert.rejects(B.fetchWithRetry({download:async()=>{calls++;return {error:{statusCode}}}},'file',{pause}));assert.equal(calls,1);}
 calls=0;await assert.rejects(B.fetchWithRetry({download:()=>{calls++;return new Promise(()=>{})}},'file',{timeoutMs:5,pause}),/timeout/);assert.equal(calls,2);
});
test('student download leaves a manual save link and never automatically saves an incomplete archive',async()=>{
 let clicks=0,alerts=[],revoked=[],success=0,id=0;
 const node=()=>({children:[],textContent:'',appendChild(x){this.children.push(x)},replaceChildren(){this.children=[]},setAttribute(){},removeAttribute(){},click(){clicks++}});
 const ctx={window:{},Blob,TextEncoder,Uint32Array,Uint8Array,DataView,Set,Map,WeakMap,setTimeout,clearTimeout,URL:{createObjectURL:()=> 'blob:test-'+(++id),revokeObjectURL:x=>revoked.push(x)},document:{createElement:()=>node()},portalAlert:x=>alerts.push(x)};
 vm.runInNewContext(readFileSync('js/bulk-materials.js','utf8'),ctx);
 const api=ctx.window.BulkMaterials,button=node(),status=node();button.textContent='Download';
 const storage={download:async path=>path==='gone'?{error:{statusCode:'404'}}:{data:new Blob(['ok'])}};
 const options={storage,status,allowPartial:true,onSuccess:()=>success++};
 assert.equal(await api.download(button,[{path:'one'},{path:'gone'}],'Lessons',options),true);
 assert.equal(clicks,0);assert.equal(success,0);assert.match(status.children[0].textContent,/Alguns arquivos/);assert.match(status.children[1].download,/arquivos disponíveis\.zip$/);
 status.children[1].click();assert.equal(clicks,1);
 assert.equal(await api.download(button,[{path:'one'}],'Lessons',options),true);
 assert.equal(clicks,2);assert.equal(success,1);assert.equal(status.children[1].textContent,'Salvar ZIP');assert.equal(revoked.length,1);assert.equal(button.disabled,false);assert.deepEqual(alerts,[]);
 assert.equal(await api.download(button,[{path:'gone'}],'Lessons',options),false);assert.equal(status.children.length,0);assert.equal(alerts.length,1);
});

test('lesson download filenames use the registered title, material type and recipient',()=>{
 const slides={id:'s',type:'ppt',name:'old name',file_path:'turmas/g/old.PDF'};
 const report={id:'r',type:'rep',file_path:'a/l/old.docx'};
 const lesson={title:'Class #040',student_id:'a',resources:[slides,report]};
 assert.equal(B.lessonMaterialFilename(lesson,slides,'Ana Silva'),'Class #40 - Slides - Ana Silva.PDF');
 assert.equal(B.lessonMaterialFilename(lesson,report,'Ana Silva'),'Class #40 - Relatório de desempenho - Ana Silva.docx');
 assert.equal(B.lessonMaterialFilename({...lesson,title:'Aula 9'},slides,'Ana'),'Class #9 - Slides - Ana.PDF');
 assert.equal(B.lessonMaterialFilename({...lesson,title:'Special lesson'},slides,'Ana'),'Special lesson - Slides - Ana.PDF');
});
test('ZIP names match individual names, with separate recipients and stable duplicate numbering',()=>{
 const first={id:'a',type:'ppt',file_path:'turmas/g/a.pdf'},second={id:'b',type:'ppt',file_path:'turmas/g/b.pdf'};
 const a={title:'Class #5',student_id:'a',group_id:'g',resources:[second,first]},b={title:'Class #5',student_id:'b',group_id:'g',resources:[first]};
 const entries=B.lessonEntries([a,b],{groupId:'g',studentNames:{a:'Ana',b:'Bia'}});
 assert.equal(entries[0].title,'Class #5 - Slides - Ana (2).pdf');
 assert.equal(entries[1].title,'Class #5 - Slides - Ana.pdf');
 assert.equal(entries[2].title,'Class #5 - Slides - Bia.pdf');
 assert.equal(B.lessonMaterialFilename(a,second,'Ana'),entries[0].title);
 assert.equal(B.lessonMaterialFilename({...a,resources:[first,second]},second,'Ana'),entries[0].title);
 assert.equal(B.lessonEntries([a],{studentId:'a',studentName:'Ana'})[0].title,entries[0].title);
});
test('long filenames and reserved characters are sanitized without altering the file extension',()=>{
 const r={type:'ex',file_path:'a/l/file.xlsx'},l={title:'Custom / '+ 'x'.repeat(200),resources:[r]};
 const name=B.lessonMaterialFilename(l,r,'Ana / '+ 'y'.repeat(200));
 assert.ok(!name.includes('/'));assert.ok(name.endsWith('.xlsx'));assert.ok(name.length<=150);
});
