describe('sdkAuth', () => {
  test('AC-18: module is an empty export', () => {
    let mod: any;
    expect(() => {
      mod = require('@/middleware/sdkAuth');
    }).not.toThrow();
    expect(Object.keys(mod)).toEqual([]);
  });
});
