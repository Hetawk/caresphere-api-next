import { NextRequest } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/handler";
import { successResponse } from "@/lib/responses";
import { validate } from "@/lib/validate";
import { getRequestUser, requireOrgUser } from "@/lib/request";
import {
  getMessage,
  updateMessage,
  deleteMessage,
} from "@/services/message.service";
import { MessageType } from "@prisma/client";

const updateSchema = z.object({
  title: z.string().optional(),
  content: z.string().optional(),
  messageType: z.nativeEnum(MessageType).optional(),
  scheduledFor: z.string().optional(),
  senderName: z.string().optional(),
  senderEmail: z.string().email().optional(),
  senderPhone: z.string().optional(),
  senderWhatsapp: z.string().optional(),
  channelLabel: z.string().optional(),
  templateId: z.string().uuid().optional(),
  senderProfileId: z.string().uuid().optional(),
  recipientMemberIds: z.array(z.string().uuid()).optional(),
  recipientEmails: z.array(z.string().email()).optional(),
  recipientGroup: z.enum(["ALL", "ACTIVE", "INACTIVE", "PENDING"]).optional(),
});

type RouteParams = { params: Promise<{ id: string }> };

export const GET = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const user = await getRequestUser(req);
    const message = await getMessage(user.id, id);
    return successResponse(message);
  },
);

export const PUT = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const user = await requireOrgUser(req);
    const body = validate(updateSchema, await req.json());

    const message = await updateMessage(user, id, body);
    return successResponse(message);
  },
);

export const DELETE = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const user = await getRequestUser(req);
    await deleteMessage(user.id, id);
    return successResponse({ message: "Message deleted" });
  },
);
