import {
  authenticate,
  handleRoute,
  ok,
  parseWith,
  readJsonBody,
} from "@/lib/http";
import { requestIdSchema, transitionRequestSchema } from "@/lib/schemas";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(
  request: Request,
  { params }: RouteParams,
): Promise<Response> {
  return handleRoute(async () => {
    const { actor, service } = await authenticate();
    const { id } = await params;
    const requestId = parseWith(requestIdSchema, id);
    const body = await readJsonBody(request);
    const input = parseWith(transitionRequestSchema, body);
    return ok(await service.transition(actor, requestId, input));
  });
}
