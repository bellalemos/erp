import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

import { Support, Switcher } from "./Trial";
export type Profile = {
  role:string;email:string;id?:string;name?:string;plan?:string;enabled?:boolean;
  suspended?:boolean;ends?:string;rated?:boolean;requested?:string;
  choices?:{id:string;name:string;pending:boolean}[];
};
export const identity = createContext<Profile>({role:"",email:""});

type Member = {email:string;role:string;user_id:string|null;expires_at:string|null};

export async function workspace(action:string,email?:string,extra:Record<string,unknown>={}) {
  const {data,error} = await supabase.functions.invoke("workspace-access",{body:{action,email,workspace_id:sessionStorage.getItem("workspace"),...extra}});
  if (error || !data) throw new Error("Falha ao consultar o workspace. Tente novamente.");
  if (data.error) throw new Error(data.error);
  if (data.role==="blocked" && action!=="status") throw new Error("Acesso indisponível. Verifique o workspace selecionado.");
  return data;
}

export default function Workspace() {
  const me = useContext(identity);
  const admin = me.role === "admin";
  const [members,setMembers] = useState<Member[]>([]);
  const [email,setEmail] = useState("");
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  async function run(action:string,target?:string) {
    setBusy(true);
    setNotice("");
    try {
      if (action !== "list") {
        const outcome=await workspace(action,target);
        setNotice(outcome.existing?"Convite disponível no ERP. A pessoa deve entrar com a conta existente e selecionar a loja. Nenhum e-mail foi enviado.":action==="invite"?"Convite enviado. A autorização vale por 7 dias.":"Acesso revogado.");
        if (action==="invite") setEmail("");
      }
      setMembers((await workspace("list")).members);
    } catch(e) {
      setNotice((e as Error).message);
      if(action==="invite"){
        const result=await workspace("list").catch(()=>null);
        if(result?.members) setMembers(result.members);
      }
    }
    finally { setBusy(false); }
  }
  useEffect(()=>{ if(admin) void run("list"); },[admin]);
  return <section className="card-surface p-6 mb-6 space-y-4">
    <h2 className="font-heading font-semibold text-lg">Workspace · {me.name}</h2>
    <p className="text-sm">{me.email} · {admin?"Administrador":"Membro"}</p>
    <Switcher/>
    <Support/>
    {admin && <>
      <form className="flex flex-wrap gap-3" onSubmit={e=>{e.preventDefault();void run("invite",email);}}>
        <input required type="email" aria-label="E-mail do convidado" placeholder="E-mail do convidado" value={email}
          className="input-field flex-1 min-w-48" onChange={e=>setEmail(e.target.value)}/>
        <button disabled={busy} className="btn-primary text-sm">Enviar convite</button>
      </form>
      <p className="text-sm text-on-surface-muted">Membros podem consultar e editar os dados da loja. Apenas o administrador gerencia acessos.</p>
      {notice && <p role="status" className="text-sm font-medium">{notice}</p>}
      <ul className="divide-y">{members.map(m=><li key={m.email} className="flex flex-wrap gap-3 items-center py-3 text-sm">
        <span className="flex-1 break-all">{m.email}</span>
        <span className="chip chip-info">{m.role==="admin"?"Administrador":m.user_id?"Ativo":Date.parse(m.expires_at!)<Date.now()?"Expirado":"Pendente"}</span>
        {m.role!=="admin" && <>
          {!m.user_id && <button disabled={busy} className="text-primary" onClick={()=>run("invite",m.email)}>Reenviar</button>}
          <button disabled={busy} className="text-error" onClick={()=>{if(confirm("Revogar o acesso de "+m.email+"?")) void run("revoke",m.email);}}>Revogar</button>
        </>}
      </li>)}</ul>
    </>}
  </section>;
}
