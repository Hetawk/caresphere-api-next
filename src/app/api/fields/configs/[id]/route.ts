import { NextRequest } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/handler";
import { successResponse } from "@/lib/responses";
import { requireOrgUser } from "@/lib/request";
import {
  getFieldConfiguration,
  updateFieldConfiguration,
  deleteFieldConfiguration,
} from "@/services/field-config.service";
import { UserRole } from "@prisma/client";
import { validate } from "@/lib/validate";

const updateSchema = z.object({
  fieldLabel: z.string().optional(),
  isRequired: z.boolean().optional(),
  defaultValue: z.string().optional(),
  options: z.array(z.string()).optional(),
  displayOrder: z.number().int().optional(),
  description: z.string().optional(),
  placeholder: z.string().optional(),
  isVisible: z.boolean().optional(),
  isSearchable: z.boolean().optional(),
});

type RouteParams = { params: Promise<{ id: string }> };

export const GET = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const { organizationId } = await requireOrgUser(
      req,
      UserRole.SUPER_ADMIN,
      UserRole.ADMIN,
    );
    const cfg = await getFieldConfiguration(organizationId, id);
    return successResponse(cfg);
  },
);

export const PUT = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const { organizationId } = await requireOrgUser(
      req,
      UserRole.SUPER_ADMIN,
      UserRole.ADMIN,
    );
    const data = validate(updateSchema, await req.json());

    const cfg = await updateFieldConfiguration(organizationId, id, data);
    return successResponse(cfg);
  },
);

export const DELETE = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const { organizationId } = await requireOrgUser(
      req,
      UserRole.SUPER_ADMIN,
      UserRole.ADMIN,
    );
    await deleteFieldConfiguration(organizationId, id);
    return successResponse({ message: "Field configuration deleted" });
  },
);
