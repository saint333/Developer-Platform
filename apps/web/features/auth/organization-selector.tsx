"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@saint333/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { useAuth } from "./auth-provider";

type OrganizationContext = { tenancyMode: "single" | "multi"; selectorEnabled: boolean };
type OrganizationList = { items: { id: string; name: string; slug: string }[] };

/**
 * Selector de organización: solo aparece en modo multi (ADR 026).
 * La lista y el modo vienen de la API; la cabecera X-Organization-Id la valida el backend.
 */
export function OrganizationSelector() {
  const { status, request, organizationId, selectOrganization } = useAuth();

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
      selectOrganization(first.id);
    }
  }, [context.data, items, organizationId, selectOrganization]);

  if (!context.data?.selectorEnabled || items.length === 0) {
    return null;
  }

  return (
    <Select value={organizationId ?? undefined} onValueChange={selectOrganization}>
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
