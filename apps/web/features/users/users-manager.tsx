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
  Pagination,
} from "@saint333/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { errorMessage } from "../api/client";
import { useAuth } from "../auth/auth-provider";
import { Can } from "../auth/can";
import { createUser, listUsers, updateUser, updateUserStatus } from "./api";
import type { User } from "./types";

const PAGE_SIZE = 20;

const createSchema = z.object({
  name: z.string().trim().min(2, "Mínimo 2 caracteres").max(120, "Máximo 120 caracteres"),
  email: z.email("Introduce un email válido"),
  password: z.string().min(12, "Mínimo 12 caracteres"),
});
type CreateFormValues = z.infer<typeof createSchema>;

export function UsersManager() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const usersQuery = useQuery({
    queryKey: ["users", page],
    queryFn: () => listUsers(request, { page, pageSize: PAGE_SIZE }),
  });

  const form = useForm<CreateFormValues>({
    resolver: zodResolver(createSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["users"] });
  };

  const createMutation = useMutation({
    mutationFn: (input: CreateFormValues) => createUser(request, input),
    onSuccess: async () => {
      form.reset({ name: "", email: "", password: "" });
      await invalidate();
    },
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updateUserStatus(request, id, isActive),
    onSuccess: invalidate,
  });
  const nameMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      updateUser(request, id, { name }),
    onSuccess: invalidate,
  });

  const columns: ColumnDef<User>[] = [
    {
      accessorKey: "name",
      header: "Usuario",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium text-foreground">{row.original.name}</span>
          <span className="text-xs text-muted-foreground">{row.original.email}</span>
        </div>
      ),
    },
    {
      accessorKey: "isActive",
      header: "Estado",
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? "success" : "secondary"}>
          {row.original.isActive ? "Activo" : "Inactivo"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => {
        const user = row.original;
        const pending =
          (statusMutation.isPending && statusMutation.variables.id === user.id) ||
          (nameMutation.isPending && nameMutation.variables.id === user.id);
        return (
          <div className="flex flex-wrap justify-end gap-2">
            <Can permission="users.update">
              <Button
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => {
                  statusMutation.mutate({ id: user.id, isActive: !user.isActive });
                }}
              >
                {user.isActive ? "Desactivar" : "Activar"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => {
                  const name = window.prompt("Nuevo nombre", user.name);
                  if (name && name.trim().length >= 2) {
                    nameMutation.mutate({ id: user.id, name: name.trim() });
                  }
                }}
              >
                Renombrar
              </Button>
            </Can>
          </div>
        );
      },
    },
  ];

  const mutationError =
    createMutation.error ?? statusMutation.error ?? nameMutation.error;

  return (
    <div className="flex flex-col gap-6">
      {mutationError ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage(mutationError)}</AlertDescription>
        </Alert>
      ) : null}

      <Can permission="users.create">
        <Card>
          <CardHeader>
            <CardTitle>Nuevo usuario</CardTitle>
            <CardDescription>Crea una cuenta en la organización activa.</CardDescription>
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
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  id="user-name"
                  label="Nombre"
                  required
                  error={form.formState.errors.name?.message}
                >
                  <Input id="user-name" autoComplete="off" {...form.register("name")} />
                </FormField>
                <FormField
                  id="user-email"
                  label="Correo"
                  required
                  error={form.formState.errors.email?.message}
                >
                  <Input id="user-email" type="email" autoComplete="off" {...form.register("email")} />
                </FormField>
                <FormField
                  id="user-password"
                  label="Contraseña"
                  required
                  error={form.formState.errors.password?.message}
                >
                  <Input
                    id="user-password"
                    type="password"
                    autoComplete="new-password"
                    {...form.register("password")}
                  />
                </FormField>
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Creando…" : "Crear usuario"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </Can>

      {usersQuery.isPending ? (
        <LoadingState label="Cargando usuarios" />
      ) : usersQuery.isError ? (
        <ErrorState
          title="No se pudieron cargar los usuarios"
          description={errorMessage(usersQuery.error)}
          onRetry={() => void usersQuery.refetch()}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <DataTable columns={columns} data={usersQuery.data.items} caption="Usuarios" />
          <Pagination
            page={page}
            totalPages={Math.max(1, Math.ceil(usersQuery.data.total / PAGE_SIZE))}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
