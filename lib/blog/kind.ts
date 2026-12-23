/** Shopper-facing labels for blog post kinds. */
export function blogKindLabel(kind: string): string {
  if (kind === "how_to") return "How to";
  if (kind === "explainer") return "Explainer";
  if (kind === "buying_guide") return "Buying guide";
  return kind.replace(/_/g, " ");
}
