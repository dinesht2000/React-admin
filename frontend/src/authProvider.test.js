import { authProvider } from './authProvider';
import { getStoredAuth, setStoredAuth } from './api/apiService';

const respond = (status, body) => {
  global.fetch = jest.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body });
};

beforeEach(() => localStorage.clear());

test('401 ends the session with the reason, anything else does not', async () => {
  await expect(authProvider.checkError({ status: 401, message: 'Your password has changed.' }))
    .rejects.toThrow('Your password has changed.');
  await expect(authProvider.checkError({ status: 403 })).resolves.toBeUndefined();
  await expect(authProvider.checkError({ status: 0 })).resolves.toBeUndefined();
});

test.each([
  ['admin', ['canCreate', 'canDelete', 'canEdit', 'canEditAllFields', 'canExport', 'canImport']],
  ['corporate_admin', ['canEdit']],
  ['end_user', []],
  ['unknown', []],
])('%s may %p', async (role, expected) => {
  setStoredAuth('token', role);
  const permissions = await authProvider.getPermissions();
  expect(Object.keys(permissions).filter((key) => permissions[key]).sort()).toEqual(expected);
});

test('login stores the session, and a failed one leaves none behind', async () => {
  respond(200, { token: 'new', account_role: 'admin' });
  await authProvider.login({ username: 'a', password: 'b' });
  expect(getStoredAuth()).toEqual({ token: 'new', accountRole: 'admin' });
  await expect(authProvider.checkAuth()).resolves.toBeUndefined();

  respond(401, { detail: 'Invalid email or password' });
  await expect(authProvider.login({ username: 'a', password: 'c' })).rejects.toThrow('Invalid email or password');
  expect(getStoredAuth()).toEqual({ token: null, accountRole: null });
  await expect(authProvider.checkAuth()).rejects.toEqual({ message: false }); // silent
});
