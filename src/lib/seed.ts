import type {
  RequestRecord,
  RequestStatus,
  User,
} from "@/lib/domain";

export const DEFAULT_USER_ID = "usr_maya";

export const SEED_USERS: readonly User[] = [
  {
    id: "usr_maya",
    name: "Maya Chen",
    role: "Creator",
    title: "Product Designer",
  },
  {
    id: "usr_jonas",
    name: "Jonas Weber",
    role: "Creator",
    title: "Operations Manager",
  },
  {
    id: "usr_amara",
    name: "Amara Okafor",
    role: "Reviewer",
    title: "Finance Director",
  },
] as const;

interface SeedRequestInput {
  id: string;
  title: string;
  description: string;
  status: RequestStatus;
  createdBy: string;
  createdAtMinutesAgo: number;
  updatedAtMinutesAgo: number;
  submittedAtMinutesAgo?: number;
  reviewedAtMinutesAgo?: number;
  reviewedBy?: string;
  reviewNote?: string;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const SEED_REQUESTS: readonly SeedRequestInput[] = [
  {
    id: "req_venue_shortlist",
    title: "Offsite venue shortlist",
    description:
      "Shortlist three venues in the 40 to 60 person range for the February planning offsite. Include accessibility notes, catering minimums, and a cancellation policy for each option before we book.",
    status: "Draft",
    createdBy: "usr_maya",
    createdAtMinutesAgo: 2 * DAY / MINUTE,
    updatedAtMinutesAgo: 3 * HOUR / MINUTE,
  },
  {
    id: "req_analytics_access",
    title: "Analytics workspace access",
    description:
      "Requesting editor access to the product analytics workspace for the onboarding research project. Access is needed for six weeks to build funnels and share a read-only dashboard with design.",
    status: "Draft",
    createdBy: "usr_maya",
    createdAtMinutesAgo: 1 * DAY / MINUTE,
    updatedAtMinutesAgo: 20 * HOUR / MINUTE,
  },
  {
    id: "req_research_stipend",
    title: "Customer research stipend",
    description:
      "Approve an $1,800 stipend pool for twelve 45-minute interviews with newly activated accounts. Funds cover participant incentives and are distributed through the existing gift card vendor.",
    status: "Submitted",
    createdBy: "usr_maya",
    createdAtMinutesAgo: 4 * DAY / MINUTE,
    updatedAtMinutesAgo: 1 * DAY / MINUTE,
    submittedAtMinutesAgo: 1 * DAY / MINUTE,
  },
  {
    id: "req_design_tools",
    title: "Design tooling renewal",
    description:
      "Renew the shared design tooling plan for six seats across product and brand. The quote includes unlimited version history and a 12 percent annual billing discount.",
    status: "Approved",
    createdBy: "usr_maya",
    createdAtMinutesAgo: 12 * DAY / MINUTE,
    updatedAtMinutesAgo: 8 * DAY / MINUTE,
    submittedAtMinutesAgo: 10 * DAY / MINUTE,
    reviewedAtMinutesAgo: 8 * DAY / MINUTE,
    reviewedBy: "usr_amara",
    reviewNote:
      "Approved for the annual plan. Keep the seat count at six and revisit in Q3.",
  },
  {
    id: "req_standing_desks",
    title: "Standing desks for the design pod",
    description:
      "Replace the four fixed desks in the design pod with height-adjustable models. The request covers delivery, assembly, and recycling of the existing furniture.",
    status: "Rejected",
    createdBy: "usr_maya",
    createdAtMinutesAgo: 15 * DAY / MINUTE,
    updatedAtMinutesAgo: 11 * DAY / MINUTE,
    submittedAtMinutesAgo: 13 * DAY / MINUTE,
    reviewedAtMinutesAgo: 11 * DAY / MINUTE,
    reviewedBy: "usr_amara",
    reviewNote:
      "Hold until next quarter. The workplace budget is committed to the office move.",
  },
  {
    id: "req_booth_upgrade",
    title: "Conference booth upgrade",
    description:
      "Upgrade the booth package for the spring industry conference, including a larger display wall and a demo counter. The original booking can still be adjusted without a fee.",
    status: "Cancelled",
    createdBy: "usr_maya",
    createdAtMinutesAgo: 18 * DAY / MINUTE,
    updatedAtMinutesAgo: 14 * DAY / MINUTE,
    submittedAtMinutesAgo: 16 * DAY / MINUTE,
  },
  {
    id: "req_billing_contractor",
    title: "Contractor onboarding for billing migration",
    description:
      "Approve a six-week contract for a billing systems specialist to support the invoice migration. The scope covers data mapping, reconciliation checks, and handover documentation.",
    status: "Submitted",
    createdBy: "usr_jonas",
    createdAtMinutesAgo: 5 * DAY / MINUTE,
    updatedAtMinutesAgo: 2 * DAY / MINUTE,
    submittedAtMinutesAgo: 2 * DAY / MINUTE,
  },
  {
    id: "req_vendor_security",
    title: "Security review for the new vendor",
    description:
      "Requesting a security review of the preferred catering vendor before signing the annual agreement. They will handle attendee dietary data, so data retention and access controls need sign-off.",
    status: "Submitted",
    createdBy: "usr_jonas",
    createdAtMinutesAgo: 3 * DAY / MINUTE,
    updatedAtMinutesAgo: 6 * HOUR / MINUTE,
    submittedAtMinutesAgo: 6 * HOUR / MINUTE,
  },
  {
    id: "req_offsite_travel",
    title: "Offsite travel budget",
    description:
      "Drafting the travel budget for the March team offsite. Need estimated rail fares and one overnight stay per attendee before submitting for approval.",
    status: "Draft",
    createdBy: "usr_jonas",
    createdAtMinutesAgo: 1 * DAY / MINUTE,
    updatedAtMinutesAgo: 5 * HOUR / MINUTE,
  },
  {
    id: "req_accessibility_audit",
    title: "Accessibility audit",
    description:
      "Commission an external accessibility audit of the checkout and account settings flows. The audit includes a prioritized remediation report and one follow-up review session.",
    status: "Approved",
    createdBy: "usr_jonas",
    createdAtMinutesAgo: 20 * DAY / MINUTE,
    updatedAtMinutesAgo: 15 * DAY / MINUTE,
    submittedAtMinutesAgo: 18 * DAY / MINUTE,
    reviewedAtMinutesAgo: 15 * DAY / MINUTE,
    reviewedBy: "usr_amara",
    reviewNote:
      "Approved. Use the external auditor and share the remediation plan with the design team.",
  },
];

/**
 * Builds deterministic seed requests with timestamps relative to `now`, so a
 * freshly seeded workspace always has recent activity to show.
 */
export function createSeedRequests(now: Date = new Date()): RequestRecord[] {
  const base = now.getTime();

  return SEED_REQUESTS.map((seed) => {
    const iso = (minutesAgo: number | undefined) =>
      minutesAgo === undefined
        ? null
        : new Date(base - minutesAgo * MINUTE).toISOString();

    return {
      id: seed.id,
      title: seed.title,
      description: seed.description,
      status: seed.status,
      createdBy: seed.createdBy,
      createdAt: iso(seed.createdAtMinutesAgo) as string,
      updatedAt: iso(seed.updatedAtMinutesAgo) as string,
      submittedAt: iso(seed.submittedAtMinutesAgo),
      reviewedAt: iso(seed.reviewedAtMinutesAgo),
      reviewedBy: seed.reviewedBy ?? null,
      reviewNote: seed.reviewNote ?? null,
    };
  });
}
