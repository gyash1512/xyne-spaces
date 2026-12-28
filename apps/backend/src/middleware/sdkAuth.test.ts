describe('sdkAuth', () => {
  test('AC-1: module loads and exports no authenticateSdk', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('@/middleware/sdkAuth');
    expect(mod.authenticateSdk).toBeUndefined();
  });
});
