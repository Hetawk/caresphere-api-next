import { NextRequest } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/handler";
import { successResponse } from "@/lib/responses";
import { requireOrgUser } from "@/lib/request";
import { listActivities, logActivity } from "@/services/member.service";
import { validate } from "@/lib/validate";

const createSchema = z.object({
  activityType: z.string().min(1),
  description: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

type RouteParams = { params: Promise<{ id: string }> };

export const GET = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const { organizationId } = await requireOrgUser(req);
    const activities = await listActivities(organizationId, id);
    return successResponse(activities);
  },
);

export const POST = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const currentUser = await requireOrgUser(req);
    const data = validate(createSchema, await req.json());

    const activity = await logActivity(
      currentUser.organizationId,
      id,
      data.activityType,
      {
      description: data.description,
      metadata: data.metadata as Record<string, unknown> | undefined,
        performedBy: currentUser.id,
      },
    );
    return successResponse(activity, { status: 201 });
  },
);
