import { NextRequest } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/handler";
import { successResponse } from "@/lib/responses";
import { validate } from "@/lib/validate";
import { getRequestUser, requireOrgUser } from "@/lib/request";
import {
  listSenderProfiles,
  createSenderProfile,
} from "@/services/message.service";

const createSchema = z.object({
  name: z.string().min(1),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  isDefault: z.boolean().optional(),
});

export const GET = withErrorHandling(async (req: NextRequest) => {
  const currentUser = await getRequestUser(req);
  const profiles = await listSenderProfiles(currentUser.organizationId);
  return successResponse(profiles);
});

export const POST = withErrorHandling(async (req: NextRequest) => {
  const currentUser = await requireOrgUser(req);
  const profile = await createSenderProfile(
    validate(createSchema, await req.json()),
    currentUser.id,
    currentUser.organizationId,
  );
  return successResponse(profile, { status: 201 });
});
