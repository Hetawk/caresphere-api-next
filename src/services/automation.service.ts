/**
 * Automation service — rule CRUD, execution, logs.
 * TypeScript port of caresphere-api/app/services/automation_service.py
 */

import { prisma } from "@/lib/prisma";
import { NotFoundError } from "@/lib/errors";
import { Prisma } from "@prisma/client";
import { toPrismaPage } from "@/lib/pagination";
import { config } from "@/lib/config";
import { getPassage } from "@/services/bible.service";

export async function listRules(opts: {
  page: number;
  limit: number;
  isActive?: boolean;
  createdBy: string;
}) {
  const where: Prisma.AutomationRuleWhereInput = { createdBy: opts.createdBy };
  if (opts.isActive !== undefined) where.isActive = opts.isActive;

  const [items, total] = await prisma.$transaction([
    prisma.automationRule.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...toPrismaPage(opts.page, opts.limit),
    }),
    prisma.automationRule.count({ where }),
  ]);

  return { items, total };
}

/** Rules carry no organisation, so only their creator may reach them. */
export async function getRule(userId: string, id: string) {
  const rule = await prisma.automationRule.findFirst({
    where: { id, createdBy: userId },
  });
  if (!rule) throw new NotFoundError("Automation rule");
  return rule;
}

export async function createRule(
  data: {
    name: string;
    description?: string;
    triggerType: string;
    triggerConfig?: Record<string, unknown>;
    actionType: string;
    actionConfig?: Record<string, unknown>;
    conditions?: Record<string, unknown>;
  },
  createdBy: string,
) {
  return prisma.automationRule.create({
    data: {
      ...data,
      triggerConfig: (data.triggerConfig ?? {}) as Prisma.InputJsonValue,
      actionConfig: (data.actionConfig ?? {}) as Prisma.InputJsonValue,
      conditions: (data.conditions ?? {}) as Prisma.InputJsonValue,
      createdBy,
    },
  });
}

export async function updateRule(
  userId: string,
  id: string,
  data: {
    name?: string;
    description?: string;
    triggerType?: string;
    actionType?: string;
    triggerConfig?: Record<string, unknown>;
    actionConfig?: Record<string, unknown>;
    conditions?: Record<string, unknown>;
    isActive?: boolean;
  },
) {
  await getRule(userId, id);
  return prisma.automationRule.update({
    where: { id },
    data: {
      ...data,
      triggerConfig: data.triggerConfig as Prisma.InputJsonValue | undefined,
      actionConfig: data.actionConfig as Prisma.InputJsonValue | undefined,
      conditions: data.conditions as Prisma.InputJsonValue | undefined,
    },
  });
}

export async function deleteRule(userId: string, id: string) {
  await getRule(userId, id);
  return prisma.automationRule.delete({ where: { id } });
}

export async function executeRule(
  userId: string,
  id: string,
  triggerData?: Record<string, unknown>,
) {
  const rule = await getRule(userId, id);
  if (!rule.isActive) {
    throw new Error("Cannot execute an inactive automation rule");
  }

  if (!config.FEATURE_AUTOMATION) {
    throw new Error("Automation feature is disabled");
  }

  const startedAt = Date.now();
  let status = "success";
  let errorMessage: string | undefined;
  let actionResult: Record<string, unknown> = {};

  try {
    const actionConfig = (rule.actionConfig ?? {}) as Record<string, unknown>;

    if (rule.actionType === "fetch_bible_passage") {
      const reference = String(actionConfig.bibleReference ?? "JHN.3.16");
      const translationId = actionConfig.translationId
        ? String(actionConfig.translationId)
        : undefined;
      const passage = await getPassage(reference, translationId);
      actionResult = {
        executed: true,
        actionType: rule.actionType,
        timestamp: new Date(),
        bible: {
          reference,
          translationId: translationId ?? null,
          passage,
        },
      };
    } else {
      // Placeholder execution logic for non-Bible actions
      actionResult = {
        executed: true,
        actionType: rule.actionType,
        timestamp: new Date(),
      };
    }

    await prisma.automationRule.update({
      where: { id },
      data: {
        lastRunAt: new Date(),
        runCount: { increment: 1 },
        successCount: { increment: 1 },
      },
    });
  } catch (err) {
    status = "failure";
    errorMessage = err instanceof Error ? err.message : String(err);
    await prisma.automationRule.update({
      where: { id },
      data: { failureCount: { increment: 1 } },
    });
  }

  return prisma.automationLog.create({
    data: {
      ruleId: id,
      status,
      triggerData: (triggerData ?? {}) as Prisma.InputJsonValue,
      actionResult: actionResult as Prisma.InputJsonValue,
      errorMessage,
      executionTimeMs: Date.now() - startedAt,
      executedAt: new Date(),
    },
  });
}

export async function listLogs(opts: {
  userId: string;
  ruleId?: string;
  limit: number;
}) {
  return prisma.automationLog.findMany({
    where: {
      rule: { createdBy: opts.userId },
      ...(opts.ruleId ? { ruleId: opts.ruleId } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: opts.limit,
  });
}
