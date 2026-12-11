"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  ErrorState,
  FormField,
  Input,
  LoadingState,
} from "@saint333/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { errorMessage } from "../api/client";
import { useAuth } from "../auth/auth-provider";
import { Can } from "../auth/can";
import {
  addMember,
  getCurrentOrganization,
  listMembers,
  removeMember,
  updateCurrentOrganization,
  updateMemberStatus,
} from "./api";
import type { OrganizationMember } from "./types";

const organizationSchema = z.object({
  name: z.string().trim().min(2, "Mínimo 2 caracteres").max(120, "Máximo 120 caracteres"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Mínimo 2 caracteres")
    .max(120, "Máximo 120 caracteres")
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usa minúsculas, números y guiones"),
});
type OrganizationFormValues = z.infer<typeof organizationSchema>;

const memberSchema = z.object({ email: z.email("Introduce un email válido") });
type MemberFormValues = z.infer<typeof memberSchema>;

export function OrganizationManager() {
  const { request, can } = useAuth();
  const queryClient = useQueryClient();

  const organizationQuery = useQuery({
    queryKey: ["organization", "current"],
    queryFn: () => getCurrentOrganization(request),
  });
  const membersQuery = useQuery({
    queryKey: ["organization", "members"],
    queryFn: () => listMembers(request),
  });

  const organizationForm = useForm<OrganizationFormValues>({
    resolver: zodResolver(organizationSchema),
    defaultValues: { name: "", slug: "" },
  });
  const memberForm = useForm<MemberFormValues>({
    resolver: zodResolver(memberSchema),
    defaultValues: { email: "" },
  });

  const { reset: resetOrganization } = organizationForm;
  useEffect(() => {
    if (organizationQuery.data) {
      resetOrganization({ name: organizationQuery.data.name, slug: organizationQuery.data.slug });
    }
  }, [organizationQuery.data, resetOrganization]);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["organization"] });
  };

  const updateMutation = useMutation({
    mutationFn: (input: OrganizationFormValues) => updateCurrentOrganization(request, input),
    onSuccess: invalidate,
  });
  const addMutation = useMutation({
    mutationFn: (input: MemberFormValues) => addMember(request, input.email),
    onSuccess: async () => {
      memberForm.reset({ email: "" });
      await invalidate();
    },
  });
  const statusMutation = useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: "ACTIVE" | "SUSPENDED" }) =>
      updateMemberStatus(request, userId, status),
    onSuccess: invalidate,
  });
  const removeMutation = useMutation({
    mutationFn: (userId: string) => removeMember(request, userId),
    onSuccess: invalidate,
  });

  const columns: ColumnDef<OrganizationMember>[] = [
    {
      accessorKey: "name",
      header: "Miembro",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{row.original.name}</span>
          <span className="text-xs text-muted-foreground">{row.original.email}</span>
        </div>
      ),
    },
    {
      id: "roles",
      header: "Roles",
      enableSorting: false,
      cell: ({ row }) =>
        row.original.roleNames.length > 0 ? row.original.roleNames.join(", ") : "Sin rol",
    },
    {
      accessorKey: "status",
      header: "Estado",
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant={row.original.status === "ACTIVE" ? "success" : "secondary"}>
          {row.original.status === "ACTIVE" ? "Activo" : "Suspendido"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => {
        const member = row.original;
        const pending =
          (statusMutation.isPending && statusMutation.variables.userId === member.userId) ||
          (removeMutation.isPending && removeMutation.variables === member.userId);
        return (
          <div className="flex flex-wrap justify-end gap-2">
            <Can permission="organizations.manage">
              <Button
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => {
                  statusMutation.mutate({
                    userId: member.userId,
                    status: member.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                  });
                }}
              >
                {member.status === "ACTIVE" ? "Suspender" : "Reactivar"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => {
                  if (window.confirm(`¿Retirar a ${member.name} de la organización?`)) {
                    removeMutation.mutate(member.userId);
                  }
                }}
              >
                Retirar
              </Button>
            </Can>
          </div>
        );
      },
    },
  ];

  if (organizationQuery.isPending) {
    return <LoadingState label="Cargando organización" />;
  }
  if (organizationQuery.isError) {
    return (
      <ErrorState
        title="No se pudo cargar la organización"
        description={errorMessage(organizationQuery.error)}
        onRetry={() => void organizationQuery.refetch()}
      />
    );
  }

  const organization = organizationQuery.data;
  const mutationError =
    updateMutation.error ?? addMutation.error ?? statusMutation.error ?? removeMutation.error;

  return (
    <div className="flex flex-col gap-6">
      {mutationError ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage(mutationError)}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{organization.name}</CardTitle>
          <CardDescription>
            {organization.memberCount} {organization.memberCount === 1 ? "miembro" : "miembros"} ·{" "}
            {organization.isActive ? "Activa" : "Inactiva"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {can("organizations.manage") ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) =>
                void organizationForm.handleSubmit(async (values) => {
                  try {
                    await updateMutation.mutateAsync(values);
                  } catch (error) {
                    organizationForm.setError("root", { message: errorMessage(error) });
                  }
                })(event)
              }
              noValidate
            >
              {organizationForm.formState.errors.root?.message ? (
                <Alert variant="destructive">
                  <AlertDescription>{organizationForm.formState.errors.root.message}</AlertDescription>
                </Alert>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="organization-name"
                  label="Nombre"
                  required
                  error={organizationForm.formState.errors.name?.message}
                >
                  <Input {...organizationForm.register("name")} />
                </FormField>
                <FormField
                  id="organization-slug"
                  label="Slug"
                  required
                  error={organizationForm.formState.errors.slug?.message}
                >
                  <Input {...organizationForm.register("slug")} />
                </FormField>
              </div>
              <div>
                <Button type="submit" isLoading={updateMutation.isPending}>
                  Guardar cambios
                </Button>
              </div>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">
              Solo lectura: necesitas el permiso organizations.manage para editar la organización.
            </p>
          )}
        </CardContent>
      </Card>

      {can("organizations.manage") ? (
        <Card>
          <CardHeader>
            <CardTitle>Añadir miembro</CardTitle>
            <CardDescription>
              Debe existir una cuenta registrada con ese email. Se concede el rol base de lectura.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-col gap-4 sm:flex-row sm:items-end"
              onSubmit={(event) =>
                void memberForm.handleSubmit(async (values) => {
                  try {
                    await addMutation.mutateAsync(values);
                  } catch (error) {
                    memberForm.setError("root", { message: errorMessage(error) });
                  }
                })(event)
              }
              noValidate
            >
              <div className="flex-1">
                <FormField
                  id="member-email"
                  label="Email"
                  required
                  error={
                    memberForm.formState.errors.email?.message ??
                    memberForm.formState.errors.root?.message
                  }
                >
                  <Input type="email" placeholder="persona@empresa.com" {...memberForm.register("email")} />
                </FormField>
              </div>
              <Button type="submit" isLoading={addMutation.isPending}>
                Añadir
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Miembros</CardTitle>
          <CardDescription>El último miembro activo no puede retirarse.</CardDescription>
        </CardHeader>
        <CardContent>
          {membersQuery.isPending ? (
            <LoadingState label="Cargando miembros" />
          ) : membersQuery.isError ? (
            <ErrorState
              title="No se pudieron cargar los miembros"
              description={errorMessage(membersQuery.error)}
              onRetry={() => void membersQuery.refetch()}
            />
          ) : (
            <DataTable
              columns={columns}
              data={membersQuery.data}
              getRowId={(row) => row.userId}
              emptyMessage="La organización no tiene miembros"
              caption="Miembros de la organización"
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
