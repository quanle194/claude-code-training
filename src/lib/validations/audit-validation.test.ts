/**
 * Tests for audit validation schemas
 */

import { describe, it, expect } from 'vitest';
import {
  createAuditLogSchema,
  auditLogFilterSchema,
} from './audit-validation';

describe('createAuditLogSchema', () => {
  const validInput = {
    action: 'user.create',
    resource_type: 'user',
  };

  it('should accept valid audit log data', () => {
    const result = createAuditLogSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it('should accept optional resource_id', () => {
    const result = createAuditLogSchema.safeParse({
      ...validInput,
      resource_id: '550e8400-e29b-41d4-a716-446655440000',
    });
    expect(result.success).toBe(true);
  });

  it('should accept optional resource_name', () => {
    const result = createAuditLogSchema.safeParse({
      ...validInput,
      resource_name: 'John Doe',
    });
    expect(result.success).toBe(true);
  });

  it('should accept all optional fields without details', () => {
    const result = createAuditLogSchema.safeParse({
      ...validInput,
      resource_id: '550e8400-e29b-41d4-a716-446655440000',
      resource_name: 'Test Resource',
    });
    expect(result.success).toBe(true);
  });

  it('should reject empty action', () => {
    const result = createAuditLogSchema.safeParse({
      ...validInput,
      action: '',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Action is required');
    }
  });

  it('should reject empty resource_type', () => {
    const result = createAuditLogSchema.safeParse({
      ...validInput,
      resource_type: '',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Resource type is required');
    }
  });

  it('should reject invalid resource_id UUID', () => {
    const result = createAuditLogSchema.safeParse({
      ...validInput,
      resource_id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('should reject missing action', () => {
    const result = createAuditLogSchema.safeParse({
      resource_type: 'user',
    });
    expect(result.success).toBe(false);
  });

  it('should reject missing resource_type', () => {
    const result = createAuditLogSchema.safeParse({
      action: 'user.create',
    });
    expect(result.success).toBe(false);
  });
});

describe('auditLogFilterSchema', () => {
  it('should accept empty filter with defaults', () => {
    const result = auditLogFilterSchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(1);
      expect(result.data.page_size).toBe(50);
    }
  });

  it('should accept optional user_id', () => {
    const result = auditLogFilterSchema.safeParse({
      user_id: '550e8400-e29b-41d4-a716-446655440000',
    });
    expect(result.success).toBe(true);
  });

  it('should accept optional action', () => {
    const result = auditLogFilterSchema.safeParse({
      action: 'user.create',
    });
    expect(result.success).toBe(true);
  });

  it('should accept optional resource_type', () => {
    const result = auditLogFilterSchema.safeParse({
      resource_type: 'user',
    });
    expect(result.success).toBe(true);
  });

  it('should accept optional resource_id', () => {
    const result = auditLogFilterSchema.safeParse({
      resource_id: '550e8400-e29b-41d4-a716-446655440000',
    });
    expect(result.success).toBe(true);
  });

  it('should accept date strings and coerce to Date', () => {
    const result = auditLogFilterSchema.safeParse({
      start_date: '2024-01-01',
      end_date: '2024-12-31',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.start_date).toBeInstanceOf(Date);
      expect(result.data.end_date).toBeInstanceOf(Date);
    }
  });

  it('should accept Date objects', () => {
    const result = auditLogFilterSchema.safeParse({
      start_date: new Date('2024-01-01'),
      end_date: new Date('2024-12-31'),
    });
    expect(result.success).toBe(true);
  });

  it('should accept custom page number', () => {
    const result = auditLogFilterSchema.safeParse({
      page: 5,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(5);
    }
  });

  it('should accept custom page_size', () => {
    const result = auditLogFilterSchema.safeParse({
      page_size: 100,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page_size).toBe(100);
    }
  });

  it('should coerce string numbers to integers', () => {
    const result = auditLogFilterSchema.safeParse({
      page: '3',
      page_size: '25',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(3);
      expect(result.data.page_size).toBe(25);
    }
  });

  it('should accept valid date range', () => {
    const result = auditLogFilterSchema.safeParse({
      start_date: '2024-01-01',
      end_date: '2024-12-31',
    });
    expect(result.success).toBe(true);
  });

  it('should accept end_date equal to start_date', () => {
    const result = auditLogFilterSchema.safeParse({
      start_date: '2024-01-01',
      end_date: '2024-01-01',
    });
    expect(result.success).toBe(true);
  });

  it('should reject end_date before start_date', () => {
    const result = auditLogFilterSchema.safeParse({
      start_date: '2024-12-31',
      end_date: '2024-01-01',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe(
        'End date must be after or equal to start date'
      );
    }
  });

  it('should reject page less than 1', () => {
    const result = auditLogFilterSchema.safeParse({
      page: 0,
    });
    expect(result.success).toBe(false);
  });

  it('should reject negative page', () => {
    const result = auditLogFilterSchema.safeParse({
      page: -1,
    });
    expect(result.success).toBe(false);
  });

  it('should reject page_size less than 1', () => {
    const result = auditLogFilterSchema.safeParse({
      page_size: 0,
    });
    expect(result.success).toBe(false);
  });

  it('should reject page_size exceeding 1000', () => {
    const result = auditLogFilterSchema.safeParse({
      page_size: 1001,
    });
    expect(result.success).toBe(false);
  });

  it('should accept maximum page_size of 1000', () => {
    const result = auditLogFilterSchema.safeParse({
      page_size: 1000,
    });
    expect(result.success).toBe(true);
  });

  it('should reject invalid user_id UUID', () => {
    const result = auditLogFilterSchema.safeParse({
      user_id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid resource_id UUID', () => {
    const result = auditLogFilterSchema.safeParse({
      resource_id: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid date format', () => {
    const result = auditLogFilterSchema.safeParse({
      start_date: 'not-a-date',
    });
    expect(result.success).toBe(false);
  });

  it('should reject float page numbers', () => {
    const result = auditLogFilterSchema.safeParse({
      page: 1.5,
    });
    expect(result.success).toBe(false);
  });

  it('should accept all filters combined', () => {
    const result = auditLogFilterSchema.safeParse({
      user_id: '550e8400-e29b-41d4-a716-446655440000',
      action: 'user.create',
      resource_type: 'user',
      resource_id: '550e8400-e29b-41d4-a716-446655440001',
      start_date: '2024-01-01',
      end_date: '2024-12-31',
      page: 2,
      page_size: 25,
    });
    expect(result.success).toBe(true);
  });
});
