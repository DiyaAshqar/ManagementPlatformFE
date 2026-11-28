import { OverlayContainer } from '@angular/cdk/overlay';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';

@Component({
  imports: [TableModule, DialogModule, ButtonModule, ConfirmDialogModule],
  template: `
    <p-table [value]="rows" [lazy]="true" [rows]="2" [totalRecords]="totalRecords" [paginator]="true"
      [rowsPerPageOptions]="[2, 4]"
      [showCurrentPageReport]="true" (onLazyLoad)="loads.push($event)">
      <ng-template pTemplate="header"><tr><th pSortableColumn="name">Project <p-sortIcon field="name" /></th></tr></ng-template>
      <ng-template pTemplate="body" let-row><tr><td>{{ row.name }}</td></tr></ng-template>
    </p-table>
    <p-button label="Open" (onClick)="visible = true" />
    <p-dialog [(visible)]="visible" [modal]="true" header="New agreement">
      <p>Agreement fields</p>
      <ng-template pTemplate="footer"><p-button label="Close" (onClick)="visible = false" /></ng-template>
    </p-dialog>
    <p-confirmDialog />
  `,
})
class LegacyUiHarness {
  readonly loads: TableLazyLoadEvent[] = [];
  rows = [{ name: 'Alpha' }, { name: 'Beta' }];
  totalRecords = 6;
  visible = false;
}

describe('Existing UI selectors', () => {
  let fixture: ComponentFixture<LegacyUiHarness>;
  let overlays: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [LegacyUiHarness, TranslateModule.forRoot()] });
    fixture = TestBed.createComponent(LegacyUiHarness);
    overlays = TestBed.inject(OverlayContainer).getContainerElement();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('renders existing table templates and emits lazy page and sort events', () => {
    const table: HTMLElement = fixture.nativeElement.querySelector('p-table');
    expect(table.querySelector('tbody')?.textContent?.trim()).toBe('AlphaBeta');
    expect(fixture.componentInstance.loads.at(-1)).toEqual(jasmine.objectContaining({ first: 0, rows: 2 }));
    table.querySelector<HTMLButtonElement>('.ui-table-pagination button:nth-of-type(4)')?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.loads.at(-1)).toEqual(jasmine.objectContaining({ first: 2, rows: 2 }));
    table.querySelector('th')?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.loads.at(-1)).toEqual(jasmine.objectContaining({ first: 0, sortField: 'name', sortOrder: 1 }));
  });

  it('omits the current page and disables page controls when there are no records', () => {
    const pager: HTMLElement = fixture.nativeElement.querySelector('.ui-table-pagination');
    pager.querySelector<HTMLButtonElement>('.ui-table-next')?.click();
    fixture.detectChanges();
    expect(pager.querySelector('[aria-current="page"]')?.textContent).toBe('2');

    fixture.componentInstance.rows = [];
    fixture.componentInstance.totalRecords = 0;
    fixture.detectChanges();

    expect(pager.querySelector('[aria-current="page"]')).toBeNull();
    expect(pager.querySelector<HTMLButtonElement>('[role="combobox"]')?.disabled).toBeTrue();
    expect([...pager.querySelectorAll('button')].every(button => button.disabled)).toBeTrue();
  });

  it('renders dialog content and footer and closes from the existing button event', async () => {
    fixture.nativeElement.querySelector('p-button button').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(overlays.querySelector('[role="dialog"]')?.textContent).toContain('Agreement fields');
    overlays.querySelector<HTMLButtonElement>('.ui-dialog-footer button')?.click();
    fixture.detectChanges();
    expect(overlays.querySelector('[role="dialog"]')).toBeNull();
  });

  it('delivers confirmation callbacks once', async () => {
    const accept = jasmine.createSpy('accept');
    TestBed.inject(ConfirmationService).confirm({ header: 'Confirm change', message: 'Continue?', accept });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(overlays.querySelector('[role="dialog"]')?.textContent).toContain('Continue?');
    const actions = overlays.querySelectorAll<HTMLButtonElement>('.ui-dialog-footer button');
    actions[1].click();
    fixture.detectChanges();
    expect(accept).toHaveBeenCalledTimes(1);
    expect(overlays.querySelector('[role="dialog"]')).toBeNull();
  });
});
