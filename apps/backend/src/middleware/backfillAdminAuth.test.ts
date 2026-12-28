jest.mock('@xyne/shared', () => ({ AccessType: { READ: 'READ', WRITE: 'WRITE', ADMIN: 'ADMIN' } }));
import { AccessType } from '@xyne/shared';

jest.mock('@/middleware/auth', () => ({ authMiddleware: { authenticate: jest.fn() } }));
jest.mock('@/middleware/authorize', () => ({ authorize: jest.fn(() => 'authorize-handler') }));

import { authMiddleware } from '@/middleware/auth';
import { authorize } from '@/middleware/authorize';
import { backfillAdminAuth, BACKFILL_ADMIN_RESOURCE } from '@/middleware/backfillAdminAuth';

describe('backfillAdminAuth', () => {
  test('AC-8: chain is authenticate then authorize ADMIN', () => {
    expect(BACKFILL_ADMIN_RESOURCE).toBe('TICKET-MIGRATION');
    expect(authorize).toHaveBeenCalledWith('TICKET-MIGRATION', AccessType.ADMIN);
    expect(backfillAdminAuth).toHaveLength(2);
    expect(backfillAdminAuth[0]).toBe(authMiddleware.authenticate);
    expect(backfillAdminAuth[1]).toBe('authorize-handler');
  });
});
