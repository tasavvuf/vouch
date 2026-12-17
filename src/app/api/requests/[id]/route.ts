import {
  authenticate,
  handleRoute,
  ok,
  parseWith,
  readJsonBody,
} from "@/lib/http";
import { requestIdSchema, updateDraftSchema } from "@/lib/schemas";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(
  _request: Request,
  { params }: RouteParams,
): Promise<Response> {
  return handleRoute(async () => {
    const { actor, service } = await authenticate();
    const { id } = await params;
    const requestId = parseWith(requestIdSchema, id);
    return ok(await service.getRequest(actor, requestId));
  });
}

export async function PATCH(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  return handleRoute(async () => {
    const { actor, service } = await authenticate();
    const { id } = await params;
    const requestId = parseWith(requestIdSchema, id);
    const body = await readJsonBody(request);
    const input = parseWith(updateDraftSchema, body);
    return ok(await service.updateDraft(actor, requestId, input));
  });
}
