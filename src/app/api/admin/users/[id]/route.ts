import { NextRequest } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/handler";
import { successResponse } from "@/lib/responses";
import {
  NotFoundError,
  AuthorizationError,
  ValidationError,
} from "@/lib/errors";
import { effectiveRole, setMembershipRole } from "@/lib/roles";
import { requireRoles } from "@/lib/request";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { UserRole, UserStatus } from "@prisma/client";
import { validate } from "@/lib/validate";

const updateSchema = z.object({
  email: z.string().email().optional(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  role: z.nativeEnum(UserRole).optional(),
  status: z.nativeEnum(UserStatus).optional(),
  password: z.string().min(8).optional(),
});

type RouteParams = { params: Promise<{ id: string }> };

/**
 * Shared guard: the target must be in the actor's organisation and must not
 * outrank the actor. When the change affects the whole account (login, status,
 * deletion), the target must not belong to any other organisation either, or
 * it would give the actor access to that one.
 */
async function resolveTarget(
  actor: { id: string; role: UserRole; organizationId: string | null },
  targetId: string,
  affectsAccount: boolean,
) {
  const target = await prisma.user.findUnique({ where: { id: targetId } });
  if (!target) throw new NotFoundError("User");

  // KINGDOM_SUPER_ADMIN accounts are never touchable by org-level admins
  if (target.role === UserRole.KINGDOM_SUPER_ADMIN)
    throw new AuthorizationError("This account cannot be modified.");

  // Target must belong to the same organisation
  if (!actor.organizationId || target.organizationId !== actor.organizationId)
    throw new AuthorizationError(
      "You can only manage users within your organisation.",
    );

  if (actor.role === UserRole.KINGDOM_SUPER_ADMIN || actor.id === target.id)
    return target;

  if (
    actor.role !== UserRole.SUPER_ADMIN &&
    (await effectiveRole(target)) === UserRole.SUPER_ADMIN
  )
    throw new AuthorizationError(
      "Only a SUPER_ADMIN can modify a SUPER_ADMIN account.",
    );

  if (!affectsAccount) return target;

  const elsewhere = await prisma.organizationUser.count({
    where: {
      userId: target.id,
      organizationId: { not: actor.organizationId },
    },
  });
  if (elsewhere > 0)
    throw new AuthorizationError(
      "This user also belongs to another organisation; their sign-in and status cannot be changed here.",
    );

  return target;
}

export const PUT = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const actor = await requireRoles(req, UserRole.SUPER_ADMIN, UserRole.ADMIN);

    const { password, role, ...rest } = validate(
      updateSchema,
      await req.json(),
    );

    await resolveTarget(
      actor,
      id,
      Boolean(password || rest.email || rest.status),
    );

    // Prevent escalating anyone to KINGDOM_SUPER_ADMIN
    if (role === UserRole.KINGDOM_SUPER_ADMIN)
      throw new AuthorizationError("Cannot assign KINGDOM_SUPER_ADMIN role.");

    // ADMIN cannot promote to SUPER_ADMIN
    if (actor.role === UserRole.ADMIN && role === UserRole.SUPER_ADMIN)
      throw new AuthorizationError(
        "ADMINs cannot assign the SUPER_ADMIN role.",
      );

    const updates: Record<string, unknown> = { ...rest };
    if (role) updates.role = role;
    if (password) updates.passwordHash = await hashPassword(password);

    if (role) {
      const owned = await prisma.organizationUser.findFirst({
        where: {
          userId: id,
          organizationId: actor.organizationId!,
          isOwner: true,
        },
      });
      if (owned && role !== UserRole.SUPER_ADMIN)
        throw new ValidationError({
          role: "The organisation owner's role cannot be changed.",
        });
      await setMembershipRole(id, actor.organizationId!, role);
    }

    const updated = await prisma.user.update({
      where: { id },
      data: updates,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        status: true,
      },
    });

    return successResponse(updated);
  },
);

// PATCH is an alias for PUT — both HTTP verbs are supported
export const PATCH = PUT;

export const DELETE = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const actor = await requireRoles(req, UserRole.SUPER_ADMIN);

    await resolveTarget(actor, id, true);

    await prisma.user.delete({ where: { id } });

    return successResponse({ message: "User deleted permanently." });
  },
);
