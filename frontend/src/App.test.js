import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import App from './App';
import { setStoredAuth } from './api/apiService';

// Renders the real app against a fake server

const user = { id: '1', name: 'Asha Rao', email: 'asha@example.com', status: 'active', account_role: 'admin', created_at: '2026-01-01T00:00:00Z' };
const DOWN = [500, { detail: 'The server had a problem.' }];
const UP = [200, { items: [user], total: 1 }];
let list; // the server's answer to the list request
let root;

const text = () => document.body.textContent;
const button = (label) => [...document.querySelectorAll('button')].find((b) => b.textContent === label || b.getAttribute('aria-label') === label);
const click = (label) => act(async () => button(label).click());
const until = async (check) => {
  for (let i = 0; i < 100 && !check(); i += 1) {
    await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 20); }); });
  }
  expect(check()).toBeTruthy();
};

const open = async ({ width = 1280 } = {}) => {
  window.matchMedia = (query) => {
    const max = /max-width:([\d.]+)px/.exec(query);
    const min = /min-width:([\d.]+)px/.exec(query);
    return {
      matches: !!(max || min) && (!max || width <= max[1]) && (!min || width >= min[1]),
      addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
    };
  };
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => root.render(<App />));
};

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.scrollTo = () => {};
  jest.spyOn(console, 'error').mockImplementation(() => {}); // react-admin logs every failed request
  localStorage.clear();
  window.location.hash = '#/users';
  global.fetch = jest.fn(async (url) => {
    const [status, body] = url.includes('/users?') ? list : [200, user];
    return { ok: status < 400, status, json: async () => body };
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = '';
});

test('a first visit leads to the login page without an error', async () => {
  await open();
  await until(() => button('Sign in'));
  await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 200); }); });
  expect(document.querySelector('.MuiSnackbar-root, [role=alert]')).toBeNull();
});

test('a session that ended says so on the login page', async () => {
  setStoredAuth('x.eyJzdWIiOiIxIn0.y', 'admin');
  list = [401, { detail: 'Your password has changed. Please sign in again.' }];
  await open();
  await until(() => button('Sign in') && text().includes('Your password has changed.'));
});

test.each([['table', 1280], ['phone list', 400]])('a list that fails to load says why and can be retried: %s', async (_, width) => {
  setStoredAuth('x.eyJzdWIiOiIxIn0.y', 'admin');
  list = DOWN;
  await open({ width });
  await until(() => button('Try again'));
  expect(button('Try again').closest('[role=alert]').textContent).toContain('The server had a problem.');
  expect(text()).not.toContain('No results found');
  const stock = document.querySelector('.RaError-title').parentElement;
  expect(getComputedStyle(stock).display).toBe('none');

  list = UP;
  await click('Try again');
  await until(() => text().includes('asha@example.com'));
  expect(!!document.querySelector('table')).toBe(width === 1280);
  expect(button('Try again')).toBeUndefined();

  // A failed refresh keeps the rows
  list = DOWN;
  const calls = global.fetch.mock.calls.length;
  await click('Refresh');
  await until(() => global.fetch.mock.calls.length > calls && document.querySelector('.RaError-title'));
  expect(text()).toContain('asha@example.com');
  expect(button('Try again')).toBeUndefined();
});
