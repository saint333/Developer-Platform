import type { ApiRequest } from "../api/client";
import type { Organization, OrganizationMember } from "./types";

export function getCurrentOrganization(request: ApiRequest): Promise<Organization> {
  return request<Organization>("/organizations/current");
}

export function updateCurrentOrganization(
  request: ApiRequest,
  input: { name?: string; slug?: string },
): Promise<Organization> {
  return request<Organization>("/organizations/current", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function listMembers(request: ApiRequest): Promise<OrganizationMember[]> {
  return request<OrganizationMember[]>("/organizations/current/members");
}

export function addMember(request: ApiRequest, email: string): Promise<OrganizationMember> {
  return request<OrganizationMember>("/organizations/current/members", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function updateMemberStatus(
  request: ApiRequest,
  userId: string,
  status: "ACTIVE" | "SUSPENDED",
): Promise<OrganizationMember> {
  return request<OrganizationMember>(`/organizations/current/members/${userId}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function removeMember(request: ApiRequest, userId: string): Promise<void> {
  return request<undefined>(`/organizations/current/members/${userId}`, { method: "DELETE" });
}
