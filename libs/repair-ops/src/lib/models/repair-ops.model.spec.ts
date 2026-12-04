import { describe, expect, it } from 'vitest';
import { serviceInputProblem } from './repair-ops.model';

const input = { name: 'Diagnosis', description: 'Full check', base_price: 300, active: true };

describe('serviceInputProblem', () => {
  it('accepts a complete service, also a free one', () => {
    expect(serviceInputProblem(input)).toBeNull();
    expect(serviceInputProblem({ ...input, base_price: 0 })).toBeNull();
  });

  it('refuses a blank name or description', () => {
    expect(serviceInputProblem({ ...input, name: '  ' })).toContain('name');
    expect(serviceInputProblem({ ...input, description: '' })).toContain('description');
  });

  it('refuses a missing (NaN) or negative price', () => {
    expect(serviceInputProblem({ ...input, base_price: NaN })).toContain('price');
    expect(serviceInputProblem({ ...input, base_price: -5 })).toContain('price');
  });
});
