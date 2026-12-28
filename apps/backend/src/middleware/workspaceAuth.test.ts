jest.mock('@xyne/shared', () => ({ AccessType: { READ: 'READ', WRITE: 'WRITE', ADMIN: 'ADMIN' } }));
import { AccessType } from '@xyne/shared';

jest.mock('./authorize', () => ({ authorize: jest.fn(() => 'authorize-handler') }));

describe('workspaceAuth', () => {
  test('AC-7: canCreateWorkspace is built with WORKSPACE/WRITE', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { authorize } = require('./authorize');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { canCreateWorkspace } = require('@/middleware/workspaceAuth');
    expect(authorize).toHaveBeenCalledWith('WORKSPACE', AccessType.WRITE);
    expect(canCreateWorkspace).toBe('authorize-handler');
  });
});
