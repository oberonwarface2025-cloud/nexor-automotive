import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json"}});
async function signatureOK(req:Request,id:string){const secret=Deno.env.get("MERCADOPAGO_WEBHOOK_SECRET");if(!secret)return true;const sig=req.headers.get("x-signature")??"",rid=req.headers.get("x-request-id")??"",parts=Object.fromEntries(sig.split(",").map(x=>{const [k,...v]=x.trim().split("=");return[k,v.join("=")];}));if(!parts.ts||!parts.v1)return false;const msg=`id:${id};request-id:${rid};ts:${parts.ts};`,key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]),bytes=new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(msg))),digest=[...bytes].map(x=>x.toString(16).padStart(2,"0")).join("");return digest.length===parts.v1.length&&[...digest].every((x,i)=>x===parts.v1[i]);}
Deno.serve(async req=>{
 if(req.method!=="POST")return reply({error:"Método não permitido."},405);
 try{
  const url=Deno.env.get("SUPABASE_URL")!,key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,token=Deno.env.get("MERCADOPAGO_ACCESS_TOKEN");if(!token)return reply({error:"MP não configurado"},503);
  const body=await req.json().catch(()=>({})),id=String(body?.data?.id??body?.id??new URL(req.url).searchParams.get("data.id")??"");if(!/^\d+$/.test(id))return reply({received:true});
  if(!await signatureOK(req,id))return reply({error:"Assinatura inválida"},401);
  const res=await fetch(`https://api.mercadopago.com/v1/payments/${id}`,{headers:{Authorization:`Bearer ${token}`}});if(!res.ok)return reply({error:"Falha ao consultar pagamento"},502);const payment=await res.json(),orderId=String(payment.external_reference??"");if(!orderId)return reply({received:true});
  const db=createClient(url,key,{auth:{persistSession:false}}),{data:o}=await db.from("orders").select("id,amount_cents,currency,status").eq("id",orderId).maybeSingle();if(!o)return reply({received:true});
  if(Math.round(Number(payment.transaction_amount??0)*100)!==o.amount_cents||payment.currency_id!==o.currency){await db.from("payment_events").upsert({event_key:`mp-payment:${id}:amount-mismatch`,order_id:o.id,mp_payment_id:id,status:String(payment.status??""),processing_status:"rejected",error_message:"Valor/moeda divergente",processed_at:new Date().toISOString()},{onConflict:"event_key",ignoreDuplicates:true});return reply({error:"Valor divergente"},409);}
  const status=String(payment.status??"pending"),eventKey=`mp-payment:${id}:${status}`;
  await db.from("payment_events").upsert({event_key:eventKey,order_id:o.id,mp_payment_id:id,status,processing_status:"processed",processed_at:new Date().toISOString()},{onConflict:"event_key",ignoreDuplicates:true});
  const map:Record<string,string>={approved:"approved",rejected:"rejected",cancelled:"cancelled",refunded:"refunded",charged_back:"chargeback"},next=map[status]??"pending";
  if(o.status!=="approved"||next==="refunded"||next==="chargeback"){const patch:Record<string,unknown>={status:next,status_detail:String(payment.status_detail??"").slice(0,500)||null,mp_payment_id:id};if(next==="approved")patch.paid_at=payment.date_approved??new Date().toISOString();const {error}=await db.from("orders").update(patch).eq("id",o.id);if(error)throw error;}
  return reply({received:true});
 }catch(e){console.error("mp-webhook",e);return reply({error:"Falha ao processar webhook"},500);}
});