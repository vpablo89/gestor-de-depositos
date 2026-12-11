"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MetricsSummary } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

function toInputDate(iso: string) {
  return iso.slice(0, 10);
}

export function MetricsPanel({ initial }: { initial: MetricsSummary }) {
  const [metrics, setMetrics] = useState(initial);
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 90);
    return toInputDate(d.toISOString());
  });
  const [to, setTo] = useState(() => toInputDate(new Date().toISOString()));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const chartData = useMemo(
    () =>
      metrics.monthly.map((m) => ({
        mes: m.month,
        Entradas: m.entradas,
        Salidas: m.salidas,
      })),
    [metrics.monthly],
  );

  function refresh() {
    startTransition(async () => {
      setError(null);
      const fromIso = new Date(`${from}T00:00:00`).toISOString();
      const toIso = new Date(`${to}T23:59:59`).toISOString();
      const res = await fetch(
        `/api/metrics?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
      );
      if (!res.ok) {
        setError("No se pudieron cargar las métricas");
        return;
      }
      setMetrics(await res.json());
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-3xl border border-[#d7e4e7] bg-white/90 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
        <div className="grid flex-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="from">Desde</Label>
            <Input
              id="from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="to">Hasta</Label>
            <Input
              id="to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
        </div>
        <Button
          onClick={refresh}
          disabled={pending}
          className="bg-[#1f6f78] text-white hover:bg-[#18585f]"
        >
          {pending ? "Actualizando…" : "Aplicar fechas"}
        </Button>
      </div>

      {error ? (
        <p className="rounded-xl bg-[#c45c26]/10 px-3 py-2 text-sm text-[#8a3410]">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Entradas", value: metrics.entradas },
          { label: "Salidas", value: metrics.salidas },
          { label: "Prom. entradas / mes", value: metrics.averages.avgEntradas },
          {
            label: "% salidas sobre movimientos",
            value: `${metrics.averages.salidaSharePercent}%`,
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-3xl border border-[#d7e4e7] bg-gradient-to-br from-white to-[#eef6f7] p-4"
          >
            <p className="text-sm text-[#5d7479]">{item.label}</p>
            <p className="mt-2 font-heading text-3xl text-[#0b1d22]">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-3xl border border-[#d7e4e7] bg-white p-4 sm:p-5">
        <h3 className="mb-4 font-heading text-xl text-[#0b1d22]">
          Entradas y salidas mensuales
        </h3>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#d7e4e7" />
              <XAxis dataKey="mes" tick={{ fill: "#5d7479", fontSize: 12 }} />
              <YAxis tick={{ fill: "#5d7479", fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="Entradas" fill="#1f6f78" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Salidas" fill="#f0b429" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <RankList
          title="Mayor salida"
          items={metrics.topSalidas}
          tone="high"
        />
        <RankList
          title="Menor salida"
          items={metrics.bottomSalidas}
          tone="low"
        />
      </div>

      <div className="rounded-3xl border border-[#d7e4e7] bg-white p-4 sm:p-5">
        <h3 className="mb-3 font-heading text-xl text-[#0b1d22]">
          Cantidad mensual por producto
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="text-[#5d7479]">
              <tr>
                <th className="pb-2 font-medium">Código</th>
                <th className="pb-2 font-medium">Producto</th>
                <th className="pb-2 font-medium">Entradas</th>
                <th className="pb-2 font-medium">Salidas</th>
              </tr>
            </thead>
            <tbody>
              {metrics.byProductMonthly.map((row) => (
                <tr key={row.productCode} className="border-t border-[#e7eff1]">
                  <td className="py-2 font-medium text-[#1f6f78]">
                    {row.productCode}
                  </td>
                  <td className="py-2 text-[#0b1d22]">{row.productName}</td>
                  <td className="py-2">{row.entradas}</td>
                  <td className="py-2">{row.salidas}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-3xl border border-[#f0d2c0] bg-[#fff8f3] p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <h3 className="font-heading text-xl text-[#0b1d22]">
            Aviso de vencimientos
          </h3>
          <Badge className="bg-[#c45c26] text-white">
            {metrics.expiring.length}
          </Badge>
        </div>
        {metrics.expiring.length === 0 ? (
          <p className="text-sm text-[#5d7479]">
            No hay productos por vencer en los próximos 60 días.
          </p>
        ) : (
          <ul className="space-y-2">
            {metrics.expiring.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/80 px-3 py-2"
              >
                <span className="font-medium text-[#0b1d22]">
                  {p.code} · {p.description_es}
                </span>
                <span className="text-sm text-[#c45c26]">
                  Vence {p.expiry_date}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function RankList({
  title,
  items,
  tone,
}: {
  title: string;
  items: MetricsSummary["topSalidas"];
  tone: "high" | "low";
}) {
  return (
    <div className="rounded-3xl border border-[#d7e4e7] bg-white p-4 sm:p-5">
      <h3 className="mb-3 font-heading text-xl text-[#0b1d22]">{title}</h3>
      <ul className="space-y-2">
        {items.length === 0 ? (
          <li className="text-sm text-[#5d7479]">Sin datos en el período.</li>
        ) : (
          items.map((item, index) => (
            <li
              key={item.product.id}
              className="flex items-center justify-between gap-3 rounded-2xl bg-[#f7fbfc] px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-[#0b1d22]">
                  {index + 1}. {item.product.description_es}
                </p>
                <p className="text-xs text-[#5d7479]">{item.product.code}</p>
              </div>
              <Badge
                className={
                  tone === "high"
                    ? "bg-[#1f6f78] text-white"
                    : "bg-[#f0b429] text-[#1a1200]"
                }
              >
                {item.quantity}
              </Badge>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
