/* Independent authored books by level and language; separate from individual units. */
(function(global){
 'use strict';
 const editions=Object.freeze([
  Object.freeze({id:'a1a2_en',level:'basico',range:'A1/A2',language:'en'}),
  Object.freeze({id:'a1a2_pt',level:'basico',range:'A1/A2',language:'pt'}),
  Object.freeze({id:'b1b2_en',level:'intermediario',range:'B1/B2',language:'en'}),
  Object.freeze({id:'c1plus_en',level:'avancado',range:'C1+',language:'en'})
 ]);
 const keyFor=id=>{
  if(!editions.some(e=>e.id===id))throw Error('Invalid book edition');
  return 'grammar_textbook_'+id;
 };
 const forLevel=level=>editions.filter(e=>e.level===level);
 const validPath=p=>typeof p==='string'&&/^grammar-books\/[a-f0-9-]{36}\.pdf$/.test(p);
 async function read(client,id){
  const key=keyFor(id);
  const {data,error}=await client.from('app_settings').select('value').eq('key',key).maybeSingle();
  if(error)throw error;
  if(!data?.value)return null;
  const book=JSON.parse(data.value);
  if(!validPath(book.path)||typeof book.name!=='string')throw Error('Invalid book metadata');
  return book;
 }
 async function write(client,id,book){
  const key=keyFor(id);
  const {error}=await client.from('app_settings').upsert({key,value:book?JSON.stringify(book):''},{onConflict:'key'});
  if(error)throw error;
 }
 async function removeFile(storage,path){
  try{const {error}=await storage.remove([path]);return !error;}catch{return false;}
 }
 async function publish(client,storage,file,id){
  keyFor(id);
  if(!file||!file.name.toLowerCase().endsWith('.pdf')||file.size<5||
    await file.slice(0,5).text()!=='%PDF-')throw Error('Selecione um PDF válido.');
  const old=await read(client,id);
  const book={path:'grammar-books/'+crypto.randomUUID()+'.pdf',name:file.name};
  const {error}=await storage.upload(book.path,file,{contentType:'application/pdf',upsert:false});
  if(error)throw error;
  try{await write(client,id,book);}
  catch(error){
   // An interrupted response can still mean the setting was saved.
   let actual;
   try{actual=await read(client,id);}catch{throw Error('Não foi possível confirmar a publicação. Atualize a página antes de tentar novamente.');}
   if(actual?.path!==book.path){await removeFile(storage,book.path);throw error;}
  }
  return {book,cleanup:!old||old.path===book.path||await removeFile(storage,old.path)};
 }
 async function unpublish(client,storage,id){
  const old=await read(client,id);
  if(!old)return {cleanup:true};
  await write(client,id,null);
  return {cleanup:await removeFile(storage,old.path)};
 }
 async function signedDownload(storage,book,download=true){
  if(!book||!validPath(book.path))throw Error('Book unavailable');
  const {data,error}=await storage.createSignedUrl(book.path,600,download?{download:book.name}:undefined);
  if(error||!data?.signedUrl)throw error||Error('Book unavailable');
  return data.signedUrl;
 }
 function downloadFile(url,name){const link=document.createElement('a');link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();}
 global.GrammarBook={read,publish,unpublish,signedDownload,downloadFile,editions,forLevel,keyFor};
})(window);
