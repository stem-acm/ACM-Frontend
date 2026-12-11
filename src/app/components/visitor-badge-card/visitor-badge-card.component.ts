import { Component, inject, Input, OnChanges } from '@angular/core';
import { TranslateModule } from '@ngx-translate/core';
import { AcmLogoComponent } from '@/app/components/acm-logo/acm-logo.component';
import { QrCodeComponent } from '@/app/components/qr-code/qr-code.component';
import { VisitorBadge } from '@/app/interfaces/visitor-badge';
import { VisitorBadgeService } from '@/app/services/visitor-badge.service';

/**
 * The printed visitor badge (#138), front and back, at the size of the member card. The
 * back holds the signed QR code of the badge, read from the API.
 */
@Component({
  selector: 'app-visitor-badge-card',
  standalone: true,
  imports: [AcmLogoComponent, QrCodeComponent, TranslateModule],
  templateUrl: './visitor-badge-card.component.html',
  styleUrl: './visitor-badge-card.component.css',
})
export class VisitorBadgeCardComponent implements OnChanges {
  @Input({ required: true }) badge!: VisitorBadge;

  qrData = '';
  private loadedId: number | null = null;
  private visitorBadgeService = inject(VisitorBadgeService);

  ngOnChanges() {
    if (!this.badge || this.badge.id === this.loadedId) return;
    this.loadedId = this.badge.id;
    this.qrData = '';
    const id = this.badge.id;
    this.visitorBadgeService.getQRCodeData(id).subscribe({
      next: result => {
        if (result.success && result.data && this.badge?.id === id) {
          this.qrData = JSON.stringify(result.data);
        }
      },
      error: () => {
        this.qrData = '';
      },
    });
  }

  /** The number of the badge, on two digits at least ("03"). */
  get number(): string {
    return this.badge.id.toString().padStart(2, '0');
  }
}
