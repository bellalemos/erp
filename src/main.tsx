import { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { supabase } from "@/integrations/supabase/client";
import { identity, store, workspace } from "./Workspace";
import App from "./App.tsx";
import "./index.css";

const invitation = location.pathname==="/convite" && new URLSearchParams(location.hash.slice(1)).get("codigo");
const callback = "/definir-senha";
const linkError = /error(_code)?=/.test(location.hash+location.search);
const fromLink = !linkError && (location.pathname===callback || /type=(invite|recovery)/.test(location.hash));
const titles = {login:"Entrar no ERP",forgot:"Recuperar senha",invite:"Criar conta por convite",password:"Definir senha"};

function SessionGate() {
  const [code,setCode]=useState(invitation);
  const [user,setUser] = useState<string|null>();
  const [profile,setProfile] = useState<{role:string;email:string}>();
  const [mode,setMode] = useState<keyof typeof titles>(fromLink?"password":"login");
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState(linkError?"Link inválido ou expirado. Solicite um novo e-mail.":"");
  useEffect(()=>{
    const {data} = supabase.auth.onAuthStateChange((event,session)=>{
      if(event==="PASSWORD_RECOVERY") setMode("password");
      if(!session) setProfile(undefined);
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
        setProfile(me);
        if(me.role==="pending") setMode("password");
      } catch {
        if(live) setProfile({role:"offline",email:""});
      }
    }
    void refresh();
    const timer=setInterval(refresh,60000);
    window.addEventListener("focus",refresh);
    return ()=>{live=false;clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[user]);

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
      if(mode==="login"){
        const {error}=await supabase.auth.signInWithPassword({email,password});
        if(error) setNotice("Confira o e-mail e a senha ou solicite um convite.");
      } else if(mode==="password" && user){
        if(password!==form.get("repeat")) {setNotice("As senhas precisam ser iguais.");return;}
        const {error}=await supabase.auth.updateUser({password});
        if(error){setNotice("Não foi possível salvar. Use uma senha diferente ou solicite outro link.");return;}
        const me=await workspace("accept");
        history.replaceState(null,"","/");
        setProfile(me);setMode("login");
      } else {
        const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:"https://erp.studiobeweb.com"+callback});
        setNotice(error?"Não foi possível enviar o e-mail. Tente mais tarde.":"Se o e-mail tiver uma conta, você receberá um link para definir a senha.");
      }
    } catch { setNotice("Falha de conexão. Tente novamente."); }
    finally {setBusy(false);}
  }
  if(code) return <main className="min-h-screen grid place-items-center bg-muted p-6">
    <section className="w-full max-w-md bg-background rounded-2xl shadow-card p-8 space-y-5">
      <p className="text-xs font-bold text-primary">{store}</p>
      <h1 className="text-2xl font-bold">Convite para o workspace</h1>
      {user ? <p>Saia da conta atual para usar o convite.</p> : <p>Confirme seu convite para cadastrar a senha de acesso à loja.</p>}
      {notice && <p role="alert">{notice}</p>}
      <button className="btn-primary w-full" disabled={busy || user===undefined} onClick={async()=>{
        if(user){await supabase.auth.signOut({scope:"local"});return;}
        setBusy(true);
        try {
          const {data,error}=await supabase.functions.invoke("workspace-access",{body:{action:"redeem",code}});
          if(error || !data?.token_hash) throw new Error();
          const result=await supabase.auth.verifyOtp({type:"invite",token_hash:data.token_hash});
          if(result.error) throw result.error;
          history.replaceState(null,"",callback);
          setMode("password");setCode("");setNotice("");
        } catch {setNotice("Convite inválido, expirado ou já utilizado. Consulte o administrador.");}
        finally {setBusy(false);}
      }}>{user?"Sair da conta atual":busy?"Verificando…":"Continuar e definir senha"}</button>
      <a href="/" className="block text-primary text-sm">Voltar ao login</a>
    </section>
  </main>;
  if(user===undefined || (user && !profile)) return <main className="p-8">Verificando acesso…</main>;
  const blocked=user && !["admin","member","pending"].includes(profile!.role);
  if(user && !blocked && mode!=="password" && profile?.role!=="pending")
    return <identity.Provider value={profile!}><App key={user}/></identity.Provider>;
  const setPassword=mode==="password" && !!user;
  return <main className="min-h-screen grid place-items-center bg-muted p-6">
    <form key={mode} onSubmit={submit} className="w-full max-w-md bg-background rounded-2xl shadow-card p-8 space-y-5">
      <p className="text-xs font-semibold tracking-widest text-primary">{store}</p>
      <h1 className="font-heading text-2xl font-bold">{blocked?"Acesso indisponível":titles[mode]}</h1>
      {blocked ? <p>{profile?.role==="offline"?"Falha ao verificar a sessão. Recarregue a página.":"Solicite um convite válido ao administrador da loja."}</p> : <>
        {mode==="invite" && <p className="text-sm">Abra o convite recebido por e-mail para criar sua senha. Se ainda não recebeu, peça ao administrador para convidar você em Configurações → Workspace.</p>}
        {mode==="password" && !user && <p>Abra o link enviado por e-mail ou solicite outro convite.</p>}
        {(mode==="login" || mode==="forgot") && <label className="block">E-mail<input className="input-field mt-1" name="email" type="email" autoComplete="email" required/></label>}
        {(mode==="login" || setPassword) && <label className="block">{setPassword?"Nova senha · mínimo de 8 caracteres":"Senha"}<input className="input-field mt-1" name="password" type="password" minLength={setPassword?8:1} autoComplete={setPassword?"new-password":"current-password"} required/></label>}
        {setPassword && <label className="block">Confirmar senha<input className="input-field mt-1" name="repeat" type="password" autoComplete="new-password" required/></label>}
        {notice && <p role="status" className="text-sm">{notice}</p>}
        {(mode==="login" || mode==="forgot" || setPassword) && <button disabled={busy} className="btn-primary w-full">{busy?"Aguarde…":mode==="login"?"Entrar":setPassword?profile?.role==="pending"?"Aceitar convite e entrar":"Salvar senha":"Enviar link"}</button>}
      </>}
      <div className="flex flex-wrap justify-between gap-3 text-sm font-medium text-primary">
        {mode==="login" && !blocked ? <>
          <button type="button" onClick={()=>{setMode("invite");setNotice("");}}>Criar conta</button>
          <button type="button" onClick={()=>{setMode("forgot");setNotice("");}}>Esqueci minha senha</button>
        </> : <button type="button" onClick={back}>Voltar ao login</button>}
      </div>
    </form>
  </main>;
}
createRoot(document.getElementById("root")!).render(<SessionGate/>);
