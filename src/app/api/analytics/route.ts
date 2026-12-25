import { NextRequest } from "next/server";
import { withErrorHandling } from "@/lib/handler";
import { successResponse } from "@/lib/responses";
import { getRequestUser } from "@/lib/request";
import { getDashboardMetrics } from "@/services/analytics.service";

export const GET = withErrorHandling(async (req: NextRequest) => {
  const currentUser = await getRequestUser(req);
  const metrics = await getDashboardMetrics(
    currentUser.id,
    currentUser.organizationId,
  );
  return successResponse(metrics);
});
