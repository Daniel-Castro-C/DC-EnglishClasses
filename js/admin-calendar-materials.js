/* Scoped material changes, independent from calendar drafts. */
(function(global){
 'use strict';
 const shared=(group,r)=>Boolean(group&&r.type!=='rep'&&r.file_path?.startsWith('turmas/'));
 function targets(lessons,anchor,{groupId=null,date=null,studentId=null}={}){
  const collective=shared(groupId,anchor);
  return (lessons||[]).filter(l=>l.archived_year==null&&l.lesson_date===date&&(groupId?l.group_id===groupId:l.student_id===studentId)).flatMap(l=>(l.resources||[]).filter(r=>collective?r.file_path===anchor.file_path&&r.type===anchor.type:r.id===anchor.id&&r.file_path===anchor.file_path).map(r=>({id:r.id,lessonId:l.id,studentId:l.student_id,path:r.file_path,type:r.type})));
 }
 async function readTargets(client,anchor,scope){
  let q=client.from('lessons').select('id,student_id,group_id,lesson_date,archived_year,resources(id,file_path,type)').eq('lesson_date',scope.date).is('archived_year',null);
  q=scope.groupId?q.eq('group_id',scope.groupId):q.eq('student_id',scope.studentId);
  const {data,error}=await q;if(error)throw error;
  const rows=targets(data,anchor,scope);
  if(!rows.some(r=>r.id===anchor.id))throw Error('O material mudou. Recarregue os dados.');
  return rows;
 }
 const signature=rows=>JSON.stringify(rows.map(r=>[r.id,r.lessonId,r.path,r.type]).sort((a,b)=>a[0].localeCompare(b[0])));
 async function change(client,anchor,scope,expected,{mode,name,file,uuid=()=>crypto.randomUUID()}){
  if(!['edit','delete'].includes(mode)||mode==='edit'&&!name?.trim())throw Error('Informe o nome do material.');
  if(!expected?.length)throw Error('Nenhum vínculo selecionado.');
  // Check the exact recipients and old path again before changing anything.
  const fresh=await readTargets(client,anchor,scope);
  if(signature(fresh)!==signature(expected))throw Error('Os vínculos mudaram. Recarregue os dados.');
  const updates={name:name?.trim()};
  if(mode==='edit'&&file){
   if(!file.size)throw Error('Selecione um arquivo válido.');
   const first=fresh[0],prefix=shared(scope.groupId,anchor)?'turmas/'+scope.groupId:first.studentId+'/'+first.lessonId;
   const path=prefix+'/'+uuid()+'_'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
   const {error}=await client.storage.from('materiais').upload(path,file,{upsert:false});if(error)throw error;
   updates.file_path=path;
  }
  // One database statement, scoped by IDs, old path, type and lesson IDs.
  // Never remove the physical file directly; the existing deferred cleanup
  // trigger queues it only after the final reference has been detached.
  let q=mode==='delete'?client.from('resources').delete():client.from('resources').update(updates);
  const {data,error}=await q.in('id',fresh.map(r=>r.id)).in('lesson_id',fresh.map(r=>r.lessonId)).eq('file_path',anchor.file_path).eq('type',anchor.type).select('id');
  if(error)throw error;
  if(data?.length!==fresh.length)throw Error('Alguns vínculos mudaram durante a operação. Confira os materiais atualizados antes de repetir.');
  return fresh.length;
 }
 global.PortalCalendarMaterials={shared,targets,readTargets,change};
})(window);
