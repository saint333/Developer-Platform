import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  NotificationCenter,
  PageHeader,
  StatCard,
  ThemeToggle,
} from "@developer-platform/ui";
import { FolderKanban, LayoutDashboard, Settings, Users } from "lucide-react";

import { AuthLayout } from "./auth-layout";
import { DashboardLayout } from "./dashboard-layout";
import { SettingsLayout } from "./settings-layout";

const navItems = [
  { label: "Panel", href: "/", icon: LayoutDashboard, active: true },
  { label: "Proyectos", href: "/projects", icon: FolderKanban, badge: "3" },
  { label: "Equipo", href: "/team", icon: Users },
  { label: "Ajustes", href: "/settings", icon: Settings },
];

const meta = {
  title: "Layouts/Templates",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

const actions = (
  <>
    <NotificationCenter
      notifications={[
        { id: "1", title: "Nuevo miembro", description: "Ada se unió al equipo.", time: "hace 2 h" },
        { id: "2", title: "Despliegue completado", read: true, time: "ayer" },
      ]}
      onMarkAllRead={() => undefined}
    />
    <ThemeToggle />
  </>
);

export const Dashboard: Story = {
  render: () => (
    <DashboardLayout
      navItems={navItems}
      brand={{ name: "Acme Platform" }}
      title="Panel"
      actions={actions}
      userMenu={
        <Button variant="ghost" size="sm">
          Ada
        </Button>
      }
      sidebarFooter={<p className="px-2 text-xs text-muted-foreground">v0.1.0</p>}
    >
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Panel"
          description="Resumen de la actividad de tu organización."
          actions={<Button>Nuevo proyecto</Button>}
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard label="Usuarios" value="1.284" delta={8.1} description="vs. mes anterior" icon={Users} />
          <StatCard label="Proyectos" value="36" delta={-1.4} description="vs. mes anterior" icon={FolderKanban} />
          <StatCard label="Rol" value="Admin" description="Permisos completos" icon={Settings} />
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Actividad reciente</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
            <p>Ada creó el proyecto «Design System».</p>
            <p>Grace invitó a 2 personas al equipo.</p>
            <Badge variant="success" className="self-start">
              Todo en orden
            </Badge>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  ),
};

export const SettingsPage: Story = {
  name: "Settings",
  render: () => (
    <SettingsLayout
      navItems={navItems}
      brand={{ name: "Acme Platform" }}
      title="Ajustes"
      description="Configura tu cuenta y tu organización."
      actions={actions}
      sections={[
        { label: "Perfil", href: "/settings/profile", active: true },
        { label: "Organización", href: "/settings/organization" },
        { label: "Facturación", href: "/settings/billing" },
      ]}
    >
      <Card>
        <CardHeader>
          <CardTitle>Perfil</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Aquí se renderiza la sección de ajustes seleccionada.
        </CardContent>
      </Card>
    </SettingsLayout>
  ),
};

export const Auth: Story = {
  render: () => (
    <AuthLayout
      title="Inicia sesión"
      description="Accede con tu cuenta de la organización."
      brand="Acme Platform"
      footer="¿No tienes cuenta? Solicita acceso."
    >
      <div className="flex flex-col gap-4">
        <Button className="w-full">Continuar con SSO</Button>
        <Button variant="outline" className="w-full">
          Usar correo y contraseña
        </Button>
      </div>
    </AuthLayout>
  ),
};
