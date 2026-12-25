import type { Attachment } from "@/lib/types";

/**
 * Builds fictional sample documents as inline SVGs. Nothing real is ever
 * uploaded; these exist so the evidence flow can be demonstrated end-to-end.
 */
export function makeSampleAttachment(
  kind: Attachment["kind"],
  extracted: Record<string, string>
): Attachment {
  const svg =
    kind === "receipt"
      ? `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='160'><rect width='240' height='160' fill='#f5f5f0'/><rect x='16' y='16' width='208' height='128' fill='#ffffff' stroke='#c9cac2'/><text x='28' y='40' font-family='monospace' font-size='12' fill='#333333'>SAMPLE RECEIPT (SYNTHETIC)</text><line x1='28' y1='52' x2='212' y2='52' stroke='#dddddd'/><text x='28' y='74' font-family='monospace' font-size='10' fill='#555555'>Amount: ${escapeSvg(extracted.amount ?? "-")}</text><text x='28' y='92' font-family='monospace' font-size='10' fill='#555555'>Date: ${escapeSvg(extracted.date ?? "-")}</text><text x='28' y='110' font-family='monospace' font-size='10' fill='#555555'>Ref: ${escapeSvg(extracted.reference ?? "-")}</text><text x='28' y='134' font-family='monospace' font-size='9' fill='#999999'>Fictional demo document</text></svg>`
      : `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='160'><rect width='240' height='160' fill='#1c2027'/><rect x='16' y='16' width='208' height='128' rx='8' fill='#26303b'/><text x='28' y='40' font-family='monospace' font-size='11' fill='#9dbdf7'>CONFIRMATION SCREENSHOT</text><text x='28' y='64' font-family='monospace' font-size='10' fill='#ecede8'>Status: ${escapeSvg(extracted.status ?? "-")}</text><text x='28' y='84' font-family='monospace' font-size='10' fill='#ecede8'>Ref: ${escapeSvg(extracted.reference ?? "-")}</text><text x='28' y='104' font-family='monospace' font-size='10' fill='#ecede8'>Date: ${escapeSvg(extracted.date ?? "-")}</text><text x='28' y='132' font-family='monospace' font-size='9' fill='#7a8593'>Fictional demo image</text></svg>`;

  return {
    id: `att-${kind}-${Math.random().toString(36).slice(2, 8)}`,
    name: kind === "receipt" ? "sample-receipt.pdf" : "sample-confirmation.png",
    kind,
    synthetic: true,
    dataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    extracted
  };
}

function escapeSvg(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
