/**
 * Centralized API access: every request goes through request(), so authentication,
 * error messages and error status are the same everywhere.
 */
import { HttpError } from 'react-admin';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';

export const getStoredAuth = () => ({
  token: localStorage.getItem('token'),
  accountRole: localStorage.getItem('account_role'),
});

export const setStoredAuth = (token, accountRole) => {
  localStorage.setItem('token', token);
  localStorage.setItem('account_role', accountRole);
};

export const clearStoredAuth = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('account_role');
};

// Turns an error response into an HttpError. FastAPI sends `detail` as text, or for a 422 as a
// list of { loc: ['body', 'name'], msg }. Those in the body also become `body.errors`, which
// react-admin shows next to the matching form fields.
export const toHttpError = (status, body) => {
  const detail = body?.detail;
  if (typeof detail === 'string' && detail) {
    return new HttpError(detail, status, body);
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const errors = {};
    const messages = detail.map(({ loc = [], msg = 'Invalid value' }) => {
      const text = msg.replace(/^Value error, /, '');
      const field = loc.length > 1 ? String(loc[loc.length - 1]) : '';
      if (loc[0] === 'body' && field) errors[field] = text;
      return field ? `${field.replace(/_/g, ' ')}: ${text}` : text;
    });
    return new HttpError(messages.join('. '), status, Object.keys(errors).length ? { ...body, errors } : body);
  }
  return new HttpError(
    status >= 500 ? 'The server had a problem. Please try again later.' : `The request failed (${status}).`,
    status,
    body
  );
};

const request = async (path, options = {}) => {
  const { token } = getStoredAuth();
  const headers = { ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  // For FormData the browser sets the content type itself, with the boundary
  if (typeof options.body === 'string') headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers });
  } catch (e) {
    throw new HttpError('Cannot reach the server. Please check your connection and try again.', 0);
  }
  if (!response.ok) {
    throw toHttpError(response.status, await response.json().catch(() => null));
  }
  return response;
};

export const fetchJson = async (path, options) => (await request(path, options)).json();

export const fetchText = async (path, options) => (await request(path, options)).text();
