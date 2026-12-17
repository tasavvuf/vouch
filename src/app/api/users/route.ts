import { cookies } from "next/headers";

import { handleRoute, ok } from "@/lib/http";
import { getRepository } from "@/lib/repository";
import { RequestService } from "@/lib/requests/service";

export async function GET(): Promise<Response> {
  // Demo identities live in Postgres when DATABASE_URL is configured, so this
  // handler must render per request. Opting in before the error boundary keeps
  // Next.js's prerender signal out of the route's catch block.
  await cookies();

  return handleRoute(async () => {
    const service = new RequestService(getRepository());
    return ok(await service.listUsers());
  });
}
