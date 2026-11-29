/* A single authored book, kept separate from individual grammar units. */
(function(global){
 'use strict';
 const key='grammar_textbook';
 const validPath=p=>typeof p==='string'&&/^grammar-books\/[a-f0-9-]{36}\.pdf$/.test(p);
 async function read(client){
  const {data,error}=await client.from('app_settings').select('value').eq('key',key).maybeSingle();
  if(error)throw error;
  if(!data?.value)return null;
  const book=JSON.parse(data.value);
  if(!validPath(book.path)||typeof book.name!=='string')throw Error('Invalid book metadata');
  return book;
 }
 async function write(client,book){
  const {error}=await client.from('app_settings').upsert({key,value:book?JSON.stringify(book):''},{onConflict:'key'});
  if(error)throw error;
 }
 async function removeFile(storage,path){
  try{const {error}=await storage.remove([path]);return !error;}catch{return false;}
 }
 async function publish(client,storage,file){
  if(!file||!file.name.toLowerCase().endsWith('.pdf')||file.size<5||
    await file.slice(0,5).text()!=='%PDF-')throw Error('Selecione um PDF válido.');
  const old=await read(client);
  const book={path:'grammar-books/'+crypto.randomUUID()+'.pdf',name:file.name};
  const {error}=await storage.upload(book.path,file,{contentType:'application/pdf',upsert:false});
  if(error)throw error;
  try{await write(client,book);}
  catch(error){
   // An interrupted response can still mean the setting was saved.
   let actual;
   try{actual=await read(client);}catch{throw Error('Não foi possível confirmar a publicação. Atualize a página antes de tentar novamente.');}
   if(actual?.path!==book.path){await removeFile(storage,book.path);throw error;}
  }
  return {book,cleanup:!old||old.path===book.path||await removeFile(storage,old.path)};
 }
 async function unpublish(client,storage){
  const old=await read(client);
  if(!old)return {cleanup:true};
  await write(client,null);
  return {cleanup:await removeFile(storage,old.path)};
 }
 async function signedDownload(storage,book,download=true){
  if(!book||!validPath(book.path))throw Error('Book unavailable');
  const {data,error}=await storage.createSignedUrl(book.path,600,download?{download:book.name}:undefined);
  if(error||!data?.signedUrl)throw error||Error('Book unavailable');
  return data.signedUrl;
 }
 function downloadFile(url,name){const link=document.createElement('a');link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();}
 global.GrammarBook={read,publish,unpublish,signedDownload,downloadFile,key};
})(window);
