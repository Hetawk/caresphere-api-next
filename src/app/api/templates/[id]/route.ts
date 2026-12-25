import { NextRequest } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/handler";
import { successResponse } from "@/lib/responses";
import { validate } from "@/lib/validate";
import { getRequestUser } from "@/lib/request";
import {
  getTemplate,
  updateTemplate,
  deleteTemplate,
} from "@/services/template.service";
import { TemplateType, UserRole } from "@prisma/client";

const updateSchema = z.object({
  name: z.string().optional(),
  subject: z.string().optional(),
  content: z.string().optional(),
  templateType: z.nativeEnum(TemplateType).optional(),
  variables: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
});

type RouteParams = { params: Promise<{ id: string }> };

function toActor(user: Awaited<ReturnType<typeof getRequestUser>>) {
  return {
    userId: user.id,
    organizationId: user.organizationId ?? undefined,
    isPlatformOwner: user.role === UserRole.KINGDOM_SUPER_ADMIN,
  };
}

export const GET = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const user = await getRequestUser(req);
    const template = await getTemplate(id, user.organizationId ?? undefined);
    return successResponse(template);
  },
);

export const PUT = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const currentUser = await getRequestUser(req);
    const body = validate(updateSchema, await req.json());
    const { template, forked } = await updateTemplate(
      id,
      body,
      toActor(currentUser),
    );
    // If the system template was forked, return 201 with the new org-copy
    return successResponse(
      { ...template, _forked: forked },
      { status: forked ? 201 : 200 },
    );
  },
);

export const PATCH = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const currentUser = await getRequestUser(req);
    const body = validate(updateSchema, await req.json());
    const { template, forked } = await updateTemplate(
      id,
      body,
      toActor(currentUser),
    );
    // If forked: 201 with new ID so the client can update its local state
    return successResponse(
      { ...template, _forked: forked },
      { status: forked ? 201 : 200 },
    );
  },
);

export const DELETE = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const currentUser = await getRequestUser(req);
    await deleteTemplate(id, toActor(currentUser));
    return successResponse({ message: "Template deleted" });
  },
);
