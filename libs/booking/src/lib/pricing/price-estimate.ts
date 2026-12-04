import { ServiceOption } from '../models/catalog.model';
import { ISSUE_DEFINITIONS, IssueFlagKey, Repair } from '../models/repair.model';
import { issueCoveredBy } from './service-match';

export interface PriceEstimate {
  base: number;
  issueFees: number;
  total: number;
}

/**
 * Recommended feature: price estimate from the chosen service + issues.
 * The service base price comes from Team 3; the issue bench fees live here.
 * The issue the service itself fixes is not charged again (Battery Replacement
 * + Battery issue = the service price only).
 */
export function estimatePrice(
  service: Pick<ServiceOption, 'name' | 'base_price'> | null | undefined,
  issues: readonly IssueFlagKey[],
): PriceEstimate {
  const base = service?.base_price ?? 0;
  const covered = issueCoveredBy(service);
  const issueFees = ISSUE_DEFINITIONS.filter(
    (issue) => issues.includes(issue.key) && issue.key !== covered,
  ).reduce(
    (sum, issue) => sum + issue.extraFee,
    0,
  );
  return { base, issueFees, total: base + issueFees };
}

/**
 * The service a saved repair is priced with, or null when the shop still has to
 * quote it. Name and price come from the snapshot taken at booking, so a later
 * price change (or a service that was switched off) does not rewrite old repairs.
 * A booking whose issues have no service of their own only carries a stand-in
 * service_id (see serviceForIssues): that one must not be priced.
 */
export function pricedService(
  repair: Repair,
  current: ServiceOption | null | undefined,
): Pick<ServiceOption, 'name' | 'description' | 'base_price'> | null {
  const name = repair.service_name_snapshot ?? current?.name;
  const price = repair.service_price_snapshot ?? current?.base_price;
  if (!name || price === undefined) return null;
  const issues = ISSUE_DEFINITIONS.filter((issue) => repair[issue.key]);
  const covered = issueCoveredBy({ name });
  if (issues.length > 0 && !issues.some((issue) => issue.key === covered)) return null;
  return { name, description: current?.description ?? null, base_price: Number(price) };
}

export function estimatePriceForRepair(
  repair: Repair,
  current: ServiceOption | null | undefined,
): PriceEstimate {
  const issues = ISSUE_DEFINITIONS.filter((issue) => repair[issue.key]).map((issue) => issue.key);
  return estimatePrice(pricedService(repair, current), issues);
}

export function formatCurrency(amount: number, currency: string): string {
  const rounded = Math.round(amount * 100) / 100;
  const formatted = rounded.toLocaleString(undefined, {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${currency}${formatted}`;
}
