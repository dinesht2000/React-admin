import { onlyChanges, onlyJobRole } from '.';
import { summarize } from './BulkUploadButton';

const previousData = { id: 1, name: 'Asha', role: 'manager', status: 'active' };

test('a corporate admin sends the job role only, also when clearing it', () => {
  expect(onlyJobRole({ ...previousData, role: 'developer' })).toEqual({ role: 'developer' });
  expect(onlyJobRole({ ...previousData, role: null })).toEqual({ role: null });
});

test('an admin sends changed fields only, also when clearing the role', () => {
  expect(onlyChanges({ ...previousData, name: 'Asha Rao' }, { previousData })).toEqual({ name: 'Asha Rao' });
  expect(onlyChanges({ ...previousData, role: null }, { previousData })).toEqual({ role: null });
  expect(onlyChanges({ ...previousData, password: 'new' }, { previousData })).toEqual({ password: 'new' });
});

test('an upload is summed up in one line', () => {
  expect(summarize({ total_rows: 5, users_created: 5, errors: [] })).toBe('5 of 5 users created');
  expect(summarize({ total_rows: 5, users_created: 3, errors: [{ row: 2, errors: ['x'] }, { row: 4, errors: ['y'] }] }))
    .toBe('3 of 5 users created, 2 rows failed');
  expect(summarize({ total_rows: 0, users_created: 0, errors: [{ row: 0, errors: ['Missing required column: name'] }] }))
    .toBe('No users were created. Missing required column: name');
});
