import type { Meta, StoryObj } from "@storybook/react-vite";

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

const meta = {
  title: "Primitives/Navigation",
  parameters: { layout: "padded" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const TabsExample: Story = {
  name: "Tabs",
  render: () => (
    <Tabs defaultValue="overview" className="max-w-lg">
      <TabsList>
        <TabsTrigger value="overview">Resumen</TabsTrigger>
        <TabsTrigger value="activity">Actividad</TabsTrigger>
        <TabsTrigger value="settings">Ajustes</TabsTrigger>
      </TabsList>
      <TabsContent value="overview" className="text-sm text-muted-foreground">
        Indicadores principales del proyecto.
      </TabsContent>
      <TabsContent value="activity" className="text-sm text-muted-foreground">
        Historial de cambios y despliegues.
      </TabsContent>
      <TabsContent value="settings" className="text-sm text-muted-foreground">
        Configuración del proyecto.
      </TabsContent>
    </Tabs>
  ),
};

export const AccordionExample: Story = {
  name: "Accordion",
  render: () => (
    <Accordion type="single" collapsible className="max-w-lg">
      <AccordionItem value="access">
        <AccordionTrigger>¿Cómo gestiono los accesos?</AccordionTrigger>
        <AccordionContent>
          Invita a personas desde el panel de equipo y asigna un rol con permisos.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="billing">
        <AccordionTrigger>¿Dónde consulto la facturación?</AccordionTrigger>
        <AccordionContent>En Ajustes → Facturación encontrarás el historial de pagos.</AccordionContent>
      </AccordionItem>
      <AccordionItem value="security">
        <AccordionTrigger>¿Qué medidas de seguridad existen?</AccordionTrigger>
        <AccordionContent>
          Cookies HttpOnly, refresh rotativo, RBAC y auditoría de acciones sensibles.
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  ),
};
