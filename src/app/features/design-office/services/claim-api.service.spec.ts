import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ClaimsClient, ClaimStatus, UpdateClaimDueDateCommand } from '../../../../nswag/api-client';
import { ClaimApiService, dayParam, formatDay } from './claim-api.service';

describe('ClaimApiService', () => {
  let client: jasmine.SpyObj<ClaimsClient>;
  let service: ClaimApiService;

  beforeEach(() => {
    client = jasmine.createSpyObj<ClaimsClient>('ClaimsClient', ['getAll', 'updateDueDate']);
    TestBed.configureTestingModule({ providers: [{ provide: ClaimsClient, useValue: client }] });
    service = TestBed.inject(ClaimApiService);
  });

  it('formats a local day as yyyy-mm-dd', () => {
    expect(formatDay(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(formatDay(new Date(2026, 11, 31, 23, 30))).toBe('2026-12-31');
  });

  it('writes the due filters as plain days, as the API refuses timestamps', () => {
    expect(dayParam(undefined)).toBeUndefined();
    expect(dayParam(new Date(2026, 11, 25))!.toISOString()).toBe('2026-12-25');
  });

  it('reads the page and the summary from one response', () => {
    client.getAll.and.returnValue(of<never>({
      succeeded: true,
      data: {
        pageNumber: 1, pageSize: 10, totalRecords: 1,
        data: [{ id: 3, number: 'CL-0003' }],
        summary: { due: { count: 1, totalAmount: 500 } },
      },
    } as never));
    let result: unknown;
    service.list({ page: 1, size: 10, status: ClaimStatus.Due, dueFrom: new Date(2026, 11, 25) }).subscribe((value) => result = value);

    const args = client.getAll.calls.mostRecent().args;
    expect(args.slice(0, 4)).toEqual([1, 10, ClaimStatus.Due, undefined]);
    expect((args[4] as Date).toISOString()).toBe('2026-12-25');
    expect(args[5]).toBeUndefined();
    const { page, summary } = result as { page: { items: { number: string }[]; totalRecords: number }; summary: { due: { count: number } } };
    expect(page.items.map((claim) => claim.number)).toEqual(['CL-0003']);
    expect(page.totalRecords).toBe(1);
    expect(summary.due.count).toBe(1);
  });

  it('sends the new due date as a command', () => {
    client.updateDueDate.and.returnValue(of<never>({ succeeded: true, data: {} } as never));
    service.updateDueDate(4, new Date(2026, 11, 31)).subscribe();
    const [id, command] = client.updateDueDate.calls.mostRecent().args;
    expect(id).toBe(4);
    expect(command instanceof UpdateClaimDueDateCommand).toBeTrue();
    expect(formatDay(command!.dueDate!)).toBe('2026-12-31');
  });
});
