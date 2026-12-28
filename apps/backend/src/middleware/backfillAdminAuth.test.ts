jest.mock('@xyne/shared', () => ({ AccessType: { ADMIN: 'ADMIN' } }));
jest.mock('@/middleware/auth', () => ({ authMiddleware: { authenticate: jest.fn() } }));
jest.mock('@/middleware/authorize', () => ({ authorize: jest.fn(() => 'authorizeHandler') }));

import { AccessType } from '@xyne/shared';
import { authMiddleware } from '@/middleware/auth';
import { authorize } from '@/middleware/authorize';
import { backfillAdminAuth, BACKFILL_ADMIN_RESOURCE } from '@/middleware/backfillAdminAuth';

describe('backfillAdminAuth', () => {
  test('AC-13: composes authenticate and authorize', () => {
    expect(BACKFILL_ADMIN_RESOURCE).toBe('TICKET-MIGRATION');
    expect(backfillAdminAuth).toHaveLength(2);
    expect(backfillAdminAuth[0]).toBe(authMiddleware.authenticate);
    expect(authorize).toHaveBeenCalledTimes(1);
    expect(authorize).toHaveBeenCalledWith('TICKET-MIGRATION', AccessType.ADMIN);
    expect(backfillAdminAuth[1]).toBe('authorizeHandler');
  });
});
