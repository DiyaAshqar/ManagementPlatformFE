import { Component, signal, computed, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { StepperModule } from 'primeng/stepper';
import { ButtonModule } from 'primeng/button';
import { Step1Component } from './steps/step1/step1.component';
import { Step2Component } from './steps/step2/step2.component';
import { Step3Component } from './steps/step3/step3.component';
import { Step4Component } from './steps/step4/step4.component';
import { Step5Component } from './steps/step5/step5.component';
import { Step6Component } from './steps/step6/step6.component';
import { Step7Component } from './steps/step7/step7.component';
import { StepMilestonesComponent } from './steps/step-milestones/step-milestones.component';
import { TranslateModule } from '@ngx-translate/core';
import { LanguageService } from '../../../core/services/language.service';
import { Permissions } from '../../../core/auth/models/auth.models';
import { AuthService } from '../../../core/auth/services/auth.service';
import { HasPermissionDirective } from '../../../core/auth/directives/has-permission.directive';

@Component({
  selector: 'app-agreement-wizard',
  standalone: true,
  imports: [
    CommonModule,
    StepperModule,
    ButtonModule,
    TranslateModule,
    Step1Component,
    Step2Component,
    Step3Component,
    Step4Component,
    Step5Component,
    Step6Component,
    Step7Component,
    StepMilestonesComponent,
    HasPermissionDirective
  ],
  templateUrl: './agreement-wizard.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./agreement-wizard.component.scss']
})
export class AgreementWizardComponent implements OnInit {
  readonly permissions = Permissions;
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private languageService = inject(LanguageService);
  private authService = inject(AuthService);

  isRTL = this.languageService.isRTL;
  
  currentStep = signal(1);
  agreementId = signal(0);
  isViewMode = signal(false);

  // Store data from each step
  step1Data = signal<any>(null);
  step2Data = signal<any>(null);
  stepMilestonesData = signal<any>(null);
  step3Data = signal<any>(null);
  step4Data = signal<any>(null);
  step5Data = signal<any>(null);
  step6Data = signal<any>(null);
  step7Data = signal<any>(null);

  // Computed property to check if we can proceed to next step
  canProceed = computed(() => {
    const step = this.currentStep();
    switch (step) {
      case 1:
        return this.step1Data() !== null;
      case 2:
        return this.step2Data() !== null;
      case 3:
        return this.stepMilestonesData() !== null;
      case 4:
        return this.step3Data() !== null;
      case 5:
        return this.step4Data() !== null;
      case 6:
        return this.step5Data() !== null;
      case 7:
        return this.step6Data() !== null;
      case 8:
        return this.step7Data() !== null;
      default:
        return false;
    }
  });

  readonly stepDefinitions = [
    { value: 1, label: 'wizard.step1.title' },
    { value: 2, label: 'wizard.step2.title' },
    { value: 3, label: 'wizard.stepMilestones.title' },
    { value: 4, label: 'wizard.step3.title' },
    { value: 5, label: 'wizard.step4.title' },
    { value: 6, label: 'wizard.step5.title' },
    { value: 7, label: 'wizard.step6.title' },
    { value: 8, label: 'wizard.step7.title' },
  ];

  readonly canViewPaymentDetails = computed(() =>
    this.authService.hasPermission(Permissions.Agreements.ViewPaymentDetails)
  );

  readonly visibleSteps = computed(() =>
    this.stepDefinitions.filter((step) => step.value !== 2 || this.canViewPaymentDetails())
  );

  ngOnInit(): void {
    // Subscribe to both params and queryParams
    this.route.params.subscribe(params => {
      const id = params['id'];
      if (id) {
        const parsedId = parseInt(id, 10);
        if (!isNaN(parsedId)) {
          this.agreementId.set(parsedId);
          
          // Detect view mode from URL
          const urlPath = this.router.url.split('?')[0];
          this.isViewMode.set(urlPath.includes('/view/'));
        }
      } else {
        // Create mode - check query params for agreementId
        this.agreementId.set(0);
        this.isViewMode.set(false);
      }
    });

    // Get the step and agreementId from query parameters
    this.route.queryParams.subscribe(queryParams => {
      const step = queryParams['step'];
      if (step) {
        const parsedStep = parseInt(step, 10);
        if (!isNaN(parsedStep) && parsedStep >= 1 && parsedStep <= 8 && this.canAccessStep(parsedStep)) {
          this.currentStep.set(parsedStep);
        } else {
          // Invalid step, default to step 1
          this.currentStep.set(1);
          this.updateUrlStep(1);
        }
      } else {
        // No step in URL, default to step 1
        this.currentStep.set(1);
        this.updateUrlStep(1);
      }
      
      // Check for agreementId in query params (for create mode)
      const agreementId = queryParams['agreementId'];
      if (agreementId && this.agreementId() === 0) {
        const parsedId = parseInt(agreementId, 10);
        if (!isNaN(parsedId)) {
          this.agreementId.set(parsedId);
        }
      }
    });
  }

  onStep1Data(data: any) {
    this.step1Data.set(data);
    // Move to next step after successful submission
    this.goToStep(this.canViewPaymentDetails() ? 2 : 3);
  }

  onAgreementIdUpdate(newAgreementId: number) {
    this.agreementId.set(newAgreementId);
    
    // If we just created a new agreement (were in create mode), add agreementId to query params
    const currentUrl = this.router.url.split('?')[0];
    if (currentUrl.includes('/create') && newAgreementId > 0) {
      // Add agreementId to query parameters
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { agreementId: newAgreementId },
        queryParamsHandling: 'merge',
        replaceUrl: true
      });
    }
  }

  onStep2Data(data: any) {
    this.step2Data.set(data);
    // Move to next step after successful submission
    this.goToStep(3);
  }

  onStepMilestonesData(data: any) {
    this.stepMilestonesData.set(data);
    // Move to next step after successful submission
    this.goToStep(4);
  }

  onStep3Data(data: any) {
    this.step3Data.set(data);
    // Move to next step after successful submission
    this.goToStep(5);
  }

  onStep4Data(data: any) {
    this.step4Data.set(data);
    // Move to next step after successful submission
    this.goToStep(6);
  }

  onStep5Data(data: any) {
    this.step5Data.set(data);
    // Move to next step after successful submission
    this.goToStep(7);
  }

  onStep6Data(data: any) {
    this.step6Data.set(data);
    // Move to next step after successful submission
    this.goToStep(8);
  }

  onStep7Data(data: any) {
    this.step7Data.set(data);
  }

  goToStep(step: number) {
    if (!this.canAccessStep(step)) return;
    this.currentStep.set(step);
    this.updateUrlStep(step);
  }

  previousStep(step: number): number {
    if (step === 3 && !this.canViewPaymentDetails()) return 1;
    return Math.max(1, step - 1);
  }

  private canAccessStep(step: number): boolean {
    return step !== 2 || this.canViewPaymentDetails();
  }

  private updateUrlStep(step: number): void {
    // Update the URL with the current step without triggering a full navigation
    const currentUrl = this.router.url.split('?')[0];
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { step },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
  }

  submitWizard() {
    const completeData = {
      step1: this.step1Data(),
      step2: this.step2Data(),
      step3: this.step3Data(),
      step4: this.step4Data(),
      step5: this.step5Data(),
      step6: this.step6Data(),
      step7: this.step7Data()
    };
    
    // Navigate to success page
    this.router.navigate(['/agreement-wizard/success']);
  }
}
