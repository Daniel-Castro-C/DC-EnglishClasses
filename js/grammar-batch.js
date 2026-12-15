/* One CEFR sublevel at a time. PT/EN pairs are matched by unit identifier or exact normalized title, never by list order. */
(function(global){
 'use strict';
 const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const fileKey=f=>JSON.stringify([f.name,f.size,f.lastModified]);
 // Official curriculum supplied by Daniel. Unit numbers are globally unique.
 // C1+ uses the existing C1 database sublevel.
 const curriculum=`A1
1.1 Parts of Speech
2.1 Subject Pronouns
2.2 Present Simple of Be
2.3 Questions with Be
2.4 Possessive Adjectives
3.1 Object Pronouns
3.2 This, That, These, Those
3.3 Demonstrative Adjectives
3.4 Possessive Case: 's
4.1 Adjectives after Be
4.2 Adjectives before Nouns
4.3 Very, Really, Too
4.4 Coordinating Conjunctions
5.1 Indefinite Article: A / An
5.2 Definite Article: The
5.3 There Is / There Are
5.4 Prepositions of Place
5.5 Irregular Plural Nouns
6.1 Present Simple: Do / Don't
6.2 Third Person Singular
6.3 Adverbs of Frequency
6.4 Prepositions of Time
7.1 Like / Hate / Love + -ing
7.2 Would Like
7.3 Ability: Can / Can't
7.4 Ability: Could / Couldn't
7.5 Because Clauses
8.1 Closed Questions: Yes / No
8.2 Open Questions: What, Where, Who…
8.3 Which, Whose and How…?
8.4 How Much / How Many
9.1 Present Continuous: Affirmative and Negative
9.2 Present Continuous: Questions
9.3 Adverbs of Time
10.1 Past Simple of Be
10.2 Regular Verbs: -ed
10.3 Irregular Verbs: Past Simple
10.4 Past Simple: Did / Didn't
A2
11.1 Imperative
11.2 Advice: Should
11.3 Must / Have To / Mustn't / Don't Have To
11.4 Suggestions: Let's, Shall, Could
12.1 Requests: Can, Could, Will, Would
12.2 Permission: Can, Could
12.3 Want / Need + To + Verb
12.4 Imagined Situations: Would
13.1 Countable & Uncountable Nouns
13.2 Some, Any and A Lot Of
13.3 Much, Many, (A) Few, (A) Little
13.4 Each, Every and All
13.5 Zero Article: No Article
14.1 Someone, Anyone, No One, Everyone
14.2 Something, Anything, Nothing, Everything
14.3 Same, Like, Alike
15.1 Comparatives
15.2 Superlatives
15.3 Equality: As … As
15.4 Irregular Adjectives
15.5 Comparative Adverbs
16.1 Adjective Order
16.2 Adverb Placement
16.3 Adverbs of Degree & Intensity
16.4 Degree Adverbs with Verbs
16.5 Adverbs of Manner
17.1 Past Continuous
17.2 Adverb Clauses of Time: When / While
17.3 Subject Questions
18.1 Present Perfect: Form & Past Participles
18.2 Present Perfect: Ever, Never, Already, Yet, Just
18.3 Present Perfect: For vs. Since
18.4 Stative Verbs
19.1 Future: Will
19.2 Future: Going To
19.3 Future: Present Tenses
19.4 Possibility: Might, May, Could
19.5 Ability: Be Able To
20.1 Zero Conditional
20.2 First Conditional
20.3 General Truths & Facts
B1
21.1 Past Habits
21.2 Used To
21.3 Be Used To / Get Used To
21.4 Present Perfect Continuous
21.5 Adverbs of Time: Perfect Tenses
22.1 Past Perfect
22.2 Past Perfect Continuous
22.3 Adverb Clauses of Time
22.4 Conjunctive Adverbs
23.1 Reported Speech: Say vs. Tell
23.2 Reported Speech: Backshift
23.3 Noun Clauses: That vs. WH
23.4 Tag Questions
23.5 Indirect Questions
24.1 Second Conditional
24.2 Third Conditional
24.3 Possibility & Deduction in the Present
24.4 Suggestion Expressions
25.1 Defining Relative Clauses
25.2 Non-defining Relative Clauses
25.3 Adjectives: -ing and -ed
25.4 Adverb Clauses: Reason & Purpose
25.5 Adverb Clauses: Contrast
26.1 Passive Voice: Present & Past Simple
26.2 Passive Voice: Future & By-agent
26.3 Permission & Requests: Might / May
27.1 Gerunds & Infinitives as Subjects
27.2 Gerunds & Infinitives as Objects
27.3 Gerunds & Infinitives: Different Meanings
27.4 Gerunds & Infinitives for Purpose
28.1 Phrasal Verbs: Meaning & Types
28.2 Phrasal Verbs: Separable & Inseparable
28.3 Three-part Phrasal Verbs
29.1 Reflexive Pronouns
29.2 Reciprocal Pronouns
29.3 Dependent Prepositions: Adjectives + Prepositions
29.4 Dependent Prepositions: Verbs & Nouns
29.5 Subject-Verb Agreement
B2
30.1 Future Time Expressions with Be
30.2 Future Continuous
30.3 Future Perfect
30.4 Future Perfect Continuous
30.5 Future in the Past
31.1 Passive Voice: Perfect & Continuous
31.2 Passive Voice: Modals
31.3 Passive Voice: Gerunds & Infinitives
32.1 Causative: Have / Get Something Done
32.2 Causative: Make / Let / Help / Get
32.3 Verbs of Perception + Object + Verb / -ing
32.4 Linking Verbs of the Senses
33.1 Relative Clauses: Whose
33.2 Relative Clauses: Relative Adverbs
33.3 Relative Clauses: Prepositions
33.4 Sentential Relative Clauses
34.1 Conditionals: If Alternatives
34.2 Conditionals: Would Alternatives
34.3 Mixed Conditionals
34.4 Wishes & Regrets: Wish / If Only
34.5 Unreal Situations: Would Rather / As If
35.1 Reported Questions
35.2 Reported Requests & Commands
35.3 Questions: Past for Politeness
35.4 Negative Questions (Including Uncontracted)
35.5 Emphasis: Do / Did
36.1 Certainty Expressions
36.2 Obligation Expressions
36.3 Possibility & Deduction in the Past
36.4 Expectations: Should / Might / May + Be + -ing
36.5 Ideal Situations
37.1 Participle Clauses: Present Participle
37.2 Participle Clauses: Past & Perfect Participle
37.3 To-infinitives as Adverbs & Adjectives
37.4 Reduced Relative Clauses
C1
38.1 Cleft Sentences: It-clefts
38.2 Wh-clefts / Pseudo-clefts
38.3 Emphasis Expressions
38.4 Fronting for Emphasis
38.5 Passive Voice for Focus
39.1 Inversion: Structure
39.2 Inversion: Negative Adverbials
39.3 Inversion: Restrictive Adverbials
39.4 Reduced & Inverted Conditionals
40.1 Mandative Subjunctive
40.2 Were-Subjunctive & Fixed Expressions
40.3 Imperative: Let / Don't You
40.4 Conditionals: Imperatives
40.5 Dare
41.1 Negative Participle Clauses
41.2 Conditional Participle Clauses
41.3 Absolute Constructions
41.4 Reduced Concessive Clauses
41.5 Relative Clauses: Some of Which
42.1 Expressions to Give Opinions
42.2 Criticism & Disapproval
42.3 Reporting Verbs: Academic Use
42.4 Distancing
42.5 Hedging
43.1 Discourse Markers: Organising Ideas
43.2 Discourse Markers: Contrast & Addition
43.3 Conjunctions: And Yet / In That
43.4 Either…or / Neither…nor
43.5 Whatever / Wherever / However
44.1 Ellipsis
44.2 Substitution
44.3 Adverbs with Prepositional Phrases
45.1 Comparatives & Superlatives with Intensifiers
45.2 Superlatives with Postmodifiers
45.3 Compound Adjectives
45.4 Adjectives after Nouns
45.5 Extreme Adverbs: Non-gradable Adjectives`;
 const unitCatalog=new Map();
 let currentSublevel;
 for(const line of curriculum.split('\n')){
  if(/^[ABC][12]$/.test(line)){currentSublevel=line;continue;}
  const space=line.indexOf(' ');
  unitCatalog.set(line.slice(0,space),{sublevel:currentSublevel,topic:line.slice(space+1)});
 }
 function codedFile(name){
  const stem=String(name||'').replace(/\.pdf$/i,'').trim();
  if(!/^V\d+\s*-\s*CH/i.test(stem))return null;
  const m=stem.match(/^V(\d+)\s*-\s*CH(\d+)\s*-\s*U(\d+\.\d+)\s*[-–—]\s*(EN|PT(?:-BR)?)\s*[-–—]\s*([A-Z]+)$/i);
  if(!m||!/\.pdf$/i.test(name))return {error:'Formato de código inválido'};
  if(m[5].toUpperCase()!=='STD')return {error:'Versão diferente de STD (aluno)'};
  const unit=m[3].split('.').map(Number).join('.');
  const entry=unitCatalog.get(unit);
  if(!entry||+m[1]<1||+m[2]<1)return {error:'Unidade fora do catálogo oficial'};
  const code='V'+Number(m[1])+'-CH'+Number(m[2])+'-U'+unit;
  return {code,unit,sublevel:entry.sublevel,language:m[4].toUpperCase().startsWith('PT')?'PT':'EN',topic:entry.topic};
 }
 function rowTitle(meta){return 'Unit '+meta.unit+' - '+meta.topic;}
 function validCodedTitle(row){return !row.meta||row.title.trim().startsWith('Unit '+row.meta.unit+' - ')&&row.title.trim().slice(('Unit '+row.meta.unit+' - ').length).trim().length>0;}
 function titleFromFile(name){
  const meta=codedFile(name);if(meta&&!meta.error)return rowTitle(meta);
  return String(name||'').replace(/\.[^.]+$/,'').replace(/^(?:PT(?:[-_]BR)?|EN(?:[-_]US)?|Portugu[eê]s|English)\s*[-_:–—]\s*/i,'').replace(/(?:\s*\((?:PT(?:[-_]BR)?|EN(?:[-_]US)?|Portugu[eê]s|English|Ingl[eê]s)\)|\s*[-_–—]\s*(?:PT(?:[-_]BR)?|EN(?:[-_]US)?|Portugu[eê]s|English|Ingl[eê]s))$/i,'').replace(/_/g,' ').replace(/\s+/g,' ').trim();
 }
 function pairKey(file){
  const meta=codedFile(file.name);if(meta&&!meta.error)return 'code:'+meta.code;
  const title=titleFromFile(file.name),unit=title.match(/\b(?:unit|unidade)\s*([0-9]+(?:[.-][0-9]+)*)\b/i);
  return unit?'unit:'+unit[1].split(/[.-]/).map(Number).join('.'):'title:'+normalize(title);
 }
 const levels={basico:['A1','A2'],intermediario:['B1','B2'],avancado:['C1']};
 function newDraft(level){return {level,sublevel:levels[level][0],rows:[],english:[],message:'',busy:false};}
 function addFiles(draft,files,english=false){
  if(draft.busy)return;
  if(english&&draft.level!=='basico')return;
  let added=0;const rejected=[];
  const filesList=[...files];
  for(const f of filesList){
   const meta=codedFile(f.name);
   const reject=reason=>rejected.push(f.name+': '+reason);
   if(!f.size||draft.level==='basico'&&!/\.pdf$/i.test(f.name)){reject('arquivo vazio ou incompatível');continue;}
   if(meta?.error){reject(meta.error);continue;}
   if(meta&&!levels[draft.level].includes(meta.sublevel)){reject('pertence ao nível '+(meta.sublevel==='C1'?'C1+':meta.sublevel));continue;}
   if(meta&&meta.sublevel!==draft.sublevel){reject('pertence ao nível '+(meta.sublevel==='C1'?'C1+':meta.sublevel)+' (selecionado: '+(draft.sublevel==='C1'?'C1+':draft.sublevel)+')');continue;}
   if(meta&&draft.level!=='basico'&&meta.language!=='EN'){reject('este nível utiliza a versão EN');continue;}
   const key=fileKey(f),useEnglish=draft.level==='basico'&&(meta?meta.language==='EN':english);
   if(useEnglish){
    if(!draft.english.some(v=>fileKey(v)===key)){
     if(meta&&draft.english.some(v=>codedFile(v.name)?.code===meta.code)){reject('versão EN repetida');continue;}
     draft.english.push(f);added++;
    }
   }else if(!draft.rows.some(v=>fileKey(v.file)===key)){
    if(meta&&draft.rows.some(v=>v.meta?.code===meta.code)){reject('unidade repetida');continue;}
    draft.rows.push({file:f,title:meta?rowTitle(meta):titleFromFile(f.name),meta,english:null,youtube:'',error:'',key});added++;
   }
  }
  if(draft.level==='basico')autoPair(draft);
  draft.rows.sort((a,b)=>a.meta&&b.meta?a.meta.unit.localeCompare(b.meta.unit,undefined,{numeric:true}):a.meta?-1:b.meta?1:0);
  draft.message=(added?'Revise os títulos e os arquivos antes de enviar.':'Nenhum novo arquivo adicionado.')+(rejected.length?' Ignorados: '+rejected.join(' • '):'');
 }

 function autoPair(draft){
  const used=new Set(draft.rows.map(r=>r.english).filter(Boolean));
  for(const row of draft.rows){
   if(row.english)continue;
   const key=pairKey(row.file);
   const candidates=draft.english.filter(f=>!used.has(fileKey(f))&&pairKey(f)===key);
   const sources=draft.rows.filter(r=>!r.english&&pairKey(r.file)===key);
   if(candidates.length===1&&sources.length===1){row.english=fileKey(candidates[0]);used.add(row.english);}
  }
 }
 function validation(draft,existing=[]){
  if(!levels[draft.level]?.includes(draft.sublevel))return 'Selecione um nível válido.';
  if(!draft.rows.length)return 'Adicione pelo menos um arquivo.';
  const units=new Set(),titles=new Set(existing.filter(r=>r.level===draft.level&&r.sublevel===draft.sublevel).map(r=>normalize(r.title))),paired=new Set();
  for(const row of draft.rows){
   const title=normalize(row.title);
   if(row.meta&&row.meta.sublevel!==draft.sublevel)return 'A unidade '+row.meta.unit+' pertence ao nível '+(row.meta.sublevel==='C1'?'C1+':row.meta.sublevel)+'.';
   if(!validCodedTitle(row))return 'Complete o título da unidade '+row.meta.unit+' com o tema correto (mantenha a numeração).';
   if(row.meta&&units.has(row.meta.unit))return 'Unidade repetida: '+row.meta.unit+'.';
   if(row.meta)units.add(row.meta.unit);
   if(row.meta&&existing.some(r=>r.level===draft.level&&r.sublevel===draft.sublevel&&new RegExp('^Unit '+row.meta.unit.replace('.','\\.')+'(?:\\s|$)','i').test(r.title)))return 'Unidade já cadastrada: '+row.meta.unit+'.';
   if(!title)return 'Informe um título para cada material.';
   if(titles.has(title))return 'Título repetido neste nível: '+row.title+'. Revise antes de enviar.';
   titles.add(title);
   if(row.youtube.trim()){
    try{const url=new URL(row.youtube.trim());if(!['https:','http:'].includes(url.protocol))throw Error('invalid');}
    catch{return 'Link inválido em '+row.title+'. Use um endereço http:// ou https://.';}
   }
   if(draft.level==='basico'){
    if(!row.english||!draft.english.some(f=>fileKey(f)===row.english))return 'Escolha a versão em inglês de '+row.title+'.';
    const enFile=draft.english.find(f=>fileKey(f)===row.english),enMeta=codedFile(enFile.name);
    if(enMeta?.error||enMeta&&enMeta.sublevel!==draft.sublevel||((row.meta||enMeta)&&(!row.meta||!enMeta||row.meta.code!==enMeta.code)))return 'As versões PT e EN precisam ter o mesmo código de unidade.';
    if(paired.has(row.english))return 'O mesmo arquivo em inglês não pode ser vinculado a dois guias.';
    paired.add(row.english);
   }
  }
  if(draft.level==='basico'&&draft.english.some(f=>!paired.has(fileKey(f))))return 'Há arquivos em inglês sem par. Vincule-os aos guias correspondentes ou remova-os da seleção.';
  return '';
 }
 function pathFor(level,id,lang,file){return 'grammar/'+level+'/'+id+'_'+lang+'_'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-160);}
 async function publishRow(draft,row,{storage,insert,lookup,uuid=()=>crypto.randomUUID()}){
  const id=uuid(),planned=[],en=draft.english.find(f=>fileKey(f)===row.english),main=pathFor(draft.level,id,'main',row.file),english=en?pathFor(draft.level,id,'en',en):null;
  let inserting=false;
  try{
   for(const [path,file] of [[main,row.file],...(english?[[english,en]]:[])]){
    planned.push(path);const result=await storage.upload(path,file,{upsert:false});if(result.error)throw result.error;
   }
   inserting=true;
   const result=await insert({id,level:draft.level,sublevel:draft.sublevel,title:row.title.trim(),file_path:main,file_path_en:english,youtube_link:row.youtube.trim()||null});
   if(result.error)throw result.error;
   return {ok:true};
  }catch(error){
   if(inserting){
    // A connection can fail after INSERT committed. Never remove a potentially published guide.
    try{const result=await lookup(id);if(result.error)throw result.error;if(result.data)return {ok:true};}
    catch{return {ok:false,error:'Não foi possível confirmar o cadastro. Confira a lista antes de tentar novamente.'};}
   }
   try{if(planned.length){const cleanup=await storage.remove(planned);if(cleanup.error)throw cleanup.error;}}
   catch{return {ok:false,error:'Falha no envio; não foi possível confirmar a limpeza dos arquivos. Verifique o armazenamento.'};}
   return {ok:false,error:'Não foi possível enviar este material. Tente novamente.'};
  }
 }
 async function publish(draft,services,onProgress=()=>{}){
  const rows=[...draft.rows],failed=[];let success=0;
  for(let i=0;i<rows.length;i++){
   const row=rows[i];onProgress(i+1,rows.length);
   const result=await publishRow(draft,row,services);
   if(result.ok){
    success++;draft.rows=draft.rows.filter(r=>r!==row);
    if(row.english)draft.english=draft.english.filter(f=>fileKey(f)!==row.english);
   }else{row.error=result.error;failed.push(row);}
  }
  return {success,failed};
 }
 global.GrammarBatch={codedFile,newDraft,addFiles,autoPair,titleFromFile,pairKey,fileKey,validation,publishRow,publish,levels};
})(window);
