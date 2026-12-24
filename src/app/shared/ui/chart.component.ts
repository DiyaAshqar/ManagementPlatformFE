import { Component, effect, ElementRef, input, viewChild, ChangeDetectionStrategy } from '@angular/core';
import Chart, { ChartData, ChartOptions, ChartType } from 'chart.js/auto';

@Component({
  selector: 'p-chart',
  template: '<canvas #canvas></canvas>',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'ui-chart' },
})
export class UiChart {
  readonly type = input.required<ChartType>();
  readonly data = input<ChartData>();
  readonly options = input<ChartOptions>();
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    effect(onCleanup => {
      const canvas = this.canvas()?.nativeElement;
      const data = this.data();
      if (!canvas || !data) return;
      const chart = new Chart(canvas, { type: this.type(), data, options: this.options() });
      onCleanup(() => chart.destroy());
    });
  }
}

export const ChartModule = UiChart;
