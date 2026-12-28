// Decode the static landing route payload without executing scripts or accessing the network.
export function landingPage(source,route){
 const match=source.match(/const pages=(\{[\s\S]*?\});if\(Object\.prototype\.hasOwnProperty\.call\(pages,p\)\)/);
 if(!match)throw new Error('Landing route payload not found');
 const pages=JSON.parse(match[1].replace(/("(?:\\.|[^"\\])*")|([{,])\s*([A-Za-z_$][\w$]*)\s*:/g, (token,string,separator,key)=>string?token:separator+JSON.stringify(key)+':'));
 if(typeof pages[route]!=='string')throw new Error('Landing route not found: '+route);
 return pages[route];
}
export const classesPage=source=>landingPage(source,'classes');
export function sharedAvailabilityForm(html){
 const match=html.match(/<form id="availability-form"(?: data-source="landing")?>[\s\S]*?<\/form>\s*<div id="success"[\s\S]*?<\/div>/);
 if(!match)throw new Error('Availability form not found');
 return match[0];
}
