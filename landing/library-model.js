(function(root){
'use strict';
const names=['D.C Grammar Guide — Basic','D.C Workbook — Basic','D.C Grammar Guide — Intermediate','D.C Workbook — Intermediate','D.C Grammar Guide — Advanced','D.C Workbook — Advanced'];
const bundles=[['Basic Combo',[0,1]],['Intermediate Combo',[2,3]],['Advanced Combo',[4,5]],['Grammar Guide Collection',[0,2,4]],['Workbook Collection',[1,3,5]],['Complete Collection',[0,1,2,3,4,5]]];
const mask=ids=>[...ids].reduce((n,i)=>n|(1<<i),0);
const items=m=>names.filter((_,i)=>m&(1<<i));
const code=m=>'DC-'+String(m).padStart(2,'0');
const name=m=>bundles.find(b=>mask(b[1])===m)?.[0]||items(m).join(' + ');
const money=n=>Number.isInteger(n)?(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'—';
const cents=s=>{if(!/^\d+(?:[.,]\d{1,2})?$/.test(s))throw Error('Informe um valor com até duas casas decimais.');const [a,b='']=s.replace(',','.').split('.');const n=Number(a)*100+Number(b.padEnd(2,'0'));if(!Number.isSafeInteger(n))throw Error('Valor inválido.');return n};
const safeUrl=s=>typeof s==='string'&&/^https:\/\/pay\.kiwify\.com\.br\/[A-Za-z0-9_-]+(?:\?[^\s]*)?$/.test(s);
const available=(config,q,c)=>Boolean(config?.published&&q&&c?.enabled&&safeUrl(c.checkout_url)&&c.kiwify_cents===q.total);
async function load(db){const [s,q]=await Promise.all([db.from('library_commercial_settings').select('*').eq('id',1).single(),db.from('library_commercial_quotes').select('*').order('mask')]);if(s.error||q.error||q.data?.length!==63)throw Error('Configuração comercial indisponível.');return {settings:s.data,quotes:new Map(q.data.map(x=>[x.mask,x]))}}
root.DCLibrary={names,bundles,mask,items,code,name,money,cents,safeUrl,available,load};
})(globalThis);
