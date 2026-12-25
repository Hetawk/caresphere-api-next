/**
 * Member service — CRUD, search, notes, activities.
 * TypeScript port of caresphere-api/app/services/member_service.py
 */

import { prisma } from "@/lib/prisma";
import { NotFoundError } from "@/lib/errors";
import { MemberStatus, Gender, Prisma } from "@prisma/client";
import { toPrismaPage } from "@/lib/pagination";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface MemberCreateInput {
  firstName: string;
  lastName?: string;
  email?: string;
  phone?: string;
  dateOfBirth?: string;
  gender?: Gender;
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  country?: string;
  memberStatus?: MemberStatus;
  membershipType?: string;
  joinDate?: string;
  photoUrl?: string;
  notes?: string;
  tags?: string[];
  customFields?: Record<string, unknown>;
  workSchool?: string;
  whatsappNumber?: string;
  wechatId?: string;
  hearAboutUs?: string;
  involvement?: string;
  comments?: string;
  consentGiven?: boolean;
}

// ─── Service ─────────────────────────────────────────────────────────────────

export async function listMembers(opts: {
  page: number;
  limit: number;
  status?: MemberStatus;
  search?: string;
  /** null = caller has no organisation, which matches nothing. */
  organizationId: string | null;
}) {
  const where: Prisma.MemberWhereInput = {
    organizationId: opts.organizationId ?? "",
  };
  if (opts.status) where.memberStatus = opts.status;
  if (opts.search) {
    where.OR = [
      { firstName: { contains: opts.search, mode: "insensitive" } },
      { lastName: { contains: opts.search, mode: "insensitive" } },
      { email: { contains: opts.search, mode: "insensitive" } },
      { phone: { contains: opts.search } },
    ];
  }

  const [items, total] = await prisma.$transaction([
    prisma.member.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...toPrismaPage(opts.page, opts.limit),
    }),
    prisma.member.count({ where }),
  ]);

  return { items, total };
}

/** A member of another organisation is reported as not found. */
export async function getMember(organizationId: string, id: string) {
  const member = await prisma.member.findFirst({
    where: { id, organizationId },
  });
  if (!member) throw new NotFoundError("Member");
  return member;
}

export async function createMember(
  data: MemberCreateInput,
  createdBy: string,
  organizationId: string,
) {
  return prisma.member.create({
    data: {
      ...data,
      organizationId,
      createdBy,
      tags: data.tags ?? [],
      customFields: (data.customFields ?? {}) as Prisma.InputJsonValue,
      dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
      joinDate: data.joinDate ? new Date(data.joinDate) : undefined,
    },
  });
}

export async function updateMember(
  organizationId: string,
  id: string,
  data: Partial<MemberCreateInput>,
) {
  await getMember(organizationId, id); // throws if not found
  return prisma.member.update({
    where: { id },
    data: {
      ...data,
      tags: data.tags,
      customFields: data.customFields as Prisma.InputJsonValue | undefined,
      dateOfBirth: data.dateOfBirth ? new Date(data.dateOfBirth) : undefined,
      joinDate: data.joinDate ? new Date(data.joinDate) : undefined,
    },
  });
}

export async function deleteMember(organizationId: string, id: string) {
  await getMember(organizationId, id);
  return prisma.member.delete({ where: { id } });
}

// ─── Notes ───────────────────────────────────────────────────────────────────

export async function listNotes(organizationId: string, memberId: string) {
  await getMember(organizationId, memberId);
  return prisma.memberNote.findMany({
    where: { memberId },
    orderBy: { createdAt: "desc" },
  });
}

export async function addNote(
  organizationId: string,
  memberId: string,
  note: string,
  createdBy: string,
) {
  await getMember(organizationId, memberId);
  return prisma.memberNote.create({
    data: { memberId, note, createdBy },
  });
}

// ─── Activities ───────────────────────────────────────────────────────────────

export async function listActivities(organizationId: string, memberId: string) {
  await getMember(organizationId, memberId);
  return prisma.memberActivity.findMany({
    where: { memberId },
    orderBy: { createdAt: "desc" },
  });
}

export async function logActivity(
  organizationId: string,
  memberId: string,
  activityType: string,
  opts?: {
    description?: string;
    metadata?: Record<string, unknown>;
    performedBy?: string;
    createdBy?: string;
  },
) {
  await getMember(organizationId, memberId);
  return prisma.memberActivity.create({
    data: {
      memberId,
      activityType,
      description: opts?.description,
      createdBy: opts?.performedBy ?? opts?.createdBy,
    },
  });
}
