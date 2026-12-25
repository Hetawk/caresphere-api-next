import { NextRequest } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/handler";
import { successResponse } from "@/lib/responses";
import { requireOrgUser } from "@/lib/request";
import {
  updateSenderProfile,
  deleteSenderProfile,
} from "@/services/message.service";
import { validate } from "@/lib/validate";

const updateSchema = z.object({
  name: z.string().optional(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  isDefault: z.boolean().optional(),
});

type RouteParams = { params: Promise<{ id: string }> };

export const PUT = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const { organizationId } = await requireOrgUser(req);
    const data = validate(updateSchema, await req.json());

    const profile = await updateSenderProfile(organizationId, id, data);
    return successResponse(profile);
  },
);

export const DELETE = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const { organizationId } = await requireOrgUser(req);
    await deleteSenderProfile(organizationId, id);
    return successResponse({ message: "Sender profile deleted" });
  },
);
