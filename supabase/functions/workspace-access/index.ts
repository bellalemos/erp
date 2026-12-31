import { createClient } from "npm:@supabase/supabase-js@2";
const url = Deno.env.get("SUPABASE_URL")!;
const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false }
});
const redirectTo = "https://erp.studiobeweb.com/definir-senha";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Cache-Control": "no-store"
};
const reply = (data: object, status = 200) => Response.json(data, { status, headers });
const denied = () => reply({error:"Acesso restrito ao workspace."},403);
const members = () => db.from("erp_members");

async function digest(code:string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return Array.from(new Uint8Array(hash), n=>n.toString(16).padStart(2,"0")).join("");
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", {headers});
  if (req.method !== "POST") return denied();
  try {
    const {action,email:target,code} = await req.json();
    if (action==="redeem") {
      // Only a single-use capability sent to the invited mailbox can create this account.
      if(typeof code!=="string" || !/^[0-9a-f]{64}$/.test(code)) return denied();
      const {data:invitation,error} = await members().update({invite_digest:null})
        .eq("invite_digest",await digest(code)).eq("role","member").is("user_id",null)
        .gt("expires_at",new Date().toISOString()).select("email").maybeSingle();
      if(error || !invitation) return denied();
      const {data,error:failed}=await db.auth.admin.generateLink({type:"invite",email:invitation.email});
      if(failed || !data.properties?.hashed_token) return reply({error:"Conta já cadastrada ou convite indisponível. Solicite ajuda ao administrador."});
      return reply({token_hash:data.properties.hashed_token});
    }
    const token = req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return denied();
    const {data:{user},error} = await db.auth.getUser(token);
    if (error || !user?.email_confirmed_at || !user.email) return denied();

    const now = new Date().toISOString();
    const {data:me,error:check} = await members().select("role").eq("user_id",user.id).maybeSingle();
    if (check) throw check;
    if (action === "status" || action === "accept") {
      if (me) return reply({role:me.role,email:user.email});
      const pending = action === "accept"
        ? members().update({user_id:user.id,expires_at:null}).select("role")
        : members().select("role");
      const query = pending;
      const {data,error} = await query.eq("email",user.email.toLowerCase()).is("user_id",null)
        .gt("expires_at",now).maybeSingle();
      if (error) throw error;
      return reply({role: data ? (action==="accept" ? "member":"pending") : "blocked",email:user.email});
    }
    if (me?.role !== "admin") return denied();
    if (action === "list") {
      const {data,error} = await members().select("email,role,user_id,expires_at").order("email");
      if (error) throw error;
      return reply({members:data});
    }
    const email = String(target||"").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length>254) return denied();
    if (action==="revoke") {
      const {error} = await members().delete().eq("email",email).eq("role","member");
      if (error) throw error;
      return reply({ok:true});
    }
    if (!["invite","link"].includes(action)) return denied();
    const {data:existing,error:lookup} = await members().select("user_id").eq("email",email).maybeSingle();
    if (lookup) throw lookup;
    if (existing?.user_id) return reply({error:"Este e-mail já tem acesso."});
    const expires_at = new Date(Date.now()+7*86400000).toISOString();
    const secret=crypto.randomUUID().replaceAll("-","")+crypto.randomUUID().replaceAll("-","");
    const invite_digest=action==="link"?await digest(secret):null;
    const {error:write} = existing
      ? await members().update({invite_digest,expires_at,invited_by:user.id}).eq("email",email).is("user_id",null)
      : await members().insert({email,invite_digest,expires_at,invited_by:user.id});
    if (write) throw write;
    if (action==="link") return reply({url:"https://erp.studiobeweb.com/convite#codigo="+secret});
    let {error:send} = await db.auth.admin.inviteUserByEmail(email,{redirectTo});
    if (send && ["email_exists","user_already_exists"].includes(send.code||"")) {
      const client = createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false}});
      send=(await client.auth.resetPasswordForEmail(email,{redirectTo})).error;
    }
    if (send) {
      if (!existing) await members().delete().eq("email",email).eq("expires_at",expires_at).is("user_id",null);
      return reply({error:send.status===429?"Limite de envio atingido. Tente mais tarde.":"Falha no envio. Verifique o SMTP do Supabase e tente novamente."});
    }
    return reply({ok:true});
  } catch {
    return reply({error:"Não foi possível concluir a operação."},500);
  }
});
