import { NextRequest } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/handler";
import { successResponse } from "@/lib/responses";
import { requireOrgUser } from "@/lib/request";
import {
  listFieldConfigurations,
  createFieldConfiguration,
} from "@/services/field-config.service";
import { EntityType, FieldType, UserRole } from "@prisma/client";
import { validate } from "@/lib/validate";

const createSchema = z.object({
  fieldKey: z.string().min(1),
  fieldLabel: z.string().min(1),
  fieldType: z.nativeEnum(FieldType).optional(),
  entityType: z.nativeEnum(EntityType),
  isRequired: z.boolean().optional(),
  defaultValue: z.string().optional(),
  options: z.array(z.string()).optional(),
  displayOrder: z.number().int().optional(),
  description: z.string().optional(),
  placeholder: z.string().optional(),
});

export const GET = withErrorHandling(async (req: NextRequest) => {
  const { organizationId } = await requireOrgUser(
    req,
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
  );
  const entityType = req.nextUrl.searchParams.get(
    "entityType",
  ) as EntityType | null;
  const configs = await listFieldConfigurations(
    organizationId,
    entityType ?? undefined,
  );
  return successResponse(configs);
});

export const POST = withErrorHandling(async (req: NextRequest) => {
  const currentUser = await requireOrgUser(
    req,
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
  );
  const data = validate(createSchema, await req.json());

  const config = await createFieldConfiguration({
    ...data,
    organizationId: currentUser.organizationId,
  });
  return successResponse(config, { status: 201 });
});
