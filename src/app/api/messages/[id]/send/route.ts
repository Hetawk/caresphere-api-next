import { NextRequest } from "next/server";
import { withErrorHandling } from "@/lib/handler";
import { successResponse } from "@/lib/responses";
import { requireOrgUser } from "@/lib/request";
import { sendMessage } from "@/services/message.service";

type RouteParams = { params: Promise<{ id: string }> };

export const POST = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const user = await requireOrgUser(req);
    const result = await sendMessage(user.id, id);
    return successResponse(result);
  },
);
