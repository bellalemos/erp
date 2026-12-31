import { useContext, useState } from "react";
import { CheckCircle, Headphones, Store } from "lucide-react";
import { identity, workspace, type Profile } from "./Workspace";
import { supabase } from "./integrations/supabase/client";

const destination = "bellalemos.midias@gmail.com";
function compose(me:Profile, subject:string, message:string) {
  return "mailto:"+destination+"?subject="+encodeURIComponent(subject+" · "+me.name)+"&body="+
    encodeURIComponent(message+"\n\nWorkspace: "+me.name+" ("+me.id+")\nContato: "+me.email);
}
export function Switcher() {
  const me=useContext(identity);
  if(!me.choices || me.choices.length<2) return null;
  return <label className="block my-3 text-sm">Trocar workspace
    <select className="input-field mt-1" value={me.id} onChange={event=>{
      sessionStorage.setItem("workspace",event.target.value);
      location.assign("/");
    }}>
      {me.choices.map(item=><option key={item.id} value={item.id}>{item.name}{item.pending?" · Convite":""}</option>)}
    </select>
  </label>;
}

export function Support(){
  const me=useContext(identity);
  const [text,setText]=useState("");
  const [sent,setSent]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  return <details className="text-sm">
    <summary className="cursor-pointer font-semibold text-primary">Suporte 24/7</summary>
    <p className="my-2">Registre um chamado a qualquer hora. Não envie senhas ou dados de clientes.</p>
    {sent ? <p role="status">Chamado registrado. <a className="underline text-primary" href={sent}>Enviar também para {destination}</a></p> :
      <form className="space-y-2" onSubmit={async e=>{
        e.preventDefault();setBusy(true);
        try {
          await workspace("support",undefined,{message:text});
          setSent(compose(me,"Suporte ERP",text));
        }catch{setError("Não foi possível registrar. Envie um e-mail para "+destination);}
        finally{setBusy(false);}
      }}>
        <textarea className="input-field" aria-label="Descreva o problema" placeholder="O que aconteceu?" value={text} onChange={e=>setText(e.target.value)} required maxLength={1200}/>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy||!text.trim()} className="btn-primary">Registrar chamado</button>
      </form>}
  </details>;
}
const plans=[
  {id:"gestao",name:"Gestão",icon:Headphones,description:"Controle de vendas, estoque e financeiro com suporte 24/7."},
  {id:"site",name:"Site + Estoque",icon:Store,description:"Tudo do Gestão, mais um site para seus clientes integrado ao catálogo e ao estoque."}
];

export function Expired(){
  const me=useContext(identity);
  const [score,setScore]=useState(0);
  const [message,setMessage]=useState("");
  const [offer,setOffer]=useState(!!me.rated || !!me.requested || me.plan!=="trial");
  const [requested,setRequested]=useState(me.requested);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function save(plan?:string){
    setBusy(true);setError("");
    try {
      if(plan){
        await workspace("subscribe",undefined,{plan});
        setRequested(plan);
      }else{
        await workspace("feedback",undefined,{score,message});
        setOffer(true);
      }
    }catch{setError("Falha ao registrar. Tente novamente.");}
    finally{setBusy(false);}
  }
  const selected=plans.find(p=>p.id===requested);
  return <main className="min-h-screen bg-background grid place-items-center p-5">
    <section className="w-full max-w-3xl card-surface p-6 md:p-10 space-y-6">
      <div className="flex justify-between items-center gap-3">
        <span className="text-primary font-semibold break-all">{me.name}</span>
        <button className="text-sm" onClick={()=>supabase.auth.signOut({scope:"local"})}>Sair</button>
      </div>
      <Switcher/>
      <h1 className="text-3xl font-heading font-bold">{me.suspended?"Workspace suspenso":me.plan==="trial"?"Seu mês de experiência terminou":"Sua assinatura terminou"}</h1>
      <p>O acesso às operações está pausado. Seus registros foram preservados.</p>
      {!me.suspended && (!offer ? <section className="space-y-4">
        <h2 className="text-lg font-semibold">Como foi usar o ERP?</h2>
        <div className="flex gap-2">{[1,2,3,4,5].map(n=>
          <button key={n} aria-pressed={score===n} onClick={()=>setScore(n)} className={score===n?"btn-primary":"btn-secondary"}>{n}</button>)}</div>
        <p className="text-sm text-on-surface-muted">1 · Muito ruim até 5 · Excelente</p>
        <label className="block">Como podemos melhorar?
          <textarea rows={3} className="input-field mt-2" maxLength={2000} value={message} onChange={e=>setMessage(e.target.value)} placeholder="Conte o que fez falta na sua rotina."/>
        </label>
        <div className="flex flex-wrap gap-4">
          <button className="btn-primary disabled:opacity-50" disabled={!score||busy} onClick={()=>save()}>Enviar avaliação</button>
          <button disabled={busy} onClick={()=>setOffer(true)}>Pular avaliação</button>
        </div>
      </section> : <section className="space-y-4">
        <h2 className="text-xl font-semibold">Continue com a sua loja</h2>
        <div className="grid sm:grid-cols-2 gap-4">{plans.map(p=>
          <article key={p.id} className="border rounded-xl p-5 flex flex-col gap-3">
            <p.icon className="text-primary"/>
            <h3 className="font-bold text-lg">{p.name}</h3>
            <p className="flex-1 text-sm">{p.description}</p>
            {me.role==="admin" && <button className="btn-primary" disabled={busy||requested===p.id} onClick={()=>save(p.id)}>{requested===p.id?"Solicitado":"Solicitar assinatura"}</button>}
          </article>)}</div>
        <p className="text-sm">{me.role==="admin"?"Valores sob consulta. A solicitação não gera cobrança automática.":"Peça ao administrador do workspace para solicitar uma assinatura."}</p>
        {selected && <p role="status" className="flex gap-2 bg-emerald-50 p-4 rounded-xl text-sm"><CheckCircle size={18}/>Solicitação registrada. <a className="underline" href={compose(me,"Assinatura "+selected.name,"Quero receber a proposta do plano "+selected.name+".")}>Enviar por e-mail</a></p>}
      </section>)}
      {error && <p role="alert">{error}</p>}
      <Support/>
    </section>
  </main>;
}
