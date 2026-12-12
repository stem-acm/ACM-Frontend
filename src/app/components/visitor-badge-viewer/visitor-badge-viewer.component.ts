import { Component, EventEmitter, Input, Output } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { ZardButtonComponent } from '@/shared/components/button';
import { VisitorBadgeCardComponent } from '@/app/components/visitor-badge-card/visitor-badge-card.component';
import { VisitorBadge } from '@/app/interfaces/visitor-badge';
import { printElement } from '@/app/utils/print-element';

/**
 * The print preview of one or more visitor badges (#138), with the print flow of the member
 * card: the preview, then the print dialog of the browser on a copy of the badges.
 */
@Component({
  selector: 'app-visitor-badge-viewer',
  standalone: true,
  imports: [ZardButtonComponent, VisitorBadgeCardComponent, TranslateModule],
  templateUrl: './visitor-badge-viewer.component.html',
})
export class VisitorBadgeViewerComponent {
  @Input() badges: VisitorBadge[] = [];
  @Output() closed = new EventEmitter<void>();

  close() {
    this.closed.emit();
  }

  print() {
    if (this.badges.length === 0) return;
    printElement('visitorBadgesToPrint');
  }
}
