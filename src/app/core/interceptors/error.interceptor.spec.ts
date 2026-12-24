import { HttpClient, provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';

import { ErrorInterceptor } from './error.interceptor';

describe('ErrorInterceptor', () => {
  let messages: jasmine.SpyObj<MessageService>;

  /** Fails a blob request, as the generated clients send it, and waits for its toast. */
  async function toastFor(body: string): Promise<string | undefined> {
    const shown = new Promise<void>((resolve) => messages.add.and.callFake(() => resolve()));
    TestBed.inject(HttpClient).post('/x', null, { responseType: 'blob' }).subscribe({ error: () => undefined });
    TestBed.inject(HttpTestingController).expectOne('/x').flush(new Blob([body]), { status: 400, statusText: 'Bad Request' });
    await shown;
    return messages.add.calls.mostRecent().args[0].detail;
  }

  beforeEach(() => {
    messages = jasmine.createSpyObj<MessageService>('MessageService', ['add']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr(), withInterceptors([ErrorInterceptor])), provideHttpClientTesting(), provideRouter([]),
        { provide: MessageService, useValue: messages },
      ],
    });
  });

  it('shows the message of a refused request', async () => {
    expect(await toastFor('{"succeeded":false,"message":"Finish the tasks first"}')).toBe('Finish the tasks first');
  });

  it('falls back when the body has no message', async () => {
    expect(await toastFor('{"errors":{"Name":["Required"]}}')).toBe('Bad Request');
    expect(await toastFor('<html>')).toBe('Bad Request');
  });
});
