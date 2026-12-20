import { firstValueFrom, of } from 'rxjs';

import { ApiResponseError, readFieldErrors, unwrap, unwrapPaged } from './api-response.util';

describe('API response helpers', () => {
  it('returns data, including falsy values', async () => {
    expect(await firstValueFrom(of({ succeeded: true, data: false }).pipe(unwrap()))).toBeFalse();
    expect(await firstValueFrom(of({ succeeded: true, data: 0 }).pipe(unwrap()))).toBe(0);
  });

  it('fails with the server message and errors', async () => {
    const failed = firstValueFrom(of({ succeeded: false, message: 'Nope', errors: ['a', 'b'] }).pipe(unwrap()));
    await expectAsync(failed).toBeRejectedWithError(ApiResponseError, 'Nope');
    await failed.catch((error: ApiResponseError) => expect(error.errors).toEqual(['a', 'b']));
  });

  it('flattens paged lists and fills in defaults', async () => {
    const page = { data: [1, 2], pageNumber: 3, pageSize: 2, totalRecords: 9 };
    expect(await firstValueFrom(of({ succeeded: true, data: page }).pipe(unwrapPaged())))
      .toEqual({ items: [1, 2], pageNumber: 3, pageSize: 2, totalRecords: 9 });
    expect(await firstValueFrom(of({ succeeded: true, data: {} }).pipe(unwrapPaged())))
      .toEqual({ items: [], pageNumber: 1, pageSize: 0, totalRecords: 0 });
  });
});

describe('readFieldErrors', () => {
  it('groups server validation messages by lower-case field', () => {
    const error = { response: JSON.stringify({ errors: { Name: ['Required.'], 'Steps[0].Name': ['Bad.'], '$.dateTo': ['Late.'] } }) };
    expect(readFieldErrors(error)).toEqual({ name: ['Required.'], steps: ['Bad.'], dateto: ['Late.'] });
  });

  it('returns nothing for errors without field messages', () => {
    expect(readFieldErrors(new Error('network'))).toEqual({});
    expect(readFieldErrors({ response: 'not json' })).toEqual({});
    expect(readFieldErrors({ errors: ['a list'] })).toEqual({});
  });
});
