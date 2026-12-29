import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const corsFor = (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  const allowed = new Set(["https://nexorlauncher.lovable.app", Deno.env.get("APP_URL") ?? ""]);
  const allowOrigin = allowed.has(origin) ? origin : (Deno.env.get("APP_URL") ?? "https://nexorlauncher.lovable.app");
  return { "Access-Control-Allow-Origin": allowOrigin, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-api-version", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Vary": "Origin" };
};
const reply=(req:Request,data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsFor(req),"Content-Type":"application/json"}});
const hash=async(s:string)=>{const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");};
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsFor(req)});
 try{
  const url=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!key)return reply(req,{error:"Banco de pagamentos não configurado no servidor."},503);
  const db=createClient(url,key,{auth:{persistSession:false}});
  if(req.method==="GET"){
   const {data:p,error:pe}=await db.from("products").select("name,description,price_cents,currency,active").eq("slug","nexor-launcher").eq("active",true).single();
   if(pe||!p)return reply(req,{error:"Produto indisponível para compra."},404);
   return reply(req,{product:p});
  }
  if(req.method!=="POST")return reply(req,{error:"Método não permitido."},405);
  const token=Deno.env.get("MERCADOPAGO_ACCESS_TOKEN");
  if(!token)return reply(req,{error:"Integração de pagamentos não configurada no servidor."},503);
  const body=await req.json(), email=String(body.email??"").trim().toLowerCase(), method=body.method;
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!["pix","card"].includes(method))return reply(req,{error:"Informe e-mail válido e forma de pagamento."},400);
  const {data:p,error:pe}=await db.from("products").select("id,name,description,price_cents,currency,active,current_version_id").eq("slug","nexor-launcher").eq("active",true).single();
  if(pe||!p?.current_version_id||!p.price_cents||p.price_cents<1)return reply(req,{error:"Produto indisponível para compra."},409);
  const {data:c,error:ce}=await db.from("customers").upsert({email},{onConflict:"email"}).select("id").single();if(ce||!c)throw new Error("Falha ao registrar comprador.");
  const access=crypto.randomUUID()+crypto.randomUUID(), tokenHash=await hash(access);
  const {data:o,error:oe}=await db.from("orders").insert({customer_id:c.id,product_id:p.id,product_name_snapshot:p.name,amount_cents:p.price_cents,currency:p.currency||"BRL",order_access_token_hash:tokenHash,status:"pending"}).select("id,amount_cents,currency").single();
  if(oe||!o)throw new Error("Falha ao criar pedido.");
  const app=(Deno.env.get("APP_URL")??req.headers.get("origin")??"").replace(/\/$/,"");
  if(!app.startsWith("https://")){await db.from("orders").update({status:"rejected",status_detail:"APP_URL HTTPS ausente"}).eq("id",o.id);return reply(req,{error:"Configure APP_URL com HTTPS."},503);}
  const notify=`${url}/functions/v1/mercadopago-webhook`, amount=Number((o.amount_cents/100).toFixed(2));
  let response:Response;
  if(method==="pix"){
   response=await fetch("https://api.mercadopago.com/v1/payments",{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json","X-Idempotency-Key":o.id},body:JSON.stringify({transaction_amount:amount,description:p.name,payment_method_id:"pix",payer:{email},external_reference:o.id,notification_url:notify})});
  }else{
   response=await fetch("https://api.mercadopago.com/checkout/preferences",{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({items:[{id:p.id,title:p.name,description:p.description,quantity:1,currency_id:o.currency,unit_price:amount}],payer:{email},external_reference:o.id,notification_url:notify,back_urls:{success:`${app}/comprar?order_id=${o.id}&access_token=${access}`,pending:`${app}/comprar?order_id=${o.id}&access_token=${access}`,failure:`${app}/comprar?order_id=${o.id}&access_token=${access}`},auto_return:"approved",payment_methods:{excluded_payment_types:[{id:"ticket"},{id:"bank_transfer"},{id:"atm"},{id:"account_money"}]}})});
  }
  const mp=await response.json();if(!response.ok){await db.from("orders").update({status:"rejected",status_detail:String(mp.message??"Mercado Pago error").slice(0,500)}).eq("id",o.id);return reply(req,{error:"Mercado Pago não conseguiu iniciar a cobrança. Confira as credenciais."},502);}
  if(method==="pix"){await db.from("orders").update({mp_payment_id:String(mp.id)}).eq("id",o.id);return reply(req,{method,order_id:o.id,access_token:access,qr_code:mp.point_of_interaction?.transaction_data?.qr_code??null,qr_code_base64:mp.point_of_interaction?.transaction_data?.qr_code_base64??null,expires_at:mp.date_of_expiration??null,status:mp.status});}
  await db.from("orders").update({mp_preference_id:String(mp.id)}).eq("id",o.id);return reply(req,{method,order_id:o.id,access_token:access,checkout_url:mp.init_point,sandbox_checkout_url:mp.sandbox_init_point??null});
 }catch(e){console.error("create-checkout",e);return reply(req,{error:e instanceof Error?e.message:"Erro interno."},500);}
});