import type { ApiRequest } from "../api/client";
import { buildQuery } from "../catalog/api";
import type { ReportOverview } from "./types";

export function getReportOverview(
  request: ApiRequest,
  params: { from?: string; to?: string } = {},
): Promise<ReportOverview> {
  return request<ReportOverview>(`/reports/overview?${buildQuery(params)}`);
}
