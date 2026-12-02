import { Component, inject, Input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePrinter } from '@ng-icons/lucide';
import { TranslateModule } from '@ngx-translate/core';
import { DateUtil } from '@/app/utils/date.util';

/** "Printed on <date>" pill of a member whose card is printed. Shows nothing otherwise. */
@Component({
  selector: 'app-card-printed-sign',
  standalone: true,
  imports: [NgIcon, TranslateModule],
  viewProviders: [provideIcons({ lucidePrinter })],
  template: `
    @if (printedAt) {
      <span
        class="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900/40 dark:text-green-200"
        data-testid="card-printed-sign"
      >
        <ng-icon name="lucidePrinter" size="12" aria-hidden="true" />
        {{ 'cards.printedOn' | translate: { date: dateUtil.formatDateShort(printedAt) } }}
      </span>
    }
  `,
})
export class CardPrintedSignComponent {
  @Input() printedAt?: string | null;
  protected dateUtil = inject(DateUtil);
}
