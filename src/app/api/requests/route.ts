import { authenticate, handleRoute, ok, parseWith, readJsonBody } from "@/lib/http";
import {
  createRequestSchema,
  listRequestsQuerySchema,
} from "@/lib/schemas";

export async function GET(request: Request): Promise<Response> {
  return handleRoute(async () => {
    const { actor, service } = await authenticate();
    const url = new URL(request.url);
    const filters = parseWith(
      listRequestsQuerySchema,
      Object.fromEntries(url.searchParams.entries()),
    );
    return ok(await service.listRequests(actor, filters));
  });
}

export async function POST(request: Request): Promise<Response> {
  return handleRoute(async () => {
    const { actor, service } = await authenticate();
    const body = await readJsonBody(request);
    const input = parseWith(createRequestSchema, body);
    const created = await service.createRequest(actor, input);
    return ok(created, {
      status: 201,
      headers: { Location: `/api/requests/${created.id}` },
    });
  });
}
