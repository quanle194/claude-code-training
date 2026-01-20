/**
 * Tests for audit service
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  logAudit,
  queryAuditLogs,
  getUserRecentAudit,
  getResourceAudit,
  getAuditStatistics,
} from './audit-service';
import type { CreateAuditLogInput, AuditLogFilter } from '@/types/audit';

// Mock dependencies
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}));

vi.mock('next/headers', () => ({
  headers: vi.fn(),
}));

const { createClient } = await import('@/lib/supabase/server');
const { headers } = await import('next/headers');

describe('logAudit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const setupMocks = (
    insertResult: any,
    headersData: Record<string, string> = {}
  ) => {
    const mockFrom = vi.fn().mockReturnThis();
    const mockInsert = vi.fn().mockReturnThis();
    const mockSelect = vi.fn().mockReturnThis();
    const mockSingle = vi.fn().mockResolvedValue(insertResult);

    vi.mocked(createClient).mockResolvedValue({
      from: mockFrom,
    } as any);

    mockFrom.mockReturnValue({
      insert: mockInsert,
    });
    mockInsert.mockReturnValue({
      select: mockSelect,
    });
    mockSelect.mockReturnValue({
      single: mockSingle,
    });

    const mockHeaders = new Map(Object.entries(headersData));
    vi.mocked(headers).mockResolvedValue({
      get: (key: string) => mockHeaders.get(key) || null,
    } as any);

    return { mockFrom, mockInsert, mockSingle };
  };

  it('should successfully create audit log', async () => {
    const auditLogData: CreateAuditLogInput = {
      action: 'user.create',
      resource_type: 'user',
      resource_id: 'user-123',
      resource_name: 'John Doe',
      details: { email: 'john@example.com' },
    };

    const mockAuditLog = {
      id: 'audit-123',
      company_id: 'company-123',
      user_id: 'user-456',
      ...auditLogData,
      ip_address: '192.168.1.1',
      user_agent: 'Mozilla/5.0',
      created_at: '2024-01-01T00:00:00Z',
    };

    setupMocks(
      { data: mockAuditLog, error: null },
      {
        'x-forwarded-for': '192.168.1.1, 10.0.0.1',
        'user-agent': 'Mozilla/5.0',
      }
    );

    const result = await logAudit('user-456', 'company-123', auditLogData);

    expect(result.success).toBe(true);
    expect(result.data).toEqual(mockAuditLog);
  });

  it('should extract IP from x-forwarded-for header', async () => {
    const { mockInsert } = setupMocks(
      { data: {}, error: null },
      { 'x-forwarded-for': '192.168.1.1, 10.0.0.1' }
    );

    await logAudit('user-id', 'company-id', {
      action: 'test',
      resource_type: 'test',
    });

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        ip_address: '192.168.1.1',
      })
    );
  });

  it('should extract IP from x-real-ip header', async () => {
    const { mockInsert } = setupMocks(
      { data: {}, error: null },
      { 'x-real-ip': '192.168.1.2' }
    );

    await logAudit('user-id', 'company-id', {
      action: 'test',
      resource_type: 'test',
    });

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        ip_address: '192.168.1.2',
      })
    );
  });

  it('should use "unknown" IP when headers not available', async () => {
    const { mockInsert } = setupMocks({ data: {}, error: null }, {});

    await logAudit('user-id', 'company-id', {
      action: 'test',
      resource_type: 'test',
    });

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        ip_address: 'unknown',
      })
    );
  });

  it('should extract user agent from header', async () => {
    const { mockInsert } = setupMocks(
      { data: {}, error: null },
      { 'user-agent': 'Chrome/91.0' }
    );

    await logAudit('user-id', 'company-id', {
      action: 'test',
      resource_type: 'test',
    });

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_agent: 'Chrome/91.0',
      })
    );
  });

  it('should handle null user_id for system actions', async () => {
    const { mockInsert } = setupMocks({ data: {}, error: null });

    await logAudit(null, 'company-id', {
      action: 'system.backup',
      resource_type: 'system',
    });

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: null,
      })
    );
  });

  it('should handle optional fields', async () => {
    const { mockInsert } = setupMocks({ data: {}, error: null });

    await logAudit('user-id', 'company-id', {
      action: 'test',
      resource_type: 'test',
    });

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        resource_id: null,
        resource_name: null,
        details: null,
      })
    );
  });

  it('should return error on database failure', async () => {
    setupMocks({ data: null, error: new Error('DB error') });

    const result = await logAudit('user-id', 'company-id', {
      action: 'test',
      resource_type: 'test',
    });

    expect(result.success).toBe(false);
    expect(result.error).toBe('Failed to create audit log');
  });

  it('should handle unexpected errors', async () => {
    vi.mocked(createClient).mockRejectedValue(new Error('Network error'));

    const result = await logAudit('user-id', 'company-id', {
      action: 'test',
      resource_type: 'test',
    });

    expect(result.success).toBe(false);
    expect(result.error).toBe('An unexpected error occurred');
  });
});

describe('queryAuditLogs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const setupQueryMocks = (queryResult: any) => {
    const mockFrom = vi.fn().mockReturnThis();
    const mockSelect = vi.fn().mockReturnThis();
    const mockEq = vi.fn().mockReturnThis();
    const mockGte = vi.fn().mockReturnThis();
    const mockLte = vi.fn().mockReturnThis();
    const mockOrder = vi.fn().mockReturnThis();
    const mockRange = vi.fn().mockResolvedValue(queryResult);

    vi.mocked(createClient).mockResolvedValue({
      from: mockFrom,
    } as any);

    mockFrom.mockReturnValue({
      select: mockSelect,
    });
    mockSelect.mockReturnValue({
      eq: mockEq,
    });
    mockEq.mockReturnValue({
      eq: mockEq,
      gte: mockGte,
      lte: mockLte,
      order: mockOrder,
    });
    mockGte.mockReturnValue({
      eq: mockEq,
      gte: mockGte,
      lte: mockLte,
      order: mockOrder,
    });
    mockLte.mockReturnValue({
      eq: mockEq,
      gte: mockGte,
      lte: mockLte,
      order: mockOrder,
    });
    mockOrder.mockReturnValue({
      range: mockRange,
    });

    return { mockFrom, mockSelect, mockEq, mockGte, mockLte, mockOrder, mockRange };
  };

  it('should query audit logs with pagination', async () => {
    const mockLogs = [
      {
        id: 'log-1',
        company_id: 'company-123',
        user_id: 'user-123',
        action: 'user.create',
        resource_type: 'user',
        resource_id: 'user-456',
        resource_name: 'John Doe',
        details: null,
        ip_address: '192.168.1.1',
        user_agent: 'Chrome',
        created_at: '2024-01-01T00:00:00Z',
        user: { email: 'john@example.com', first_name: 'John', last_name: 'Doe' },
      },
    ];

    setupQueryMocks({ data: mockLogs, error: null, count: 1 });

    const filter: AuditLogFilter = {
      page: 1,
      page_size: 50,
    };

    const result = await queryAuditLogs('company-123', filter);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.logs).toHaveLength(1);
      expect(result.data.total_count).toBe(1);
      expect(result.data.page).toBe(1);
      expect(result.data.page_size).toBe(50);
      expect(result.data.total_pages).toBe(1);
    }
  });

  it('should apply user_id filter', async () => {
    const { mockEq } = setupQueryMocks({ data: [], error: null, count: 0 });

    await queryAuditLogs('company-123', {
      user_id: 'user-123',
      page: 1,
      page_size: 50,
    });

    expect(mockEq).toHaveBeenCalledWith('user_id', 'user-123');
  });

  it('should apply action filter', async () => {
    const { mockEq } = setupQueryMocks({ data: [], error: null, count: 0 });

    await queryAuditLogs('company-123', {
      action: 'user.create',
      page: 1,
      page_size: 50,
    });

    expect(mockEq).toHaveBeenCalledWith('action', 'user.create');
  });

  it('should apply resource_type filter', async () => {
    const { mockEq } = setupQueryMocks({ data: [], error: null, count: 0 });

    await queryAuditLogs('company-123', {
      resource_type: 'user',
      page: 1,
      page_size: 50,
    });

    expect(mockEq).toHaveBeenCalledWith('resource_type', 'user');
  });

  it('should apply resource_id filter', async () => {
    const { mockEq } = setupQueryMocks({ data: [], error: null, count: 0 });

    await queryAuditLogs('company-123', {
      resource_id: 'resource-123',
      page: 1,
      page_size: 50,
    });

    expect(mockEq).toHaveBeenCalledWith('resource_id', 'resource-123');
  });

  it('should apply date filters', async () => {
    const { mockGte, mockLte } = setupQueryMocks({
      data: [],
      error: null,
      count: 0,
    });

    const startDate = new Date('2024-01-01');
    const endDate = new Date('2024-12-31');

    await queryAuditLogs('company-123', {
      start_date: startDate,
      end_date: endDate,
      page: 1,
      page_size: 50,
    });

    expect(mockGte).toHaveBeenCalledWith('created_at', startDate.toISOString());
    expect(mockLte).toHaveBeenCalledWith('created_at', endDate.toISOString());
  });

  it('should calculate pagination correctly', async () => {
    setupQueryMocks({ data: [], error: null, count: 150 });

    const result = await queryAuditLogs('company-123', {
      page: 2,
      page_size: 50,
    });

    if (result.success) {
      expect(result.data.total_pages).toBe(3);
      expect(result.data.page).toBe(2);
    }
  });

  it('should handle empty results', async () => {
    setupQueryMocks({ data: [], error: null, count: 0 });

    const result = await queryAuditLogs('company-123', {
      page: 1,
      page_size: 50,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.logs).toHaveLength(0);
      expect(result.data.total_count).toBe(0);
    }
  });

  it('should return error on database failure', async () => {
    setupQueryMocks({ data: null, error: new Error('DB error'), count: null });

    const result = await queryAuditLogs('company-123', {
      page: 1,
      page_size: 50,
    });

    expect(result.success).toBe(false);
    expect(result.error).toBe('Failed to query audit logs');
  });

  it('should transform user data correctly', async () => {
    const mockLog = {
      id: 'log-1',
      company_id: 'company-123',
      user_id: 'user-123',
      action: 'test',
      resource_type: 'test',
      resource_id: null,
      resource_name: null,
      details: null,
      ip_address: '192.168.1.1',
      user_agent: 'Chrome',
      created_at: '2024-01-01T00:00:00Z',
      user: { email: 'test@example.com', first_name: 'Test', last_name: 'User' },
    };

    setupQueryMocks({ data: [mockLog], error: null, count: 1 });

    const result = await queryAuditLogs('company-123', {
      page: 1,
      page_size: 50,
    });

    if (result.success) {
      expect(result.data.logs[0].user_email).toBe('test@example.com');
      expect(result.data.logs[0].user_name).toBe('Test User');
    }
  });

  it('should handle logs without user info', async () => {
    const mockLog = {
      id: 'log-1',
      company_id: 'company-123',
      user_id: null,
      action: 'test',
      resource_type: 'test',
      resource_id: null,
      resource_name: null,
      details: null,
      ip_address: '192.168.1.1',
      user_agent: 'Chrome',
      created_at: '2024-01-01T00:00:00Z',
      user: null,
    };

    setupQueryMocks({ data: [mockLog], error: null, count: 1 });

    const result = await queryAuditLogs('company-123', {
      page: 1,
      page_size: 50,
    });

    if (result.success) {
      expect(result.data.logs[0].user_email).toBe(null);
      expect(result.data.logs[0].user_name).toBe(null);
    }
  });
});

describe('getUserRecentAudit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return recent audit logs for user', async () => {
    const mockLogs = [
      {
        id: 'log-1',
        company_id: 'company-123',
        user_id: 'user-123',
        action: 'test',
        resource_type: 'test',
        resource_id: null,
        resource_name: null,
        details: null,
        ip_address: '192.168.1.1',
        user_agent: 'Chrome',
        created_at: '2024-01-01T00:00:00Z',
        user: null,
      },
    ];

    const setupMocks = () => {
      const mockFrom = vi.fn().mockReturnThis();
      const mockSelect = vi.fn().mockReturnThis();
      const mockEq = vi.fn().mockReturnThis();
      const mockOrder = vi.fn().mockReturnThis();
      const mockRange = vi.fn().mockResolvedValue({
        data: mockLogs,
        error: null,
        count: 1,
      });

      vi.mocked(createClient).mockResolvedValue({
        from: mockFrom,
      } as any);

      mockFrom.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ eq: mockEq, order: mockOrder });
      mockOrder.mockReturnValue({ range: mockRange });
    };

    setupMocks();

    const result = await getUserRecentAudit('company-123', 'user-123', 20);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toHaveLength(1);
    }
  });
});

describe('getResourceAudit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return audit logs for resource', async () => {
    const mockLogs = [
      {
        id: 'log-1',
        company_id: 'company-123',
        user_id: 'user-123',
        action: 'test',
        resource_type: 'project',
        resource_id: 'project-123',
        resource_name: 'Test Project',
        details: null,
        ip_address: '192.168.1.1',
        user_agent: 'Chrome',
        created_at: '2024-01-01T00:00:00Z',
        user: null,
      },
    ];

    const setupMocks = () => {
      const mockFrom = vi.fn().mockReturnThis();
      const mockSelect = vi.fn().mockReturnThis();
      const mockEq = vi.fn().mockReturnThis();
      const mockOrder = vi.fn().mockReturnThis();
      const mockRange = vi.fn().mockResolvedValue({
        data: mockLogs,
        error: null,
        count: 1,
      });

      vi.mocked(createClient).mockResolvedValue({
        from: mockFrom,
      } as any);

      mockFrom.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ eq: mockEq, order: mockOrder });
      mockOrder.mockReturnValue({ range: mockRange });
    };

    setupMocks();

    const result = await getResourceAudit(
      'company-123',
      'project',
      'project-123'
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toHaveLength(1);
    }
  });
});

describe('getAuditStatistics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return audit statistics', async () => {
    const mockLogs = [
      { action: 'user.create', resource_type: 'user' },
      { action: 'user.create', resource_type: 'user' },
      { action: 'user.update', resource_type: 'user' },
      { action: 'project.create', resource_type: 'project' },
    ];

    const setupMocks = () => {
      const mockFrom = vi.fn().mockReturnThis();
      const mockSelect = vi.fn().mockReturnThis();
      const mockEq = vi.fn().mockReturnThis();
      const mockGte = vi.fn().mockReturnThis();
      const mockLte = vi.fn().mockResolvedValue({
        data: mockLogs,
        error: null,
      });

      vi.mocked(createClient).mockResolvedValue({
        from: mockFrom,
      } as any);

      mockFrom.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ gte: mockGte });
      mockGte.mockReturnValue({ lte: mockLte });
    };

    setupMocks();

    const startDate = new Date('2024-01-01');
    const endDate = new Date('2024-12-31');

    const result = await getAuditStatistics('company-123', startDate, endDate);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toHaveLength(3);
      expect(result.data[0].count).toBe(2); // user.create
      expect(result.data[1].count).toBe(1); // user.update or project.create
    }
  });

  it('should sort statistics by count descending', async () => {
    const mockLogs = [
      { action: 'action1', resource_type: 'type1' },
      { action: 'action2', resource_type: 'type2' },
      { action: 'action2', resource_type: 'type2' },
      { action: 'action2', resource_type: 'type2' },
    ];

    const setupMocks = () => {
      const mockFrom = vi.fn().mockReturnThis();
      const mockSelect = vi.fn().mockReturnThis();
      const mockEq = vi.fn().mockReturnThis();
      const mockGte = vi.fn().mockReturnThis();
      const mockLte = vi.fn().mockResolvedValue({
        data: mockLogs,
        error: null,
      });

      vi.mocked(createClient).mockResolvedValue({
        from: mockFrom,
      } as any);

      mockFrom.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ gte: mockGte });
      mockGte.mockReturnValue({ lte: mockLte });
    };

    setupMocks();

    const result = await getAuditStatistics(
      'company-123',
      new Date(),
      new Date()
    );

    if (result.success) {
      expect(result.data[0].count).toBeGreaterThanOrEqual(
        result.data[1]?.count || 0
      );
    }
  });

  it('should return error on database failure', async () => {
    const setupMocks = () => {
      const mockFrom = vi.fn().mockReturnThis();
      const mockSelect = vi.fn().mockReturnThis();
      const mockEq = vi.fn().mockReturnThis();
      const mockGte = vi.fn().mockReturnThis();
      const mockLte = vi.fn().mockResolvedValue({
        data: null,
        error: new Error('DB error'),
      });

      vi.mocked(createClient).mockResolvedValue({
        from: mockFrom,
      } as any);

      mockFrom.mockReturnValue({ select: mockSelect });
      mockSelect.mockReturnValue({ eq: mockEq });
      mockEq.mockReturnValue({ gte: mockGte });
      mockGte.mockReturnValue({ lte: mockLte });
    };

    setupMocks();

    const result = await getAuditStatistics(
      'company-123',
      new Date(),
      new Date()
    );

    expect(result.success).toBe(false);
    expect(result.error).toBe('Failed to get audit statistics');
  });
});
