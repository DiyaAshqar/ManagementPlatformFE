import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { Subject, of, throwError } from 'rxjs';

import { FileResponse } from '../../../nswag/api-client';
import { PdfService } from './pdf.service';

describe('PdfService', () => {
  let service: PdfService;
  let toast: jasmine.Spy;
  let downloads: string[];
  const pdf = (fileName?: string): FileResponse => ({ status: 200, fileName, data: new Blob(['%PDF'], { type: 'application/pdf' }) });

  beforeEach(() => {
    downloads = [];
    toast = jasmine.createSpy();
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) { downloads.push(this.download); });
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [{ provide: MessageService, useValue: { add: toast } }],
    });
    service = TestBed.inject(PdfService);
  });

  it('uses the server file name, or the given one with .pdf', () => {
    service.download('a', of(pdf('CL-0005.pdf')), 'fallback');
    service.download('b', of(pdf()), 'CL-0006');
    expect(downloads).toEqual(['CL-0005.pdf', 'CL-0006.pdf']);
  });

  it('is busy while loading and ignores a second click', () => {
    const response = new Subject<FileResponse>();
    service.download('a', response, 'x');
    service.download('a', of(pdf()), 'y');
    expect(service.isBusy('a')).toBeTrue();
    expect(service.isBusy('b')).toBeFalse();
    response.next(pdf());
    response.complete();
    expect(service.isBusy('a')).toBeFalse();
    expect(downloads).toEqual(['x.pdf']);
  });

  it('opens a tab at once, fills it, and closes it on failure', () => {
    const tab = { location: { href: '' }, opener: window, closed: false, close: jasmine.createSpy() };
    spyOn(window, 'open').and.returnValue(tab as unknown as Window);
    service.open('a', of(pdf()), 'x');
    expect(tab.location.href).toMatch(/^blob:/);
    expect(tab.opener).toBeNull();

    service.open('a', throwError(() => new Error('404')), 'x');
    expect(tab.close).toHaveBeenCalledTimes(1);
    expect(service.isBusy('a')).toBeFalse();
    // ErrorInterceptor already shows the toast for HTTP failures.
    expect(toast).not.toHaveBeenCalled();
  });

  it('downloads instead when the browser blocks the tab', () => {
    spyOn(window, 'open').and.returnValue(null);
    service.open('a', of(pdf()), 'x');
    expect(downloads).toEqual(['x.pdf']);
  });

  it('reports an answer that is not a PDF', () => {
    service.download('a', of({ status: 200, data: new Blob([], { type: 'application/pdf' }) }), 'x');
    expect(downloads).toEqual([]);
    expect(toast).toHaveBeenCalledTimes(1);
  });
});
