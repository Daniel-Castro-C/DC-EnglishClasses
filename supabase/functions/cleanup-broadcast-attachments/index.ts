// Automatic retention of expired communication attachments. No arbitrary
// deletion endpoint: database selects the only eligible paths.
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return json({error:"method"},405);
 const token=req.headers.get("x-cleanup-token");
 if(!token||token.length!==72)return json({error:"unauthorized"},401);
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)return json({error:"configuration"},500);
 const headers={"Content-Type":"application/json","apikey":key,"Authorization":"Bearer "+key};
 let dryRun=true;
 try{const body=await req.json();if(typeof body.dry_run!=="boolean")return json({error:"invalid request"},400);dryRun=body.dry_run;}catch{return json({error:"invalid request"},400);}
 try{
  const candidates=await fetch(url+"/rest/v1/rpc/portal_broadcast_cleanup_candidates",{method:"POST",headers,body:JSON.stringify({p_token:token})});
  if(!candidates.ok)return json({error:"candidate check failed"},candidates.status===401||candidates.status===403?401:502);
  const rows=await candidates.json();
  if(!Array.isArray(rows)||rows.some(r=>typeof r.path!=="string"||!/^comunicados\/(?:v20\/[^/]+|[0-9]+_[^/]+)$/.test(r.path)))return json({error:"invalid candidates"},500);
  const paths=[...new Set<string>(rows.map(r=>r.path))];
  if(dryRun||!paths.length)return json({eligible:paths.length,removed:0,dry_run:dryRun});
  const removed=await fetch(url+"/storage/v1/object/materiais",{method:"DELETE",headers,body:JSON.stringify({prefixes:paths})});
  if(!removed.ok)return json({error:"storage cleanup failed",eligible:paths.length},502);
  const result=await removed.json();
  if(!Array.isArray(result))return json({error:"unexpected storage response"},502);
  return json({eligible:paths.length,removed:result.length,dry_run:false},result.length===paths.length?200:502);
 }catch{return json({error:"cleanup failed"},502);}
});
