import type {
  CaseRecord,
  CaseStatusCode,
  RailwaySubflow,
  SystemId,
  TimelineEntry,
  TriageResult,
  Urgency
} from "@/lib/types";
import { getAdapter } from "@/lib/adapters";
import { TDR_POLICY } from "@/lib/adapters/railways";
import { fallbackSummary } from "@/lib/ai/fallback/templates";
import { DEMO_PROFILE, type DemoStore } from "@/lib/store/demo-store";
import { addDays, addHours } from "@/lib/utils/dates";
import { makeSampleAttachment } from "@/data/attachments";

/**
 * Five synthetic seed cases covering NCH, EPFO, RailMadad and a railway TDR
 * filing deadline - including unresolved, overdue, unsatisfactory-closure and
 * recently-submitted examples. Dates are relative to first visit so ages stay
 * meaningful. Every reference number is invented.
 */

interface SeedSpec {
  id: string;
  daysAgo: number;
  system: SystemId;
  railwaySubflow?: RailwaySubflow;
  statusCode: CaseStatusCode;
  locale: CaseRecord["locale"];
  originalText: string;
  fields: Record<string, string>;
  referenceNumber: string;
  lastResponse?: { daysAgo: number; satisfactory: boolean };
  /** TDR: departure in N hours from now; deadline = departure - 4h. */
  departureInHours?: number;
  urgency: Urgency;
}

const SEED_SPECS: SeedSpec[] = [
  {
    id: "CB-2026-10234",
    daysAgo: 34,
    system: "nch",
    statusCode: "awaiting-response",
    locale: "en",
    originalText:
      "I ordered a mixer grinder for Rs 3,400 from ShopKart on 12 July. It stopped working within nine days and the seller has refused the refund for three weeks despite repeated calls. Order number ORD-5512093.",
    fields: {
      orderNumber: "ORD-5512093",
      merchant: "ShopKart Retail Pvt Ltd",
      productName: "Mixer grinder",
      amount: "3400",
      purchaseDate: "12 Jul 2026"
    },
    referenceNumber: "NCH-2026-482913",
    urgency: "medium"
  },
  {
    id: "CB-2026-10311",
    daysAgo: 18,
    system: "epfo",
    statusCode: "awaiting-response",
    locale: "en",
    originalText:
      "My EPF withdrawal claim has been pending for 18 days. UAN 101234567890. My employer says the claim was never received on their side, but the portal shows it submitted with claim ID EPF-CLM-884210.",
    fields: {
      uan: "101234567890",
      claimId: "EPF-CLM-884210",
      employerId: "PYPUN/0045123",
      amount: "186000"
    },
    referenceNumber: "EPFO-GMS-771204",
    urgency: "medium"
  },
  {
    id: "CB-2026-10402",
    daysAgo: 12,
    system: "railways",
    railwaySubflow: "railmadad",
    statusCode: "closed-unsatisfactory",
    locale: "hi",
    originalText:
      "ट्रेन 12621 के कोच B3 में सफ़ाई बिल्कुल नहीं थी। PNR 8213475906, यात्रा 02 अगस्त। पैंट्री कर्मचारी ने बिना बिल के अधिक पैसे भी वसूले। RailMadad शिकायत RM-2026-118342 दर्ज की, जवाब में 'आवश्यक कार्रवाई की गई' लिखा आया जो संतोषजनक नहीं है।",
    fields: {
      pnr: "8213475906",
      trainNumber: "12621",
      coach: "B3",
      complaintNumber: "RM-2026-118342"
    },
    referenceNumber: "RM-2026-118342",
    lastResponse: { daysAgo: 6, satisfactory: false },
    urgency: "low"
  },
  {
    id: "CB-2026-10517",
    daysAgo: 1,
    system: "railways",
    railwaySubflow: "tdr",
    statusCode: "in-progress",
    locale: "te",
    originalText:
      "టికెట్ పాక్షికంగా కన్ఫర్మ్ అయింది, ఒకరు మాత్రమే ప్రయాణించారు. PNR 4732891560, రైలు 12723, ప్రయాణ తేదీ రేపు. TDR ఫైల్ చేసే గడువు గురించి తెలుసుకోవాలి. లావాదేవీ IR-1002938475.",
    fields: {
      pnr: "4732891560",
      trainNumber: "12723",
      ticketClass: "3A",
      transactionId: "IR-1002938475"
    },
    referenceNumber: "TDR-2026-119834",
    departureInHours: 30,
    urgency: "high"
  },
  {
    id: "CB-2026-10644",
    daysAgo: 2,
    system: "railways",
    railwaySubflow: "railmadad",
    statusCode: "in-progress",
    locale: "te",
    originalText:
      "సికింద్రాబాద్ స్టేషన్‌లో వాటర్ కూలీ రూ 100 అడిగాడు, బోర్డులో రేటు రూ 25 ఉంది. ఫిర్యాదు RailMadadలో నమోదైంది, రిఫరెన్స్ RM-2026-119204.",
    fields: {
      complaintNumber: "RM-2026-119204"
    },
    referenceNumber: "RM-2026-119204",
    urgency: "low"
  }
];

