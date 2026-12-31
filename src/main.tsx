import { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { supabase } from "@/integrations/supabase/client";
import App from "./App.tsx";
import "./index.css";

function SessionGate() {
  const [user, setUser] = useState<string | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, session) => {
      setUser(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await supabase.auth.signInWithPassword({
        email: String(form.get("email")).trim(),
        password: String(form.get("password")),
      });
      if (result.error) setError("Confira seu e-mail e senha e tente novamente.");
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  if (user === undefined) return <main className="p-8">Verificando sessão…</main>;
  if (user) return <>
    <App key={user} />
    <button className="fixed bottom-4 right-4 rounded-lg bg-background border px-4 py-2 shadow"
      onClick={async () => {
        const { error } = await supabase.auth.signOut({ scope: "local" });
        if (error) window.alert("Não foi possível sair. Tente novamente.");
      }}>Sair</button>
  </>;
  return <main className="min-h-screen grid place-items-center bg-muted p-6">
    <form onSubmit={login} className="w-full max-w-sm bg-background rounded-xl shadow p-8 space-y-5">
      <h1 className="text-2xl font-semibold">Entrar no ERP</h1>
      <label className="block">E-mail<input className="block w-full border rounded-lg p-3 mt-1" name="email" type="email" autoComplete="email" required /></label>
      <label className="block">Senha<input className="block w-full border rounded-lg p-3 mt-1" name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
    </form>
  </main>;
}

createRoot(document.getElementById("root")!).render(<SessionGate />);
