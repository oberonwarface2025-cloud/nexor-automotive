import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":Deno.env.get("APP_URL")??"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}});
const hash=async(s:string)=>{const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");};
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});if(req.method!=="POST")return reply({error:"Método não permitido"},405);
 try{
  const {order_id,access_token}=await req.json();if(!order_id||!access_token)return reply({error:"Acesso inválido"},400);
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}}),digest=await hash(String(access_token));
  const {data:o}=await db.from("orders").select("id,status,product_id").eq("id",order_id).eq("order_access_token_hash",digest).maybeSingle();if(!o)return reply({error:"Pedido não encontrado ou link inválido"},404);
  if(o.status!=="approved")return reply({status:o.status,approved:false});
  const {data:p}=await db.from("products").select("current_version_id").eq("id",o.product_id).single();if(!p?.current_version_id)return reply({status:"approved",approved:true,download_url:null});
  const {data:v}=await db.from("product_versions").select("storage_path,file_name").eq("id",p.current_version_id).eq("product_id",o.product_id).eq("status","published").single();if(!v)return reply({status:"approved",approved:true,download_url:null});
  const {data:signed,error}=await db.storage.from("nexor-apk").createSignedUrl(v.storage_path,900,{download:v.file_name});if(error)throw error;
  return reply({status:"approved",approved:true,download_url:signed.signedUrl,download_expires_in:900});
 }catch(e){console.error("order-access",e);return reply({error:"Não foi possível consultar pedido"},500);}
});