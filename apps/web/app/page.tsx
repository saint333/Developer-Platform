import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  StatCard,
  ThemeToggle,
} from "@developer-platform/ui";
import { FolderKanban, Users } from "lucide-react";
import type { ReactElement } from "react";

import { UserTable } from "../components/user-table";

export default function HomePage(): ReactElement {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 p-6 lg:p-10">
      <PageHeader
        title="Design System"
        description="Tokens, primitivas y compuestos compartidos por todas las apps."
        actions={<ThemeToggle />}
      />

      <section className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Usuarios" value="1.284" delta={8.1} description="vs. mes anterior" icon={Users} />
        <StatCard label="Proyectos" value="36" delta={-1.4} description="vs. mes anterior" icon={FolderKanban} />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Acciones</CardTitle>
            <CardDescription>Variantes de botón y badges del sistema.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2">
            <Button>Principal</Button>
            <Button variant="secondary">Secundario</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="destructive">Eliminar</Button>
            <Badge variant="success">Activo</Badge>
            <Badge variant="warning">Pendiente</Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Formulario</CardTitle>
            <CardDescription>FormField inyecta las etiquetas y los atributos ARIA.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <FormField id="demo-name" label="Nombre" description="Visible para tu equipo." required>
              <Input placeholder="Ada Lovelace" />
            </FormField>
            <div>
              <Button>Guardar</Button>
            </div>
          </CardContent>
        </Card>
      </section>

      <Alert variant="success">
        <AlertTitle>Design System conectado</AlertTitle>
        <AlertDescription>
          La app web consume los mismos tokens y componentes que Storybook.
        </AlertDescription>
      </Alert>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-foreground">Tabla de datos</h2>
        <UserTable />
      </section>

      <EmptyState
        title="Sin más secciones"
        description="Los layouts y el resto de compuestos están documentados en Storybook."
        action={<Button variant="outline">Abrir Storybook</Button>}
      />
    </main>
  );
}
