"use client";

import {
  Alert,
  AlertDescription,
  Button,
  ErrorState,
  LoadingState,
  StatCard,
} from "@saint333/ui";
import { useQuery } from "@tanstack/react-query";
import { Boxes, Receipt, ShoppingCart, Wallet } from "lucide-react";
import { useState } from "react";

import { errorMessage } from "../api/client";
import { useAuth } from "../auth/auth-provider";
import { getReportOverview } from "./api";

type PeriodKey = "30d" | "90d" | "year";

const periods: Array<{ key: PeriodKey; label: string }> = [
  { key: "30d", label: "Últimos 30 días" },
  { key: "90d", label: "Últimos 90 días" },
  { key: "year", label: "Año en curso" },
];

const amount = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const number = new Intl.NumberFormat("es-ES");
const dateFormat = new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });

type Range = { from?: string };

/**
 * Solo se envía el inicio: el fin lo fija el servidor con su propio reloj. Si el navegador fuera
 * adelantado respecto a la base de datos, un `to` local dejaría fuera operaciones recién confirmadas.
 */
function periodRange(key: PeriodKey, now: Date): Range {
  if (key === "30d") {
    return {};
  }
  const from = new Date(now);
  if (key === "year") {
    from.setMonth(0, 1);
    from.setHours(0, 0, 0, 0);
  } else {
    from.setDate(from.getDate() - 90);
  }
  return { from: from.toISOString() };
}

export function ReportOverview() {
  const { request } = useAuth();
  const [period, setPeriod] = useState<PeriodKey>("30d");
  // El rango se fija al elegir el periodo para que la consulta sea estable entre renderizados.
  const [range, setRange] = useState<Range>({});

  const query = useQuery({
    queryKey: ["reports", "overview", range.from ?? "default"],
    queryFn: () => getReportOverview(request, range),
  });

  const data = query.data;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Periodo">
        {periods.map((item) => (
          <Button
            key={item.key}
            size="sm"
            variant={period === item.key ? "default" : "outline"}
            aria-pressed={period === item.key}
            onClick={() => {
              setPeriod(item.key);
              setRange(periodRange(item.key, new Date()));
            }}
          >
            {item.label}
          </Button>
        ))}
        {data ? (
          <span className="text-sm text-muted-foreground">
            {dateFormat.format(new Date(data.period.from))} – {dateFormat.format(new Date(data.period.to))}
          </span>
        ) : null}
      </div>

      {query.isPending ? (
        <LoadingState label="Cargando el resumen" />
      ) : query.isError ? (
        <ErrorState
          title="No se pudo cargar el resumen"
          description={errorMessage(query.error)}
          onRetry={() => {
            void query.refetch();
          }}
        />
      ) : data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Ventas confirmadas"
            value={amount.format(Number(data.sales.revenue))}
            description={`${number.format(data.sales.count)} ventas · ${number.format(data.sales.units)} uds`}
            icon={Receipt}
          />
          <StatCard
            label="Compras recibidas"
            value={amount.format(Number(data.purchases.cost))}
            description={`${number.format(data.purchases.count)} compras · ${number.format(data.purchases.units)} uds`}
            icon={ShoppingCart}
          />
          <StatCard
            label="Stock actual"
            value={`${number.format(data.stock.totalUnits)} uds`}
            description="Saldo en todos los almacenes"
            icon={Boxes}
          />
          <StatCard
            label="Productos con stock"
            value={number.format(data.stock.productCount)}
            description={`${number.format(data.stock.warehouseCount)} almacenes`}
            icon={Wallet}
          />
        </div>
      ) : (
        <Alert>
          <AlertDescription>No hay datos para mostrar.</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
