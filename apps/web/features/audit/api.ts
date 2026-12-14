import type { ApiRequest } from "../api/client";
import type { PaginatedAuditLogs } from "./types";

export function listAuditLogs(
  request: ApiRequest,
  params: { page?: number; pageSize?: number } = {},
): Promise<PaginatedAuditLogs> {
  const search = new URLSearchParams();
  search.set("page", String(params.page ?? 1));
  search.set("pageSize", String(params.pageSize ?? 20));
  return request<PaginatedAuditLogs>(`/audit?${search.toString()}`);
}
