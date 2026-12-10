import { ZardButtonComponent } from '@/shared/components/button';
import { Component, EventEmitter, inject, Input, Output } from '@angular/core';
import { Member } from '@/app/interfaces/member';
import { MemberBadgeComponent } from '@/app/components/member-badge/member-badge.component';
import { ModalAlertComponent } from '@/app/components/modal-alert/modal-alert.component';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { MemberService } from '@/app/services/member.service';
import { memberFullName } from '@/app/pipes/member-name.pipe';
import { DateUtil } from '@/app/utils/date.util';

@Component({
  selector: 'app-member-card-viewer',
  standalone: true,
  imports: [
    ZardButtonComponent,
    MemberBadgeComponent,
    ModalAlertComponent,
    FormsModule,
    TranslateModule,
  ],
  templateUrl: './member-card-viewer.component.html',
  styleUrl: './member-card-viewer.component.css',
})
export class MemberCardViewerComponent {
  @Input() member: Member[] = [];
  @Output() closed = new EventEmitter<boolean>();
  public checkData: { stamp: boolean; signature: boolean } = { stamp: false, signature: false };

  private memberService = inject(MemberService);
  private translate = inject(TranslateService);
  protected dateUtil = inject(DateUtil);
  protected readonly memberFullName = memberFullName;

  /** The mark request is running: Print is disabled. */
  public printing = false;
  /** The last mark request failed: nothing was printed. */
  public markError = false;
  public showReprintWarning = false;
  /** The members of this print whose card is already printed. */
  public alreadyPrinted: Member[] = [];

  close() {
    this.closed.emit(true);
  }

  /** Warns first when a card is already printed, else records the print and prints. */
  print() {
    if (this.member.length === 0 || this.printing) return;
    this.alreadyPrinted = this.member.filter(m => !!m.cardPrintedAt);
    if (this.alreadyPrinted.length > 0) {
      this.showReprintWarning = true;
      return;
    }
    this.confirmPrint();
  }

  cancelReprint() {
    this.showReprintWarning = false;
  }

  get reprintMessage(): string {
    if (this.member.length === 1) {
      const [printed] = this.alreadyPrinted;
      if (!printed) return '';
      return this.translate.instant('cards.reprint.single', {
        name: memberFullName(printed),
        date: this.dateUtil.formatDateShort(printed.cardPrintedAt),
      });
    }
    const count = this.alreadyPrinted.length;
    return this.translate.instant(`cards.reprint.bulk.${count === 1 ? 'one' : 'other'}`, {
      count,
      total: this.member.length,
    });
  }

  /**
   * Records the print of every card, then opens the print dialog. When the print cannot be
   * recorded, the dialog does not open.
   */
  confirmPrint() {
    this.showReprintWarning = false;
    if (this.member.length === 0 || this.printing) return;
    this.printing = true;
    this.markError = false;
    const ids = this.member
      .map(m => m.registrationNumber)
      .filter((id): id is number => typeof id === 'number');
    this.memberService.markCardsPrinted(ids).subscribe({
      next: result => {
        this.printing = false;
        if (!result.success || !result.data) {
          this.markError = true;
          return;
        }
        // The same objects are shown by the members list and the member page.
        for (const m of this.member) m.cardPrintedAt = result.data.cardPrintedAt;
        this.openPDF();
      },
      error: () => {
        this.printing = false;
        this.markError = true;
      },
    });
  }

  openPDF() {
    console.log("here");
    
    if (this.member.length === 0) return;

    const content = document.getElementById('badgeSectionToPrint')?.cloneNode(true);
    if (!content) return;

    const iframe = document.createElement('iframe');
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const iframeWin = iframe.contentWindow;
    const iframeDoc = iframeWin?.document;
    if (!iframeDoc) {
      iframe.remove();
      return;
    }

    iframeDoc.open();

    // Copier les styles Tailwind + Angular correctement
    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map(node => {
        if (node.tagName === 'LINK') {
          const href = (node as HTMLLinkElement).href; // URL absolue
          return `<link rel="stylesheet" href="${href}">`;
        }
        return node.outerHTML;
      })
      .join('\n');

    const base = document.createElement('base');
    base.href = document.baseURI;
    const contentHtml = (content as HTMLElement).outerHTML;

    iframeDoc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          ${base.outerHTML}
          <title>Print</title>
          ${styles}
          <style>
            @page { size: A4 landscape; }
          </style>
        </head>
        <body>
          ${contentHtml}
        </body>
      </html>
    `);
    iframeDoc.close();

    // Attendre les images
    const waitImagesLoaded = () => {
      const imgs = Array.from(iframeDoc.images);
      if (!imgs.length) return Promise.resolve();

      let loaded = 0;
      return new Promise<void>(resolve => {
        for (const img of imgs) {
          if (img.complete) {
            loaded++;
            if (loaded === imgs.length) resolve();
          } else {
            img.onload = () => {
              loaded++;
              if (loaded === imgs.length) resolve();
            };
            img.onerror = () => {
              loaded++;
              if (loaded === imgs.length) resolve();
            };
          }
        }
      });
    };

    waitImagesLoaded().then(() => {
      const cleanup = () => {
        clearTimeout(cleanupTimer);
        iframeWin?.removeEventListener('afterprint', cleanup);
        iframe.remove();
      };

      iframeWin?.addEventListener('afterprint', cleanup, { once: true });
      const cleanupTimer = setTimeout(cleanup, 120_000);
      iframeWin?.focus();
      iframeWin?.print();
    });
  }
}
