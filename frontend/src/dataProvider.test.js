import { buildQuery, dataProvider } from './dataProvider';

test('converts pagination, sort and filters', () => {
  expect(buildQuery({
    pagination: { page: 2, perPage: 25 },
    sort: { field: 'name', order: 'DESC' },
    filter: { role: 'manager', status: '', account_role: null },
  })).toBe('page=2&page_size=25&sort_field=name&sort_order=desc&role=manager');
});

test('encodes filter values exactly once', () => {
  expect(new URLSearchParams(buildQuery({ filter: { search: 'chen@ & co' } })).get('search')).toBe('chen@ & co');
});

test('export has no pagination', () => {
  expect(buildQuery({ sort: {}, filter: {} })).toBe('');
});

test.each(['deleteMany', 'updateMany'])('%s waits for every request before it fails', async (method) => {
  let finished = false;
  global.fetch = jest.fn((url) => (url.endsWith('/1')
    ? Promise.resolve({ ok: false, status: 400, json: async () => ({ detail: 'first failure' }) })
    : new Promise((resolve) => {
      setTimeout(() => {
        finished = true;
        resolve({ ok: true, status: 200, json: async () => ({}) });
      }, 20);
    })));
  await expect(dataProvider[method]('users', { ids: [1, 2], data: {} })).rejects.toThrow('first failure');
  expect(finished).toBe(true);
});
