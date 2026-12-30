import { clearStoredAuth, fetchJson, getStoredAuth, setStoredAuth } from './api/apiService';

// What the UI offers. The backend enforces the same rules.
const PERMISSIONS = {
  admin: { canCreate: true, canEdit: true, canEditAllFields: true, canDelete: true, canExport: true, canImport: true },
  corporate_admin: { canEdit: true }, // job role only
};

export const authProvider = {
  login: async ({ username, password }) => {
    clearStoredAuth();
    const { token, account_role } = await fetchJson('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setStoredAuth(token, account_role);
  },

  logout: async () => clearStoredAuth(),

  checkAuth: async () => {
    // Go to the login page without an error message: a first visit is not a mistake.
    // When a session ends, checkError says why.
    if (!getStoredAuth().token) return Promise.reject({ message: false });
  },

  // 401: the session is over, and the message says why. A 403 only means that this one action is not allowed.
  checkError: async ({ status, message }) => {
    if (status === 401) throw new Error(message);
  },

  getIdentity: async () => {
    // The user id is the subject of the token
    const { sub } = JSON.parse(atob(getStoredAuth().token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    const { id, name } = await fetchJson(`/users/${sub}`);
    return { id, fullName: name };
  },

  getPermissions: async () => PERMISSIONS[getStoredAuth().accountRole] || {},
};
