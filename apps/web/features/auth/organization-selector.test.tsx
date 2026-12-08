import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { OrganizationSelector } from "./organization-selector";

const request = vi.fn();
const selectOrganization = vi.fn();

vi.mock("./auth-provider", () => ({
  useAuth: () => ({ status: "authenticated", request, organizationId: null, selectOrganization }),
}));

function renderSelector() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OrganizationSelector />
    </QueryClientProvider>,
  );
}

describe("OrganizationSelector", () => {
  it("no muestra el selector ni pide membresías en modo single", async () => {
    request.mockReset();
    request.mockResolvedValue({ tenancyMode: "single", selectorEnabled: false });

    const { container, queryByLabelText } = renderSelector();

    await waitFor(() => {
      expect(request).toHaveBeenCalledWith("/organizations/context");
    });
    await waitFor(() => {
      expect(container.innerHTML).toBe("");
    });
    expect(queryByLabelText("Organización")).toBeNull();
    expect(request).not.toHaveBeenCalledWith("/organizations/me");
  });
});
