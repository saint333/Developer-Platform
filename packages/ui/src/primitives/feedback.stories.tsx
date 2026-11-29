import type { Meta, StoryObj } from "@storybook/react-vite";
import { CircleCheck, TriangleAlert } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "./alert";
import { Avatar, AvatarFallback, AvatarImage } from "./avatar";
import { Badge } from "./badge";
import { Skeleton } from "./skeleton";
import { Spinner } from "./spinner";

const meta = {
  title: "Primitives/Feedback",
  parameters: { layout: "padded" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const Alerts: Story = {
  render: () => (
    <div className="flex max-w-lg flex-col gap-3">
      <Alert>
        <AlertTitle>Información</AlertTitle>
        <AlertDescription>Hay una actualización disponible.</AlertDescription>
      </Alert>
      <Alert variant="success">
        <AlertTitle>Guardado</AlertTitle>
        <AlertDescription>Los cambios se han publicado.</AlertDescription>
      </Alert>
      <Alert variant="warning">
        <AlertTitle>Límite cerca</AlertTitle>
        <AlertDescription>Has usado el 90% de tu cuota.</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <AlertTitle>Error</AlertTitle>
        <AlertDescription>No se pudo conectar con el servidor.</AlertDescription>
      </Alert>
    </div>
  ),
};

export const Badges: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Badge>Default</Badge>
      <Badge variant="secondary">Secondary</Badge>
      <Badge variant="outline">Outline</Badge>
      <Badge variant="success">Activo</Badge>
      <Badge variant="warning">Pendiente</Badge>
      <Badge variant="destructive">Fallido</Badge>
      <Badge variant="info">Nuevo</Badge>
    </div>
  ),
};

export const Loading: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <Spinner />
        <span>Cargando datos…</span>
      </div>
      <div className="flex max-w-md flex-col gap-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    </div>
  ),
};

export const Avatars: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <Avatar>
        <AvatarImage src="https://github.com/shadcn.png" alt="" />
        <AvatarFallback>AL</AvatarFallback>
      </Avatar>
      <Avatar>
        <AvatarFallback>
          <CircleCheck aria-hidden="true" className="size-4" />
        </AvatarFallback>
      </Avatar>
      <Avatar>
        <AvatarFallback>
          <TriangleAlert aria-hidden="true" className="size-4" />
        </AvatarFallback>
      </Avatar>
    </div>
  ),
};
