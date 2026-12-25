import { NextRequest } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/handler";
import { successResponse } from "@/lib/responses";
import { validate } from "@/lib/validate";
import { getRequestUser, requireRoles } from "@/lib/request";
import { AuthorizationError } from "@/lib/errors";
import {
  getSenderSetting,
  createOrUpdateSenderSetting,
  deleteSenderSetting,
  getResolvedSenderSettings,
} from "@/services/settings.service";
import { SettingScope, UserRole } from "@prisma/client";
import { getUserOrganization } from "@/services/organization.service";

const upsertSchema = z.object({
  scope: z.nativeEnum(SettingScope),
  referenceId: z.string().optional(),
  senderName: z.string().optional(),
  senderEmail: z.string().email().optional(),
  senderPhone: z.string().optional(),
});

const deleteSchema = z.object({
  scope: z.nativeEnum(SettingScope),
  referenceId: z.string().optional(),
});

/**
 * Which setting an admin may touch. GLOBAL belongs to the platform owner,
 * ORGANIZATION to the caller's active organisation, USER to the caller.
 */
function resolveTarget(
  user: { id: string; role: UserRole; organizationId: string | null },
  scope: SettingScope,
  referenceId?: string,
) {
  if (scope === SettingScope.GLOBAL) {
    if (user.role !== UserRole.KINGDOM_SUPER_ADMIN) {
      throw new AuthorizationError(
        "Only the platform owner can manage global sender settings.",
      );
    }
    return { referenceId: undefined, organizationId: null };
  }

  const own =
    scope === SettingScope.USER ? user.id : (user.organizationId ?? undefined);
  if (!own || (referenceId && referenceId !== own)) {
    throw new AuthorizationError("You can only manage your own settings.");
  }
  return {
    referenceId: own,
    organizationId:
      scope === SettingScope.ORGANIZATION ? user.organizationId : null,
  };
}

/**
 * GET /api/settings/senders            — Admin: get raw sender setting by scope/referenceId
 * GET /api/settings/senders?resolved=1 — Any auth user: get effective (resolved) sender settings
 */
export const GET = withErrorHandling(async (req: NextRequest) => {
  const sp = req.nextUrl.searchParams;

  // ?resolved=true  → return the effective sender settings for the current user
  if (sp.get("resolved") === "true" || sp.get("resolved") === "1") {
    const currentUser = await getRequestUser(req);
    const org = await getUserOrganization(currentUser.id);
    const resolved = await getResolvedSenderSettings(currentUser.id, org?.id);
    return successResponse(resolved);
  }

  // Default: admin-only raw lookup
  const user = await requireRoles(req, UserRole.SUPER_ADMIN, UserRole.ADMIN);
  const scope = validate(
    z.nativeEnum(SettingScope),
    sp.get("scope") ?? SettingScope.GLOBAL,
  );
  const target = resolveTarget(
    user,
    scope,
    sp.get("referenceId") ?? undefined,
  );
  const setting = await getSenderSetting(scope, target.referenceId);
  return successResponse(setting ?? null);
});

export const POST = withErrorHandling(async (req: NextRequest) => {
  const user = await requireRoles(req, UserRole.SUPER_ADMIN, UserRole.ADMIN);
  const { scope, referenceId, ...data } = validate(
    upsertSchema,
    await req.json(),
  );
  const target = resolveTarget(user, scope, referenceId);
  const setting = await createOrUpdateSenderSetting(scope, target.referenceId, {
    ...data,
    organizationId: target.organizationId,
  });
  return successResponse(setting);
});

export const DELETE = withErrorHandling(async (req: NextRequest) => {
  const user = await requireRoles(req, UserRole.SUPER_ADMIN, UserRole.ADMIN);
  const { scope, referenceId } = validate(deleteSchema, await req.json());
  const target = resolveTarget(user, scope, referenceId);
  await deleteSenderSetting(scope, target.referenceId);
  return successResponse({ message: "Setting deleted" });
});
