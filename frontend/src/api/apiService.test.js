import { toHttpError } from './apiService';

test('text detail is the message, and the status is kept', () => {
  expect(toHttpError(400, { detail: 'Email already registered' })).toMatchObject({
    message: 'Email already registered',
    status: 400,
  });
});

test('422 detail becomes a sentence and field errors', () => {
  const error = toHttpError(422, {
    detail: [
      { loc: ['body', 'account_role'], msg: "Input should be 'admin'" },
      { loc: ['body', 'name'], msg: 'Value error, Name contains invalid characters' },
    ],
  });
  expect(error.message).toBe("account role: Input should be 'admin'. name: Name contains invalid characters");
  expect(error.body.errors).toEqual({
    account_role: "Input should be 'admin'",
    name: 'Name contains invalid characters',
  });
});

test('422 outside the body has no field errors', () => {
  const error = toHttpError(422, { detail: [{ loc: ['path', 'user_id'], msg: 'Input should be a valid UUID' }] });
  expect(error.message).toBe('user id: Input should be a valid UUID');
  expect(error.body.errors).toBeUndefined();
});

test.each([null, {}, { detail: [] }, { detail: { odd: 1 } }])('unreadable body %p still gives a message', (body) => {
  expect(toHttpError(502, body).message).toMatch(/server had a problem/);
  expect(toHttpError(404, body).message).toMatch(/404/);
});
