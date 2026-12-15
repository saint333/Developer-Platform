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
  ErrorState,
  FormField,
  Input,
  LoadingState,
} from "@saint333/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { errorMessage } from "../api/client";
import { useAuth } from "../auth/auth-provider";
import { Can } from "../auth/can";
import { createRole, listPermissions, listRoles, setRolePermissions } from "./api";
import type { Role } from "./types";

const createSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Mínimo 2 caracteres")
    .max(60, "Máximo 60 caracteres")
    .regex(/^[A-Z0-9_]+$/, "Usa mayúsculas, números y guion bajo"),
  description: z.string().trim().max(200, "Máximo 200 caracteres").optional(),
});
type CreateFormValues = z.infer<typeof createSchema>;

export function RolesManager() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<{ role: Role; codes: string[] } | null>(null);

  const rolesQuery = useQuery({ queryKey: ["roles"], queryFn: () => listRoles(request) });
  const permissionsQuery = useQuery({
    queryKey: ["permissions"],
    queryFn: () => listPermissions(request),
  });

  const form = useForm<CreateFormValues>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: "", description: "" },
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["roles"] });
  };

  const createMutation = useMutation({
    mutationFn: (input: CreateFormValues) => createRole(request, input),
    onSuccess: async () => {
      form.reset({ name: "", description: "" });
      await invalidate();
    },
  });
  const permissionsMutation = useMutation({
    mutationFn: ({ id, codes }: { id: string; codes: string[] }) =>
      setRolePermissions(request, id, codes),
    onSuccess: async () => {
      setEditing(null);
      await invalidate();
    },
  });

  const mutationError = createMutation.error ?? permissionsMutation.error;

  if (rolesQuery.isPending || permissionsQuery.isPending) {
    return <LoadingState label="Cargando roles" />;
  }
  if (rolesQuery.isError) {
    return (
      <ErrorState
        title="No se pudieron cargar los roles"
        description={errorMessage(rolesQuery.error)}
        onRetry={() => void rolesQuery.refetch()}
      />
    );
  }

  const permissions = permissionsQuery.data ?? [];

  return (
    <div className="flex flex-col gap-6">
      {mutationError ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage(mutationError)}</AlertDescription>
        </Alert>
      ) : null}

      <Can permission="roles.manage">
        <Card>
          <CardHeader>
            <CardTitle>Nuevo rol</CardTitle>
            <CardDescription>Los permisos se asignan después de crear el rol.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) =>
                void form.handleSubmit(async (values) => {
                  try {
                    await createMutation.mutateAsync(values);
                  } catch (error) {
                    form.setError("root", { message: errorMessage(error) });
                  }
                })(event)
              }
              noValidate
            >
              {form.formState.errors.root?.message ? (
                <Alert variant="destructive">
                  <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
                </Alert>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="role-name"
                  label="Nombre"
                  required
                  error={form.formState.errors.name?.message}
                >
                  <Input id="role-name" autoComplete="off" {...form.register("name")} />
                </FormField>
                <FormField
                  id="role-description"
                  label="Descripción"
                  error={form.formState.errors.description?.message}
                >
                  <Input id="role-description" autoComplete="off" {...form.register("description")} />
                </FormField>
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Creando…" : "Crear rol"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </Can>

      <div className="grid gap-4">
        {rolesQuery.data.map((role) => {
          const isEditing = editing?.role.id === role.id;
          return (
            <Card key={role.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>{role.name}</CardTitle>
                  {role.isSystem ? <Badge variant="secondary">Sistema</Badge> : null}
                  <Badge variant="outline">{role.userCount} usuarios</Badge>
                </div>
                <CardDescription>{role.description ?? "Sin descripción"}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="text-sm text-muted-foreground">
                  {role.permissionCodes.length === 0
                    ? "Sin permisos"
                    : role.permissionCodes.join(", ")}
                </p>
                {role.isSystem ? null : (
                  <Can permission="roles.manage">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditing(
                            isEditing
                              ? null
                              : { role, codes: [...role.permissionCodes] },
                          );
                        }}
                      >
                        {isEditing ? "Cancelar" : "Editar permisos"}
                      </Button>
                    </div>
                    {isEditing ? (
                      <form
                        className="flex flex-col gap-3 rounded-md border border-border p-3"
                        onSubmit={(event) => {
                          event.preventDefault();
                          permissionsMutation.mutate({ id: role.id, codes: editing.codes });
                        }}
                      >
                        {permissions.map((permission) => {
                          const checked = editing.codes.includes(permission.code);
                          return (
                            <label
                              key={permission.id}
                              className="flex items-center gap-2 text-sm"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setEditing({
                                    role,
                                    codes: checked
                                      ? editing.codes.filter((code) => code !== permission.code)
                                      : [...editing.codes, permission.code],
                                  });
                                }}
                              />
                              <span className="font-mono text-xs">{permission.code}</span>
                              {permission.description ? (
                                <span className="text-muted-foreground">
                                  {permission.description}
                                </span>
                              ) : null}
                            </label>
                          );
                        })}
                        <div className="flex justify-end">
                          <Button type="submit" size="sm" disabled={permissionsMutation.isPending}>
                            {permissionsMutation.isPending ? "Guardando…" : "Guardar permisos"}
                          </Button>
                        </div>
                      </form>
                    ) : null}
                  </Can>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
