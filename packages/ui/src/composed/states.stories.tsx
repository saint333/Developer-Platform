import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";

import { Button } from "../primitives/button";
import { BreadcrumbNavigation } from "./breadcrumb-navigation";
import { EmptyState } from "./empty-state";
import { ErrorState } from "./error-state";
import { LoadingState } from "./loading-state";
import { PageHeader } from "./page-header";

const meta = {
  title: "Composed/States",
  parameters: { layout: "padded" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const PageHeaderStory: Story = {
  name: "Page header",
  render: () => (
    <PageHeader
      title="Proyectos"
      description="Gestiona los proyectos de tu organización."
      breadcrumbs={
        <BreadcrumbNavigation
          items={[{ label: "Inicio", href: "/" }, { label: "Proyectos" }]}
        />
      }
      actions={
        <Button>
          <Plus className="size-4" />
          Nuevo proyecto
        </Button>
      }
    />
  ),
};

export const Empty: Story = {
  render: () => (
    <EmptyState
      title="Sin proyectos"
      description="Crea tu primer proyecto para empezar."
      action={<Button>Crear proyecto</Button>}
    />
  ),
};

export const Error: Story = {
  render: () => <ErrorState onRetry={() => undefined} />,
};

export const Loading: Story = {
  render: () => <LoadingState rows={4} />,
};
