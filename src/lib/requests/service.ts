import { randomUUID } from "node:crypto";

import type {
  CreateRequestInput,
  RequestDTO,
  RequestFilters,
  RequestRecord,
  TransitionInput,
  UpdateDraftInput,
  User,
} from "@/lib/domain";
import { AppError } from "@/lib/errors";
import type { VouchRepository } from "@/lib/repository/types";
import { evaluateTransition } from "@/lib/workflow";

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeNote(note: string | undefined): string | null {
  const trimmed = note?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Business logic for requests. It has no knowledge of HTTP or React: callers
 * pass an authenticated actor and validated input, and receive domain results
 * or typed AppErrors.
 */
export class RequestService {
  constructor(private readonly repository: VouchRepository) {}

  async listUsers(): Promise<User[]> {
    return this.repository.listUsers();
  }

  async listRequests(
    actor: User,
    filters: RequestFilters = {},
  ): Promise<RequestDTO[]> {
    const requests = await this.repository.listRequests({
      ...filters,
      // Creators only ever see their own requests. This is applied here, not
      // trusted from a query parameter.
      createdBy: actor.role === "Creator" ? actor.id : undefined,
    });
    return this.toDTOs(requests);
  }

  async getRequest(actor: User, requestId: string): Promise<RequestDTO> {
    const request = await this.requireRequest(requestId);

    if (actor.role === "Creator" && request.createdBy !== actor.id) {
      throw new AppError(
        "FORBIDDEN",
        403,
        "You can only view requests that you created.",
        { reason: "NOT_REQUEST_OWNER" },
      );
    }

    return this.toDTO(request);
  }

  async createRequest(
    actor: User,
    input: CreateRequestInput,
  ): Promise<RequestDTO> {
    if (actor.role !== "Creator") {
      throw new AppError(
        "FORBIDDEN",
        403,
        "Only a Creator can create requests.",
        { reason: "ROLE_NOT_ALLOWED" },
      );
    }

    const timestamp = nowIso();
    const request = await this.repository.createRequest({
      id: `req_${randomUUID()}`,
      title: input.title,
      description: input.description,
      createdBy: actor.id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    return this.toDTO(request);
  }

  async updateDraft(
    actor: User,
    requestId: string,
    input: UpdateDraftInput,
  ): Promise<RequestDTO> {
    const request = await this.requireRequest(requestId);

    if (actor.role !== "Creator") {
      throw new AppError(
        "FORBIDDEN",
        403,
        "Only a Creator can edit draft requests.",
        { reason: "ROLE_NOT_ALLOWED" },
      );
    }
    if (request.createdBy !== actor.id) {
      throw new AppError(
        "FORBIDDEN",
        403,
        "Only the creator of this request can edit it.",
        { reason: "NOT_REQUEST_OWNER" },
      );
    }
    if (request.status !== "Draft") {
      throw new AppError(
        "CONFLICT",
        409,
        "Only draft requests can be edited.",
        { status: request.status },
      );
    }

    const updated = await this.repository.updateDraft(requestId, {
      ...input,
      updatedAt: nowIso(),
    });

    if (!updated) {
      return this.throwIfChanged(requestId);
    }

    return this.toDTO(updated);
  }

  async transition(
    actor: User,
    requestId: string,
    input: TransitionInput,
  ): Promise<RequestDTO> {
    const request = await this.requireRequest(requestId);
    const evaluation = evaluateTransition(request, actor, input.to);

    if (!evaluation.allowed) {
      if (evaluation.reason === "INVALID_TRANSITION") {
        throw new AppError("INVALID_TRANSITION", 409, evaluation.message, {
          from: request.status,
          to: input.to,
          allowedTargets: evaluation.allowedTargets,
        });
      }

      throw new AppError("FORBIDDEN", 403, evaluation.message, {
        reason: evaluation.reason,
        allowedTargets: evaluation.allowedTargets,
      });
    }

    const timestamp = nowIso();
    const patch = {
      status: input.to,
      updatedAt: timestamp,
      ...(input.to === "Submitted" ? { submittedAt: timestamp } : {}),
      ...(input.to === "Approved" || input.to === "Rejected"
        ? {
            reviewedAt: timestamp,
            reviewedBy: actor.id,
            reviewNote: normalizeNote(input.note),
          }
        : {}),
    };

    const updated = await this.repository.applyTransition(
      requestId,
      request.status,
      patch,
    );

    if (!updated) {
      const current = await this.repository.findRequestById(requestId);
      if (!current) {
        throw new AppError("NOT_FOUND", 404, "Request not found.");
      }
      throw new AppError(
        "CONFLICT",
        409,
        "This request changed before your action was applied. Review its current status and try again.",
        { currentStatus: current.status },
      );
    }

    return this.toDTO(updated);
  }

  private async requireRequest(requestId: string): Promise<RequestRecord> {
    const request = await this.repository.findRequestById(requestId);
    if (!request) {
      throw new AppError("NOT_FOUND", 404, "Request not found.");
    }
    return request;
  }

  private async throwIfChanged(requestId: string): Promise<never> {
    const current = await this.repository.findRequestById(requestId);
    if (!current) {
      throw new AppError("NOT_FOUND", 404, "Request not found.");
    }
    throw new AppError(
      "CONFLICT",
      409,
      "This request changed while you were editing. Refresh and try again.",
      { currentStatus: current.status },
    );
  }

  private async toDTO(request: RequestRecord): Promise<RequestDTO> {
    const users = await this.repository.listUsers();
    return resolveRequest(request, users);
  }

  private async toDTOs(requests: RequestRecord[]): Promise<RequestDTO[]> {
    if (requests.length === 0) return [];
    const users = await this.repository.listUsers();
    return requests.map((request) => resolveRequest(request, users));
  }
}

function resolveRequest(request: RequestRecord, users: User[]): RequestDTO {
  const creator = users.find((user) => user.id === request.createdBy);
  if (!creator) {
    throw new Error(
      `Data integrity error: creator ${request.createdBy} is missing for ${request.id}.`,
    );
  }
  const reviewer = request.reviewedBy
    ? (users.find((user) => user.id === request.reviewedBy) ?? null)
    : null;

  return { ...request, creator, reviewer };
}
