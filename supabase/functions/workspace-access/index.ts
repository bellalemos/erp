import { createClient } from "npm:@supabase/supabase-js@2";
const url = Deno.env.get("SUPABASE_URL")!;
const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false }
});
const redirectTo = "https://erp.studiobeweb.com/definir-senha";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-workspace-id, apikey, content-type, x-client-info",
  "Cache-Control": "no-store"
};
const reply = (data: object, status = 200) => Response.json(data, { status, headers });
const denied = () => reply({error:"Acesso restrito ao workspace."},403);

Deno.serve(async req => {
  if(req.method==="OPTIONS") return new Response("ok",{headers});
  if(req.method!=="POST") return denied();
  try {
    const jwt=req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if(!jwt) return denied();
    const {data:{user},error}=await db.auth.getUser(jwt);
    if(error || !user?.email_confirmed_at || !user.email) return denied();
    const input=await req.json();
    if(typeof input?.action!=="string") return denied();
    const {data,error:failure}=await db.rpc("erp_workspace_api",{actor:user.id,input});
    if(failure) return denied();
    if(input.action!=="invite" || data.error) return reply(data);
    const email=String(input.email).trim().toLowerCase();
    if(data.existing) return reply({ok:true,existing:true});
    const {error:send}=await db.auth.admin.inviteUserByEmail(email,{redirectTo});
    if(send) return reply({error:send.status===429?"Limite de envio atingido. Tente mais tarde.":"Convite pendente. O Supabase não conseguiu enviar o e-mail. Verifique o SMTP."});
    return reply({ok:true});
  } catch {
    return reply({error:"Não foi possível concluir a operação."},500);
  }
});
