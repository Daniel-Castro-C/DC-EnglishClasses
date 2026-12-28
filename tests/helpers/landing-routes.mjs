// Decode the static landing route payload without executing scripts or accessing the network.
export function classesPage(source){
 const match=source.match(/const pages=(\{[\s\S]*?\});if\(Object\.prototype\.hasOwnProperty\.call\(pages,p\)\)/);
 if(!match)throw new Error('Landing route payload not found');
 const pages=JSON.parse(match[1].replace(/("(?:\\.|[^"\\])*")|([{,])\s*([A-Za-z_$][\w$]*)\s*:/g, (token,string,separator,key)=>string?token:separator+JSON.stringify(key)+':'));
 if(typeof pages.classes!=='string')throw new Error('Classes route not found');
 return pages.classes;
}
export function sharedAvailabilityForm(html){
 const match=html.match(/<form id="availability-form"(?: data-source="landing")?>[\s\S]*?<\/form>\s*<div id="success"[\s\S]*?<\/div>/);
 if(!match)throw new Error('Availability form not found');
 return match[0];
}
