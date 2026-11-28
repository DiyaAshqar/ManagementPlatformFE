import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class PrintService {
  openAndPrint(html: string): void {
    const win = window.open('', '_blank', 'width=1024,height=800');
    if (!win) {
      window.print();
      return;
    }
    win.document.open();
    win.addEventListener('load', async () => {
      await win.document.fonts.ready;
      if (!win.closed) win.print();
    }, { once: true });
    win.document.write(html);
    win.document.close();
  }
}
