import { describe, expect, it } from 'vitest';
import { ServiceOption } from '../models/catalog.model';
import { Repair } from '../models/repair.model';
import { estimatePrice, estimatePriceForRepair, formatCurrency, pricedService } from './price-estimate';

const screenReplacement = { id: 's1', name: 'Screen Replacement', base_price: 1499 } as ServiceOption;

describe('estimatePrice', () => {
  it('adds issue fees to the service base (test plan C4)', () => {
    expect(estimatePrice(screenReplacement, ['issue_battery'])).toEqual({
      base: 1499,
      issueFees: 250,
      total: 1749,
    });
  });

  it('sums several issues', () => {
    expect(estimatePrice(screenReplacement, ['issue_camera', 'issue_charging']).issueFees).toBe(500);
  });

  it('is zero without a service or issues', () => {
    expect(estimatePrice(null, [])).toEqual({ base: 0, issueFees: 0, total: 0 });
  });
});

describe('formatCurrency', () => {
  it('drops .00 on whole amounts and keeps cents otherwise', () => {
    expect(formatCurrency(1749, '₱')).toMatch(/^₱1.?749$/);
    expect(formatCurrency(10.5, '₱')).toMatch(/^₱10\.50$/);
  });
});

describe('estimatePrice - no double charge', () => {
  const battery = { id: 's2', name: 'Battery Replacement', base_price: 899 } as ServiceOption;

  it('does not add the fee of the issue the service already fixes', () => {
    expect(estimatePrice(battery, ['issue_battery'])).toEqual({ base: 899, issueFees: 0, total: 899 });
  });

  it('still adds fees for other issues', () => {
    expect(estimatePrice(battery, ['issue_battery', 'issue_camera']).total).toBe(1199);
  });
});

describe('pricedService', () => {
  const battery = { id: 's2', name: 'Battery Replacement', base_price: 899, description: 'Swap' } as ServiceOption;
  const repair = (fields: Partial<Repair>) =>
    ({ service_name_snapshot: null, service_price_snapshot: null, ...fields }) as Repair;

  it('uses the name and price saved at booking, not the price of today', () => {
    const saved = repair({
      issue_battery: true,
      service_name_snapshot: 'Battery Replacement',
      service_price_snapshot: 799,
    });
    expect(pricedService(saved, battery)?.base_price).toBe(799);
    // The service may be switched off since then.
    expect(estimatePriceForRepair(saved, null).total).toBe(799);
  });

  it('does not price a booking that only carries a stand-in service', () => {
    const cameraOnly = repair({
      issue_camera: true,
      service_name_snapshot: 'Battery Replacement',
      service_price_snapshot: 899,
    });
    expect(pricedService(cameraOnly, battery)).toBeNull();
  });

  it('is null when nothing is known about the service', () => {
    expect(pricedService(repair({ issue_battery: true }), null)).toBeNull();
  });
});
