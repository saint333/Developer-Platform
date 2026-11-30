import type { Meta, StoryObj } from "@storybook/react-vite";
import { Activity, CreditCard, Users } from "lucide-react";

import { AreaChart, BarChart, DonutChart, LineChart, PieChart, type ChartPoint } from "./charts";
import { ChartCard } from "./chart-card";
import { StatCard } from "./stat-card";

const traffic: ChartPoint[] = [
  { month: "Ene", visitas: 1200, registros: 180 },
  { month: "Feb", visitas: 1900, registros: 240 },
  { month: "Mar", visitas: 1500, registros: 210 },
  { month: "Abr", visitas: 2400, registros: 320 },
  { month: "May", visitas: 2800, registros: 410 },
  { month: "Jun", visitas: 3200, registros: 460 },
];

const meta = {
  title: "Composed/Charts",
  parameters: { layout: "padded" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const Stats: Story = {
  render: () => (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <StatCard label="Usuarios activos" value="12.480" delta={12.5} description="vs. mes anterior" icon={Users} />
      <StatCard label="Ingresos" value="48.210 €" delta={-3.2} description="vs. mes anterior" icon={CreditCard} />
      <StatCard label="Sesiones" value="98.302" description="Últimos 30 días" icon={Activity} />
    </div>
  ),
};

export const Line: Story = {
  render: () => (
    <ChartCard title="Tráfico" description="Últimos 6 meses">
      <LineChart
        data={traffic}
        xKey="month"
        series={[
          { key: "visitas", label: "Visitas" },
          { key: "registros", label: "Registros" },
        ]}
      />
    </ChartCard>
  ),
};

export const Area: Story = {
  render: () => (
    <ChartCard title="Visitas" description="Tendencia mensual">
      <AreaChart data={traffic} xKey="month" series={[{ key: "visitas", label: "Visitas" }]} />
    </ChartCard>
  ),
};

const sources = [
  { name: "Orgánico", value: 540 },
  { name: "Directo", value: 320 },
  { name: "Referidos", value: 190 },
];

export const Pie: Story = {
  render: () => (
    <ChartCard title="Fuentes" description="Reparto de visitas">
      <PieChart data={sources} />
    </ChartCard>
  ),
};

export const Donut: Story = {
  render: () => (
    <ChartCard title="Fuentes" description="Reparto de visitas">
      <DonutChart data={sources} />
    </ChartCard>
  ),
};

export const EmptyChart: Story = {
  render: () => (
    <ChartCard title="Sin datos" description="Estado vacío">
      <LineChart data={[]} xKey="month" series={[{ key: "visitas", label: "Visitas" }]} emptyMessage="Aún no hay visitas" />
    </ChartCard>
  ),
};

export const Bars: Story = {
  render: () => (
    <ChartCard title="Registros" description="Comparativa mensual">
      <BarChart
        data={traffic}
        xKey="month"
        series={[{ key: "registros", label: "Registros" }]}
        height={220}
      />
    </ChartCard>
  ),
};
