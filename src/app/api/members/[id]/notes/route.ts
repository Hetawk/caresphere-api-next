import { NextRequest } from "next/server";
import { z } from "zod";
import { withErrorHandling } from "@/lib/handler";
import { successResponse } from "@/lib/responses";
import { requireOrgUser } from "@/lib/request";
import { listNotes, addNote } from "@/services/member.service";
import { validate } from "@/lib/validate";

const createSchema = z.object({ content: z.string().min(1) });
type RouteParams = { params: Promise<{ id: string }> };

export const GET = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const { organizationId } = await requireOrgUser(req);
    const notes = await listNotes(organizationId, id);
    return successResponse(notes);
  },
);

export const POST = withErrorHandling(
  async (req: NextRequest, ctx: RouteParams) => {
    const { id } = await ctx.params;
    const currentUser = await requireOrgUser(req);
    const { content } = validate(createSchema, await req.json());

    const note = await addNote(
      currentUser.organizationId,
      id,
      content,
      currentUser.id,
    );
    return successResponse(note, { status: 201 });
  },
);
