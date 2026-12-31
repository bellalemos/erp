import { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { supabase } from "@/integrations/supabase/client";
import { identity, type Profile, workspace } from "./Workspace";
import { Expired } from "./Trial";
import App from "./App.tsx";
import "./index.css";

const callback = "/definir-senha";
const linkError = /error(_code)?=/.test(location.hash+location.search);
const fromLink = !linkError && !/type=signup/.test(location.hash) && (location.pathname===callback || /type=(invite|recovery)/.test(location.hash));
const titles = {create:"Criar workspace",login:"Entrar no ERP",forgot:"Recuperar senha",invite:"Criar conta por convite",password:"Definir senha"};

function SessionGate() {
  const [user,setUser] = useState<string|null>();
  const [profile,setProfile] = useState<Profile>();
  const [mode,setMode] = useState<keyof typeof titles>(fromLink?"password":"login");
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState(linkError?"Link inválido ou expirado. Solicite um novo e-mail.":"");
  useEffect(()=>{
    const {data} = supabase.auth.onAuthStateChange((event,session)=>{
      if(event==="PASSWORD_RECOVERY") setMode("password");
      if(!session) {
        sessionStorage.removeItem("workspace");
        setProfile(undefined);
        if(event==="SIGNED_OUT") setMode("login");
      }
      setUser(session?.user.id??null);
    });
    return ()=>data.subscription.unsubscribe();
  },[]);
  useEffect(()=>{
    if(!user) return;
    let live=true;
    async function refresh(){
      try {
        const me = await workspace("status");
        if(!live) return;
        const active=sessionStorage.getItem("workspace");
        if(me.id) sessionStorage.setItem("workspace",me.id);
        if(active && me.id && active!==me.id) {location.replace("/");return;}
        setProfile(me);
        if(me.role==="pending" && fromLink) setMode("password");
      } catch {
        if(live) setProfile({role:"offline",email:""});
      }
    }
    void refresh();
    const timer=setInterval(refresh,60000);
    window.addEventListener("focus",refresh);
    return ()=>{live=false;clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[user]);

  useEffect(()=>{
    if(!profile?.ends || !profile.enabled) return;
    const remaining=Date.parse(profile.ends)-Date.now();
    if(remaining>2147483647) return;
    const timer=setTimeout(()=>setProfile(prev=>prev?{...prev,enabled:false}:prev),Math.max(0,remaining));
    return ()=>clearTimeout(timer);
  },[profile]);

  async function back(){
    if(user) await supabase.auth.signOut({scope:"local"});
    history.replaceState(null,"","/");
    setMode("login");setNotice("");
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    const email=String(form.get("email")??"").trim();
    const password=String(form.get("password")??"");
    setNotice("");setBusy(true);
    try {
      if(mode==="create"){
        const name=String(form.get("name")).trim();
        if(name.length<2){setNotice("Informe o nome do workspace.");return;}
        if(password!==form.get("repeat")){setNotice("As senhas precisam ser iguais.");return;}
        const {error}=await supabase.auth.signUp({email,password,options:{
          emailRedirectTo:"https://erp.studiobeweb.com/",
          data:{workspace_name:name}
        }});
        if(error){setNotice(error.status===429?"Limite de envio atingido. Tente mais tarde.":"Não foi possível cadastrar ou enviar a confirmação. Confira o e-mail ou fale com o suporte.");return;}
        setMode("login");
        setNotice("Confira seu e-mail para confirmar a conta e iniciar o teste. Se já tem conta, entre com sua senha.");
      } else if(mode==="login"){
        const {error}=await supabase.auth.signInWithPassword({email,password});
        if(error) setNotice("Confira o e-mail e a senha ou solicite um convite.");
      } else if(mode==="password" && user){
        if(password!==form.get("repeat")) {setNotice("As senhas precisam ser iguais.");return;}
        const {error}=await supabase.auth.updateUser({password});
        if(error){setNotice("Não foi possível salvar. Use uma senha diferente ou solicite outro link.");return;}
        const me=await workspace(profile?.role==="pending"?"accept":"status");
        history.replaceState(null,"","/");
        setProfile(me);setMode("login");
      } else {
        const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:"https://erp.studiobeweb.com"+callback});
        setNotice(error?"Não foi possível enviar o e-mail. Tente mais tarde.":"Se o e-mail tiver uma conta, você receberá um link para definir a senha.");
      }
    } catch { setNotice("Falha de conexão. Tente novamente."); }
    finally {setBusy(false);}
  }
  if(user===undefined || (user && !profile)) return <main className="p-8">Verificando acesso…</main>;
  if(user && profile?.role==="blocked"){
    return <main className="min-h-screen grid place-items-center bg-muted p-6">
      <section className="card-surface w-full max-w-md p-8 space-y-5">
        <h1 className="text-2xl font-bold">Conta sem workspace</h1>
        <p className="text-sm break-words">Você entrou com {profile.email}. Para participar de uma loja existente, peça ao administrador que convide esse e-mail em Configurações → Workspace.</p>
        <button className="btn-secondary w-full" onClick={()=>location.reload()}>Verificar convites</button>
        <form className="border-t pt-5 space-y-3" onSubmit={async event=>{
          event.preventDefault();
          const name=String(new FormData(event.currentTarget).get("name")).trim();
          if(name.length<2){setNotice("Informe o nome da loja.");return;}
          setBusy(true);
          try {
            const me=await workspace("create",undefined,{name});
            if(!me.id || me.role!=="admin") throw new Error();
            sessionStorage.setItem("workspace",me.id);
            location.replace("/");
          }catch{setNotice("Não foi possível criar o workspace. Tente novamente.");setBusy(false);}
        }}>
          <h2 className="font-semibold">Vai administrar uma nova loja?</h2>
          <label className="block text-sm">Nome da loja<input name="name" className="input-field mt-1" minLength={2} maxLength={80} required/></label>
          <button className="btn-primary w-full" disabled={busy}>Criar workspace · 1 mês grátis</button>
        </form>
        {notice && <p role="status">{notice}</p>}
        <button onClick={back} className="text-primary text-sm">Sair</button>
      </section>
    </main>;
  }
  const blocked=user && !["admin","member","pending"].includes(profile!.role);
  if(user && !blocked && mode!=="password" && profile){
    if(profile.role==="pending") return <main className="min-h-screen grid place-items-center p-6">
      <section className="card-surface p-8 space-y-4 max-w-md">
        <h1 className="text-xl font-bold">Convite para {profile.name}</h1>
        <p>Aceite para participar deste workspace como membro.</p>
        <button className="btn-primary" onClick={async()=>{
          try{await workspace("accept");location.replace("/");}
          catch{setNotice("O convite não pôde ser aceito. Solicite outro ao administrador.");}
        }}>Aceitar convite</button>
        {notice && <p>{notice}</p>}
        <button className="block" onClick={back}>Voltar ao login</button>
      </section>
    </main>;
    return <identity.Provider value={profile}>{profile.enabled?<App key={user+profile.id}/>:<Expired/>}</identity.Provider>;
  }
  const creating=mode==="create";
  const setPassword=mode==="password" && !!user;
  return <main className="min-h-screen grid place-items-center bg-muted p-6">
    <form key={mode} onSubmit={submit} className="w-full max-w-md bg-background rounded-2xl shadow-card p-8 space-y-5">
      <p className="text-xs font-semibold tracking-widest text-primary">ERP VAREJO</p>
      <h1 className="font-heading text-2xl font-bold">{blocked?"Acesso indisponível":titles[mode]}</h1>
      {blocked ? <p>{profile?.role==="offline"?"Falha ao verificar a sessão. Recarregue a página.":"Solicite um convite válido ao administrador da loja."}</p> : <>
        {creating && <>
          <p className="text-sm text-on-surface-muted">Experimente vendas, estoque e financeiro por um mês, sem cartão. Você será o administrador deste workspace.</p>
          <label className="block">Nome da loja<input className="input-field mt-1" name="name" autoComplete="organization" minLength={2} maxLength={80} required/></label>
        </>}
        {mode==="invite" && <p className="text-sm">Se você já tem uma conta, entre com o e-mail convidado para aceitar o convite. Se é seu primeiro acesso, abra o link recebido por e-mail para definir sua senha.</p>}
        {mode==="password" && !user && <p>Abra o link enviado por e-mail ou solicite outro convite.</p>}
        {(creating || mode==="login" || mode==="forgot") && <label className="block">E-mail<input className="input-field mt-1" name="email" type="email" autoComplete="email" required/></label>}
        {(creating || mode==="login" || setPassword) && <label className="block">{creating || setPassword?"Nova senha · mínimo de 8 caracteres":"Senha"}<input className="input-field mt-1" name="password" type="password" minLength={creating || setPassword?8:1} autoComplete={creating || setPassword?"new-password":"current-password"} required/></label>}
        {(creating || setPassword) && <label className="block">Confirmar senha<input className="input-field mt-1" name="repeat" type="password" autoComplete="new-password" required/></label>}
        {notice && <p role="status" className="text-sm">{notice}</p>}
        {(creating || mode==="login" || mode==="forgot" || setPassword) && <button disabled={busy} className="btn-primary w-full">{busy?"Aguarde…":creating?"Começar mês grátis":mode==="login"?"Entrar":setPassword?profile?.role==="pending"?"Aceitar convite e entrar":"Salvar senha":"Enviar link"}</button>}
      </>}
      <div className="flex flex-wrap justify-between gap-3 text-sm font-medium text-primary">
        {mode==="login" && !blocked ? <>
          <button type="button" className="btn-secondary w-full" onClick={()=>{setMode("create");setNotice("");}}>Criar workspace · 1 mês grátis</button>
          <button type="button" onClick={()=>{setMode("invite");setNotice("");}}>Tenho um convite</button>
          <button type="button" onClick={()=>{setMode("forgot");setNotice("");}}>Esqueci minha senha</button>
        </> : <button type="button" onClick={back}>Voltar ao login</button>}
      </div>
      {creating && <p className="text-xs text-on-surface-muted">A ativação depende da confirmação do e-mail. Se não receber o link, entre em contato com o suporte.</p>}
      <a className="block text-center text-xs text-on-surface-muted underline" href="mailto:bellalemos.midias@gmail.com">Precisa de ajuda?</a>
    </form>
  </main>;
}
createRoot(document.getElementById("root")!).render(<SessionGate/>);
