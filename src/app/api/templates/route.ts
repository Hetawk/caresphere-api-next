import { NextRequest } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/handler";
import { successResponse } from "@/lib/responses";
import { validate } from "@/lib/validate";
import { getRequestUser } from "@/lib/request";
import { parsePaginationParams, paginationMeta } from "@/lib/pagination";
import { listTemplates, createTemplate } from "@/services/template.service";
import { TemplateType, UserRole } from "@prisma/client";
import { AuthorizationError } from "@/lib/errors";

const createSchema = z.object({
  name: z.string().min(1),
  subject: z.string().optional(),
  content: z.string().min(1),
  templateType: z.nativeEnum(TemplateType).optional(),
  variables: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
});

export const GET = withErrorHandling(async (req: NextRequest) => {
  const currentUser = await getRequestUser(req);
  const sp = req.nextUrl.searchParams;
  const { page, limit } = parsePaginationParams(sp);
  const type = sp.get("type") as TemplateType | null;
  const search = sp.get("search") ?? undefined;
  const category = sp.get("category") ?? undefined;

  const { items, total } = await listTemplates({
    page,
    limit,
    organizationId: currentUser.organizationId ?? undefined,
    templateType: type ?? undefined,
    category,
    search,
  });

  return successResponse(items, {
    metadata: paginationMeta(total, page, limit),
  });
});

export const POST = withErrorHandling(async (req: NextRequest) => {
  const currentUser = await getRequestUser(req);
  // Without an organisation the template would be a system one, seen by all.
  if (
    !currentUser.organizationId &&
    currentUser.role !== UserRole.KINGDOM_SUPER_ADMIN
  ) {
    throw new AuthorizationError("You are not part of an organisation.");
  }
  const body = validate(createSchema, await req.json());
  const template = await createTemplate(
    body,
    currentUser.id,
    currentUser.organizationId ?? undefined,
  );
  return successResponse(template, { status: 201 });
});
