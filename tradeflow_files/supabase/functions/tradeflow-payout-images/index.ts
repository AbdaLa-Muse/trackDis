/** TradeFlow payout screenshot service. Independent private storage, PIN-session checked. */
import { createClient } from 'npm:@supabase/supabase-js@2'
const BUCKET='tradeflow-payout-images',MAX=8*1024*1024
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'apikey,content-type,x-tradeflow-token,authorization','Cache-Control':'no-store','Vary':'Origin'}
function json(x:Record<string,unknown>,status=200){return new Response(JSON.stringify(x),{status,headers:{...cors,'Content-Type':'application/json; charset=utf-8'}})}
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x)
const origin=(x:unknown)=>x==='recorded'||x==='previous'
function sniff(bytes:Uint8Array){if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b))return 'image/png';if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';if(bytes.length>=12&&[82,73,70,70].every((b,i)=>bytes[i]===b)&&[87,69,66,80].every((b,i)=>bytes[i+8]===b))return 'image/webp';return null}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
 if(req.method!=='POST')return json({ok:false,error:'Method not allowed'},405)
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||Deno.env.get('TRADEFLOW_SUPABASE_SECRET_KEY')
 if(!url||!key)return json({ok:false,error:'Payout image service is not configured'},503)
 const token=req.headers.get('x-tradeflow-token')||''
 if(token.length<32||token.length>256)return json({ok:false,error:'Invalid or expired session'},401)
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
 try{
  const auth=await db.rpc('tradeflow_session_valid',{p_token:token})
  if(auth.error||auth.data!==true)return json({ok:false,error:'Invalid or expired session'},401)
  const bucket=await db.storage.getBucket(BUCKET)
  if(bucket.error)return json({ok:false,error:`Private Storage bucket ${BUCKET} is missing or inaccessible; apply the original v11.13.34 payout SQL bucket section.`},503)
  if(bucket.data.public)return json({ok:false,error:'Payout screenshot bucket must be private'},503)
  const type=req.headers.get('content-type')||''
  let body:Record<string,unknown>,form:FormData|null=null
  if(type.includes('multipart/form-data')){
   if(Number(req.headers.get('content-length')||0)>MAX+150000)return json({ok:false,error:'Image too large'},413)
   form=await req.formData()
   body={action:form.get('action'),source:form.get('source'),payout_id:form.get('payout_id')}
  }else if(type.includes('application/json')){body=await req.json()}else return json({ok:false,error:'Unsupported request format'},415)
  const action=body.action
  if(action==='list'){
   const r=await db.from('tradeflow_payout_screenshots').select('source,payout_id,storage_path,mime_type,updated_at').limit(2000)
   if(r.error)throw new Error('Screenshot metadata unavailable. Deploy v11.13.34 SQL.')
   const images=await Promise.all((r.data||[]).map(async x=>{
     const signed=await db.storage.from(BUCKET).createSignedUrl(x.storage_path,600)
     return {source:x.source,payout_id:x.payout_id,thumbnail_url:signed.error?null:signed.data.signedUrl}
   }))
   return json({ok:true,images})
  }
  if(!origin(body.source)||!uuid(body.payout_id))return json({ok:false,error:'Invalid payout source or ID'},400)
  const source=body.source,payout_id=body.payout_id
  const table=source==='recorded'?'tradeflow_master_payouts':'tradeflow_previous_payouts'
  const found=await db.from(table).select('id').eq('id',payout_id).maybeSingle()
  if(found.error)throw new Error('Payout lookup unavailable')
  if(!found.data)return json({ok:false,error:'Payout record not found'},404)
  const existing=await db.from('tradeflow_payout_screenshots').select('*').eq('source',source).eq('payout_id',payout_id).maybeSingle()
  if(existing.error)throw new Error('Cannot read screenshot metadata')
  if(action==='open'){
   if(!existing.data)return json({ok:false,error:'No screenshot for this payout'},404)
   const signed=await db.storage.from(BUCKET).createSignedUrl(existing.data.storage_path,300)
   if(signed.error)throw new Error('Could not open private screenshot: check private Storage object and Edge Function logs')
   return json({ok:true,url:signed.data.signedUrl})
  }
  if(action==='remove'){
   if(!existing.data)return json({ok:true,removed:false})
   const deleted=await db.storage.from(BUCKET).remove([existing.data.storage_path])
   if(deleted.error)throw new Error('Could not remove screenshot; record remains')
   const r=await db.from('tradeflow_payout_screenshots').delete().eq('source',source).eq('payout_id',payout_id).eq('storage_path',existing.data.storage_path)
   if(r.error)throw new Error('Image deleted but metadata cleanup failed; retry remove')
   return json({ok:true,removed:true})
  }
  if(action==='upload'){
   if(!form)return json({ok:false,error:'Image file upload required'},400)
   const file=form.get('file')
   if(!(file instanceof File)||file.size<12||file.size>MAX)return json({ok:false,error:'Image must be smaller than 8 MB'},400)
   if(!['image/png','image/jpeg','image/webp'].includes(file.type))return json({ok:false,error:'PNG, JPG or WebP required'},400)
   const bytes=new Uint8Array(await file.arrayBuffer()),kind=sniff(bytes)
   if(kind!==file.type)return json({ok:false,error:'Image content does not match file type'},400)
   const ext=kind==='image/png'?'png':kind==='image/jpeg'?'jpg':'webp'
   const path=`${source}/${payout_id}/${crypto.randomUUID()}.${ext}`
   const put=await db.storage.from(BUCKET).upload(path,bytes,{contentType:kind,upsert:false,cacheControl:'3600'})
   if(put.error)throw new Error('Payout screenshot upload failed: '+put.error.message)
   const write=await db.from('tradeflow_payout_screenshots').upsert({source,payout_id,storage_path:path,mime_type:kind,updated_at:new Date().toISOString()},{onConflict:'source,payout_id'})
   if(write.error){await db.storage.from(BUCKET).remove([path]);throw new Error('Screenshot metadata could not be saved: '+write.error.message)}
   if(existing.data?.storage_path&&existing.data.storage_path!==path)await db.storage.from(BUCKET).remove([existing.data.storage_path])
   return json({ok:true})
  }
  return json({ok:false,error:'Unknown action'},400)
 }catch(e){return json({ok:false,error:e instanceof Error?e.message:'Unexpected payout image error'},500)}
})
