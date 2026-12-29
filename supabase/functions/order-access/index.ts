import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const corsFor = (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  const allowed = new Set(["https://nexorlauncher.lovable.app", Deno.env.get("APP_URL") ?? ""]);
  const allowOrigin = allowed.has(origin) ? origin : (Deno.env.get("APP_URL") ?? "https://nexorlauncher.lovable.app");
  return { "Access-Control-Allow-Origin": allowOrigin, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
};
const reply=(req:Request,data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsFor(req),"Content-Type":"application/json"}});
const hash=async(s:string)=>{const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");};
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsFor(req)});if(req.method!=="POST")return reply(req,{error:"Método não permitido"},405);
 try{
  const {order_id,access_token}=await req.json();if(!order_id||!access_token)return reply(req,{error:"Acesso inválido"},400);
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}}),digest=await hash(String(access_token));
  const {data:o}=await db.from("orders").select("id,status,product_id,amount_cents,currency,mp_payment_id").eq("id",order_id).eq("order_access_token_hash",digest).maybeSingle();if(!o)return reply(req,{error:"Pedido não encontrado ou link inválido"},404);
  // Fallback: consulta o pagamento diretamente no Mercado Pago enquanto o webhook ainda não atualizou o pedido.
  if(o.status==="pending" && o.mp_payment_id){
   const mpToken=Deno.env.get("MERCADOPAGO_ACCESS_TOKEN");
   if(mpToken){
    const paymentResponse=await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(o.mp_payment_id))}`,{headers:{Authorization:`Bearer ${mpToken}`}});
    if(paymentResponse.ok){
     const payment=await paymentResponse.json();
     const valid=String(payment.external_reference??"")===String(o.id) && Math.round(Number(payment.transaction_amount??0)*100)===o.amount_cents && payment.currency_id===o.currency;
     if(valid){
      const map:Record<string,string>={approved:"approved",rejected:"rejected",cancelled:"cancelled",refunded:"refunded",charged_back:"chargeback"};
      const next=map[String(payment.status??"")]??"pending";
      if(next!=="pending"){
       const patch:Record<string,unknown>={status:next,status_detail:String(payment.status_detail??"").slice(0,500)||null,mp_payment_id:String(payment.id)};
       if(next==="approved")patch.paid_at=payment.date_approved??new Date().toISOString();
       const {error:updateError}=await db.from("orders").update(patch).eq("id",o.id);
       if(updateError)throw updateError;
       o.status=next;
      }
     }
    }
   }
  }
  if(o.status!=="approved")return reply(req,{status:o.status,approved:false});
  const {data:p}=await db.from("products").select("current_version_id").eq("id",o.product_id).single();if(!p?.current_version_id)return reply(req,{status:"approved",approved:true,download_url:null});
  const {data:v}=await db.from("product_versions").select("storage_path,file_name").eq("id",p.current_version_id).eq("product_id",o.product_id).eq("status","published").single();if(!v)return reply(req,{status:"approved",approved:true,download_url:null});
  const {data:signed,error}=await db.storage.from("nexor-apk").createSignedUrl(v.storage_path,900,{download:v.file_name});if(error)throw error;
  return reply(req,{status:"approved",approved:true,download_url:signed.signedUrl,download_expires_in:900});
 }catch(e){console.error("order-access",e);return reply(req,{error:"Não foi possível consultar pedido"},500);}
});