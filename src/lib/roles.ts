/**
 * Organisation roles. A user's authority comes from their membership of the
 * organisation that is currently active, not from the account-wide column,
 * so a role held in one organisation never carries into another.
 */
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const ROLE_BY_NAME: Record<string, UserRole> = {
  super_admin: UserRole.SUPER_ADMIN,
  admin: UserRole.ADMIN,
  ministry_leader: UserRole.MINISTRY_LEADER,
  volunteer: UserRole.VOLUNTEER,
  member: UserRole.MEMBER,
};

const ROLE_LABELS: Partial<Record<UserRole, string>> = {
  SUPER_ADMIN: "Super Administrator",
  ADMIN: "Administrator",
  MINISTRY_LEADER: "Ministry Leader",
  VOLUNTEER: "Volunteer",
  MEMBER: "Member",
};

interface Membership {
  isOwner: boolean;
  isActive?: boolean;
  role: { name: string } | null;
}

/**
 * Role held through one membership. Accounts created by an organisation admin
 * have no membership row; for those the account role applies.
 */
export function roleFromMembership(
  accountRole: UserRole,
  membership: Membership | null | undefined,
): UserRole {
  if (accountRole === UserRole.KINGDOM_SUPER_ADMIN) return accountRole;
  if (!membership) return accountRole;
  if (membership.isActive === false) return UserRole.MEMBER;
  if (membership.isOwner) return UserRole.SUPER_ADMIN;
  return ROLE_BY_NAME[membership.role?.name ?? ""] ?? UserRole.MEMBER;
}

/** The role a user has right now, in their active organisation. */
export async function effectiveRole(user: {
  id: string;
  role: UserRole;
  organizationId: string | null;
}): Promise<UserRole> {
  if (user.role === UserRole.KINGDOM_SUPER_ADMIN) return user.role;
  if (!user.organizationId) return UserRole.MEMBER;

  const membership = await prisma.organizationUser.findFirst({
    where: { userId: user.id, organizationId: user.organizationId },
    include: { role: true },
  });
  return roleFromMembership(user.role, membership);
}

/**
 * Keep an existing membership in step with a role granted by an admin.
 * Does nothing when the user has no membership row in the organisation.
 */
export async function setMembershipRole(
  userId: string,
  organizationId: string,
  role: UserRole,
): Promise<void> {
  if (role === UserRole.KINGDOM_SUPER_ADMIN) return;

  const membership = await prisma.organizationUser.findFirst({
    where: { userId, organizationId },
  });
  if (!membership) return;

  const name = role.toLowerCase();
  const orgRole =
    (await prisma.role.findFirst({ where: { organizationId, name } })) ??
    (await prisma.role.create({
      data: {
        organizationId,
        name,
        displayName: ROLE_LABELS[role] ?? name,
        isSystem: role === UserRole.SUPER_ADMIN,
      },
    }));

  await prisma.organizationUser.update({
    where: { id: membership.id },
    data: { roleId: orgRole.id },
  });
}
