import { DollarSign, Calendar, BarChart3, Target } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { format, parseISO, startOfWeek, startOfYear } from "date-fns";
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { salesMetrics } from "@/lib/sales-metrics";

const fmt = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function Dashboard() {
  const [params, setParams] = useSearchParams();
  const monthly = params.get("periodo") === "mensal";
  const today = parseISO(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()));
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });
  const yearStart = startOfYear(today);
  const from = format(weekStart < yearStart ? weekStart : yearStart, "yyyy-MM-dd");
  const totals = useQuery({
    queryKey: ["sales-daily-totals", from],
    queryFn: async () => {
      const { data, error } = await supabase.from("sales_daily_totals").select("*").gte("sale_date", from).order("sale_date");
      if (error) throw error;
      return data;
    },
  });
  const recent = useQuery({
    queryKey: ["sales-recent"],
    queryFn: async () => {
      const { data, error } = await supabase.from("sales").select("id,customer_name,total,status,created_at").order("created_at", { ascending: false }).order("id").limit(5);
      if (error) throw error;
      return data;
    },
  });
  const metrics = salesMetrics(totals.data ?? [], today, monthly);
  const kpis = [
    { label: "Faturamento Diário", value: metrics.daily, icon: DollarSign },
    { label: "Faturamento Semanal", value: metrics.weekly, icon: Calendar },
    { label: "Faturamento Mensal", value: metrics.monthly, icon: BarChart3 },
    { label: "Faturamento Anual", value: metrics.yearly, icon: Target },
  ];
  const transactions = recent.data ?? [];
  const setPeriod = (period: string) => setParams(previous => { previous.set("periodo", period); return previous; });
  return (
    <div>
      <div className="mb-8">
        <h1 className="font-heading text-3xl font-bold text-foreground">Dashboard Executivo</h1>
        <p className="text-on-surface-muted text-sm mt-1">Visão geral de desempenho e métricas da loja</p>
      </div>

      {(totals.isError || recent.isError) && <p role="alert" className="text-error mb-5">Não foi possível carregar as vendas. <button onClick={() => { totals.refetch(); recent.refetch(); }} className="underline">Tentar novamente</button></p>}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="card-surface p-5 relative">
            <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center text-primary mb-3">
              <kpi.icon size={20} />
            </div>
            <p className="text-on-surface-muted text-xs font-medium uppercase tracking-wide">{kpi.label}</p>
            <p className="font-heading text-2xl font-bold text-foreground mt-1">{totals.isPending ? "Carregando..." : totals.isError ? "Indisponível" : fmt(kpi.value)}</p>
          </div>
        ))}
      </div>

      {/* Charts & Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Bar Chart */}
        <div className="lg:col-span-2 card-surface p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-heading text-lg font-semibold text-foreground">Tendências de Receita</h2>
              <p className="text-on-surface-muted text-xs mt-0.5">{monthly ? "Desempenho mensal" : "Desempenho semanal"}</p>
            </div>
            <div className="flex gap-1 bg-surface-low rounded-lg p-1">
              <button onClick={() => setPeriod("semanal")} aria-pressed={!monthly} className={!monthly ? "btn-primary text-xs !py-1.5 !px-3 !rounded-md" : "text-xs py-1.5 px-3 text-on-surface-muted rounded-md"}>Semanal</button>
              <button onClick={() => setPeriod("mensal")} aria-pressed={monthly} className={monthly ? "btn-primary text-xs !py-1.5 !px-3 !rounded-md" : "text-xs py-1.5 px-3 text-on-surface-muted rounded-md"}>Mensal</button>
            </div>
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.bars}>
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(value: number) => [fmt(value), "Vendas"]} contentStyle={{ border: "none", borderRadius: 12 }} />
                <Bar dataKey="value" fill="hsl(var(--secondary))" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {!totals.isPending && !totals.isError && metrics.bars.every(bar => bar.value === 0) && <p className="text-sm text-on-surface-muted mt-3">Nenhuma venda neste período.</p>}
        </div>

        {/* Transactions */}
        <div className="card-surface p-6">
          <h2 className="font-heading text-lg font-semibold text-foreground mb-4">Transações Recentes</h2>
          <div className="space-y-4">
            {recent.isPending && <p className="text-sm text-on-surface-muted">Carregando transações...</p>}
            {!recent.isPending && !recent.isError && transactions.length === 0 && <p className="text-sm text-on-surface-muted">Nenhuma venda registrada.</p>}
            {transactions.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between py-2">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-accent flex items-center justify-center text-xs font-semibold text-primary">
                    {tx.customer_name.split(' ').map(w => w[0]).join('').slice(0, 2)}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">{tx.customer_name}</p>
                    <p className="text-xs text-on-surface-muted">{tx.status} · {format(parseISO(tx.created_at), "dd/MM/yyyy")}</p>
                  </div>
                </div>
                <span className={`text-sm font-semibold ${tx.status === "cancelado" ? 'text-on-surface-muted' : 'value-positive'}`}>
                  {fmt(Number(tx.total))}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

    </div>
  );
}
