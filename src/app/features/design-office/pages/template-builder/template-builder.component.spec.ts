import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject, of, throwError } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { TemplateDto } from '../../../../../nswag/api-client';
import { TemplateApiService } from '../../services/template-api.service';
import { OfficeTemplateBuilderComponent } from './template-builder.component';

describe('OfficeTemplateBuilderComponent', () => {
  const originalFlag = environment.features.templateUpdate;
  const saved = () => TemplateDto.fromJS({
    id: 5, title: 'T',
    templateSteps: [{ id: 1, displayOrder: 1, name: 'A' }, { id: 2, displayOrder: 2, name: 'B', returnToStepId: 1 }, { id: 3, displayOrder: 3, name: 'C' }],
  });
  let api: jasmine.SpyObj<TemplateApiService>;
  let fixture: ComponentFixture<OfficeTemplateBuilderComponent>;

  function open(id: string | null): void {
    TestBed.configureTestingModule({
      imports: [OfficeTemplateBuilderComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } },
        { provide: TemplateApiService, useValue: api },
      ],
    });
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(OfficeTemplateBuilderComponent);
    fixture.detectChanges();
  }

  const all = (selector: string) => Array.from(fixture.nativeElement.querySelectorAll(selector)) as HTMLElement[];
  const names = () => all('.step-main .of-option-title').map((item) => item.textContent!.trim());
  const click = (label: string, index = 0) => {
    all(`button[aria-label="${label}"]`)[index].click();
    fixture.detectChanges();
  };
  const type = (selector: string, value: string) => {
    const input = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    api = jasmine.createSpyObj<TemplateApiService>('TemplateApiService', ['get', 'save', 'reorderSteps']);
    api.get.and.callFake(() => of(saved()));
  });

  afterEach(() => { environment.features.templateUpdate = originalFlag; });

  it('shows field errors instead of sending an invalid template, then creates it and opens it', async () => {
    open(null);
    await fixture.whenStable();
    click('common.save');
    expect(all('.field-error').length).toBe(2);
    expect(api.save).not.toHaveBeenCalled();

    type('#template-title', 'New');
    type('#step-name', 'CD');
    expect(all('.field-error').length).toBe(0);

    const response = new Subject<TemplateDto>();
    api.save.and.returnValue(response);
    click('common.save');
    click('common.save');
    expect(api.save).toHaveBeenCalledTimes(1);
    response.next(saved());
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/office/stage-templates', 5], { replaceUrl: true });
  });

  it('keeps what was typed when saving fails', async () => {
    open(null);
    await fixture.whenStable();
    type('#template-title', 'New');
    type('#step-name', 'CD');
    api.save.and.returnValue(throwError(() => new Error('500')));
    click('common.save');
    expect(names()).toEqual(['1. CD']);
    expect(fixture.nativeElement.textContent).toContain('office.stageTemplates.saveError');
  });

  it('shows a field-level API validation error and clears it when the draft changes', async () => {
    open(null);
    await fixture.whenStable();
    type('#template-title', 'New');
    type('#step-name', 'CD');
    const message = 'The combined claim percentage must not exceed 100%.';
    api.save.and.returnValue(throwError(() => ({
      response: JSON.stringify({ errors: { TemplateSteps: [message] } }),
    })));

    click('common.save');
    expect(fixture.nativeElement.textContent).toContain(message);
    expect(names()).toEqual(['1. CD']);
    type('#step-name', 'Updated');
    expect(fixture.nativeElement.textContent).not.toContain(message);
  });

  it('only allows reordering a saved template while updates are switched off', () => {
    environment.features.templateUpdate = false;
    api.reorderSteps.and.returnValue(of(true));
    open('5');
    expect(all('button[aria-label="common.save"], button[aria-label="common.delete"]').length).toBe(0);
    click('office.stageTemplates.moveDown', 0);
    expect(api.reorderSteps).toHaveBeenCalledOnceWith(5, [2, 1, 3]);
    expect(names()).toEqual(['1. B', '2. A', '3. C']);
  });

  it('restores the order when reordering fails', () => {
    api.reorderSteps.and.returnValue(throwError(() => new Error('500')));
    open('5');
    click('office.stageTemplates.moveUp', 2);
    expect(names()).toEqual(['1. A', '2. B', '3. C']);
  });

  it('clears "return to" when its step is deleted, and waits for Save once a step is new', () => {
    environment.features.templateUpdate = true;
    open('5');
    click('common.delete', 0);
    click('office.stageTemplates.addStep');
    click('office.stageTemplates.moveUp', 2);
    expect(api.reorderSteps).not.toHaveBeenCalled();

    type('#step-name', 'D');
    api.save.and.returnValue(of(saved()));
    click('common.save');
    const steps = api.save.calls.mostRecent().args[0].templateSteps!;
    expect(steps.map((step) => [step.id, step.name, step.displayOrder, step.returnToStepId]))
      .toEqual([[2, 'B', 1, undefined], [0, 'D', 2, undefined], [3, 'C', 3, undefined]]);
  });

  it('shows which duty is blank instead of dropping it', () => {
    environment.features.templateUpdate = true;
    api.get.and.returnValue(of(TemplateDto.fromJS({ ...saved().toJSON(), templateOfficeDuties: [{ id: 7, duty: ' ' }] })));
    open('5');
    click('common.save');
    expect(api.save).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('office.stageTemplates.errors.duty');
  });

  it('offers a retry when the template cannot be loaded', () => {
    api.get.and.returnValue(throwError(() => new Error('404')));
    open('5');
    expect(all('app-load-error').length).toBe(1);
  });
});
