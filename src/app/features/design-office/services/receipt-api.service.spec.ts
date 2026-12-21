import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ReceiptClient } from '../../../../nswag/api-client';
import { ReceiptApiService } from './receipt-api.service';

describe('ReceiptApiService', () => {
  let client: jasmine.SpyObj<ReceiptClient>;
  let service: ReceiptApiService;

  beforeEach(() => {
    client = jasmine.createSpyObj<ReceiptClient>('ReceiptClient', ['getAll', 'save', 'delete']);
    TestBed.configureTestingModule({ providers: [{ provide: ReceiptClient, useValue: client }] });
    service = TestBed.inject(ReceiptApiService);
  });

  it('lists by project or client, newest first', () => {
    client.getAll.and.returnValue(of<never>({
      succeeded: true,
      data: [
        { id: 1, date: new Date('2026-12-20T00:00:00Z') },
        { id: 3, date: new Date('2026-12-21T00:00:00Z') },
        { id: 2, date: new Date('2026-12-21T00:00:00Z') },
      ],
    } as never));
    let ids: number[] = [];
    service.list({ projectId: 8 }).subscribe((items) => ids = items.map((item) => item.id!));
    expect(client.getAll).toHaveBeenCalledWith(8, undefined);
    expect(ids).toEqual([3, 2, 1]);
  });

  it('asks for every receipt without filters', () => {
    client.getAll.and.returnValue(of<never>({ succeeded: true, data: [] } as never));
    service.list().subscribe();
    expect(client.getAll).toHaveBeenCalledWith(undefined, undefined);
  });
});