function buildTimeline(spec: SeedSpec): TimelineEntry[] {
  const now = new Date();
  const at = (daysAgo: number) => addDays(now, -daysAgo).toISOString();
  const timeline: TimelineEntry[] = [
    { isoDate: at(spec.daysAgo), kind: "submitted", reference: spec.referenceNumber }
  ];
  switch (spec.statusCode) {
    case "submitted":
      break;
    case "in-progress":
      timeline.push({ isoDate: at(Math.max(0, spec.daysAgo - 1)), kind: "acknowledged" });
      timeline.push({ isoDate: at(Math.max(0, spec.daysAgo - 1)), kind: "in-progress" });
      break;
    case "awaiting-response":
      timeline.push({ isoDate: at(Math.max(0, spec.daysAgo - 1)), kind: "acknowledged" });
      break;
    case "response-received":
      timeline.push({
        isoDate: at(spec.lastResponse?.daysAgo ?? Math.max(0, spec.daysAgo - 5)),
        kind: "response-received"
      });
      break;
    case "closed-unsatisfactory":
      timeline.push({ isoDate: at(Math.max(0, spec.daysAgo - 4)), kind: "acknowledged" });
      timeline.push({
        isoDate: at(spec.lastResponse?.daysAgo ?? Math.max(0, spec.daysAgo - 6)),
        kind: "closed-unsatisfactory"
      });
      break;
  }
  return timeline;
}

function buildSeedCase(spec: SeedSpec, now: Date): CaseRecord {
  const adapter = getAdapter(spec.system);
  const createdAt = addDays(now, -spec.daysAgo).toISOString();

  const triage: TriageResult = {
    system: spec.system,
    railwaySubflow: spec.railwaySubflow,
    summary: fallbackSummary(
      spec.system,
      spec.locale,
      spec.fields.orderNumber || spec.fields.pnr
        ? ` (${Object.values(spec.fields)[0]})`
        : ""
    ),
    extractedFields: { ...spec.fields },
    missingFields: [],
    confidence: 0.82,
    urgency: spec.urgency,
    disclaimer: fallbackDisclaimerSafe(spec.locale)
  };

  let filingDeadlineAt: string | undefined;
  if (spec.departureInHours !== undefined) {
    const departure = addHours(now, spec.departureInHours);
    filingDeadlineAt = addHours(departure, -4).toISOString();
  }

  return {
    id: spec.id,
    createdAt,
    updatedAt: createdAt,
    originalText: spec.originalText,
    locale: spec.locale,
    system: spec.system,
    railwaySubflow: spec.railwaySubflow,
    triage,
    fields: { ...spec.fields },
    attachments:
      spec.system === "nch"
        ? [
            makeSampleAttachment("receipt", {
              amount: "Rs 3,400",
              date: "12 Jul 2026",
              reference: spec.fields.orderNumber ?? "-"
            })
          ]
        : [],
    statusCode: spec.statusCode,
    referenceNumber: spec.referenceNumber,
    expectedResponseDays: adapter.expectedResponseDays,
    timeline: buildTimeline(spec),
    policy: spec.railwaySubflow === "tdr" ? TDR_POLICY : adapter.policy,
    filingDeadlineAt,
    lastResponse: spec.lastResponse
      ? {
          receivedAt: addDays(now, -spec.lastResponse.daysAgo).toISOString(),
          satisfactory: spec.lastResponse.satisfactory
        }
      : undefined
  };
}

function fallbackDisclaimerSafe(locale: CaseRecord["locale"]): string {
  switch (locale) {
    case "hi":
      return "प्रोटोटाइप मार्गदर्शन - कानूनी सलाह नहीं।";
    case "te":
      return "ప్రోటోటైప్ మార్గదర్శకం - చట్టపరమైన సలహా కాదు.";
    default:
      return "Prototype guidance only - not legal advice.";
  }
}

/** Builds the full seeded store; used on first visit and after reset. */
export function buildSeedStore(): DemoStore {
  const now = new Date();
  const cases = SEED_SPECS.map((spec) => buildSeedCase(spec, now));
  return {
    version: 1,
    profile: DEMO_PROFILE,
    locale: "en",
    draft: null,
    cases
  };
}
