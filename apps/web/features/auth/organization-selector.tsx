"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@saint333/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";

import { useAuth } from "./auth-provider";

type OrganizationContext = { tenancyMode: "single" | "multi"; selectorEnabled: boolean };
type OrganizationList = { items: { id: string; name: string; slug: string }[] };

/**
 * Selector de organización: solo aparece en modo multi (ADR 026).
 * La lista y el modo vienen de la API; la cabecera X-Organization-Id la valida el backend.
 */
export function OrganizationSelector() {
  const { status, request, organizationId, selectOrganization } = useAuth();
  const queryClient = useQueryClient();

  // Las consultas de datos no llevan organizationId en su clave: al cambiar de organización se descartan
  // para que no se muestren registros de la anterior (las de contexto y lista de organizaciones se conservan).
  const switchOrganization = useCallback(
    (next: string) => {
      if (next !== organizationId) {
        queryClient.removeQueries({
          predicate: (query) => query.queryKey[0] !== "organizations",
        });
      }
      selectOrganization(next);
    },
    [organizationId, queryClient, selectOrganization],
  );

  const context = useQuery({
    queryKey: ["organizations", "context"],
    queryFn: () => request<OrganizationContext>("/organizations/context"),
    enabled: status === "authenticated",
  });

  const memberships = useQuery({
    queryKey: ["organizations", "me"],
    queryFn: () => request<OrganizationList>("/organizations/me"),
    enabled: status === "authenticated" && context.data?.selectorEnabled === true,
  });

  const items = memberships.data?.items ?? [];

  useEffect(() => {
    const first = items[0];
    if (context.data?.selectorEnabled && first && !items.some((item) => item.id === organizationId)) {
      switchOrganization(first.id);
    }
  }, [context.data, items, organizationId, switchOrganization]);

  if (!context.data?.selectorEnabled || items.length === 0 || !organizationId) {
    return null;
  }

  return (
    <Select value={organizationId} onValueChange={switchOrganization}>
      <SelectTrigger aria-label="Organización" className="w-56">
        <SelectValue placeholder="Elige una organización" />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.id} value={item.id}>
            {item.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
