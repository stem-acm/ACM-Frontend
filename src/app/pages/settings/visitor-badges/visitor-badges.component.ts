import { Component, inject, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import dayjs from 'dayjs';
import { TableEmptyComponent } from '@/app/components/table-empty/table-empty.component';
import { TableLoadingComponent } from '@/app/components/table-loading/table-loading.component';
import { VisitorBadgeViewerComponent } from '@/app/components/visitor-badge-viewer/visitor-badge-viewer.component';
import { VisitorBadge } from '@/app/interfaces/visitor-badge';
import { VisitorBadgeService } from '@/app/services/visitor-badge.service';
import { DateUtil } from '@/app/utils/date.util';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardCardComponent } from '@/shared/components/card';
import { ZardInputComponent } from '@/shared/components/input';
import { ZardTableImports } from '@/shared/components/table/table.imports';

/** The longest label the API accepts. */
export const VISITOR_BADGE_LABEL_MAX = 60;

/** The messages of the API that have a translation; any other message is shown as it is. */
const API_ERRORS: Record<string, string> = {
  'A visitor badge already has this label': 'visitors.badges.errors.labelTaken',
  'This visitor badge has check-ins': 'visitors.badges.errors.hasCheckins',
  'Visitor badge not found': 'visitors.badges.errors.notFound',
};

/**
 * The "Visitor badges" tab of the Settings page (#138): the list of the badges, their
 * creation, renaming, status, print and deletion. A badge that has check-ins cannot be
 * deleted: it can only be deactivated.
 */
@Component({
  selector: 'app-visitor-badges',
  standalone: true,
  imports: [
    FormsModule,
    TranslateModule,
    TableEmptyComponent,
    TableLoadingComponent,
    VisitorBadgeViewerComponent,
    ZardButtonComponent,
    ZardCardComponent,
    ZardInputComponent,
    ZardTableImports,
  ],
  templateUrl: './visitor-badges.component.html',
  styleUrl: './visitor-badges.component.css',
})
export class VisitorBadgesComponent implements OnInit {
  private visitorBadgeService = inject(VisitorBadgeService);
  private translate = inject(TranslateService);
  private dateUtil = inject(DateUtil);

  readonly labelMax = VISITOR_BADGE_LABEL_MAX;
  readonly columns = [
    'visitors.badges.columns.number',
    'visitors.badges.columns.label',
    'visitors.badges.columns.status',
    'visitors.badges.columns.lastUse',
    'visitors.badges.columns.actions',
  ];

  badges: VisitorBadge[] = [];
  loading = true;
  loadError = false;
  /** The ids of the badges selected for the print. */
  selected = new Set<number>();
  /** A message of success, or an error of the last action. */
  notice = '';
  error = '';
  /** The id of the badge whose status is being changed. */
  togglingId: number | null = null;

  /** The modal of the label: a new badge (`badge` null) or the renaming of a badge. */
  labelForm: { badge: VisitorBadge | null; label: string; number: string } | null = null;
  labelSubmitted = false;
  labelSaving = false;
  labelError = '';

  /** The badge of the delete confirmation. */
  badgeToDelete: VisitorBadge | null = null;
  deleting = false;

  /** The badges of the print preview. */
  printBadges: VisitorBadge[] = [];

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading = true;
    this.loadError = false;
    this.visitorBadgeService.getVisitorBadges().subscribe({
      next: result => {
        this.loading = false;
        if (!result.success) {
          this.loadError = true;
          return;
        }
        this.badges = result.data ?? [];
        this.nextBadgeNumber = result.nextNumber ?? null;
        const ids = new Set(this.badges.map(badge => badge.id));
        this.selected = new Set([...this.selected].filter(id => ids.has(id)));
      },
      error: () => {
        this.loading = false;
        this.loadError = true;
      },
    });
  }

  /** The number of a badge, on two digits at least ("03"). */
  number(id: number): string {
    return id.toString().padStart(2, '0');
  }

  /** "Today, 09:42", "5 Dec 2026, 15:20" or "Never used". */
  lastUse(badge: VisitorBadge): string {
    if (!badge.lastCheckinAt) return this.translate.instant('visitors.badges.neverUsed');
    const date = dayjs(badge.lastCheckinAt);
    if (date.isSame(dayjs(), 'day')) {
      return this.translate.instant('visitors.badges.today', { time: date.format('HH:mm') });
    }
    return this.dateUtil.formatDateTime(badge.lastCheckinAt);
  }

  hasCheckins(badge: VisitorBadge): boolean {
    return (badge.checkinCount ?? 0) > 0;
  }

  // Selection

  isSelected(badge: VisitorBadge): boolean {
    return this.selected.has(badge.id);
  }

  toggleSelected(badge: VisitorBadge) {
    if (this.selected.has(badge.id)) this.selected.delete(badge.id);
    else this.selected.add(badge.id);
  }

  get allSelected(): boolean {
    return this.badges.length > 0 && this.badges.every(badge => this.selected.has(badge.id));
  }

  toggleAll() {
    this.selected = this.allSelected ? new Set() : new Set(this.badges.map(badge => badge.id));
  }

  // Print

  print(badge: VisitorBadge) {
    this.printBadges = [badge];
  }

  printSelection() {
    this.printBadges = this.badges.filter(badge => this.selected.has(badge.id));
  }

  closePrint() {
    this.printBadges = [];
  }

  // Add and rename

  /**
   * The number of the next badge, as the API gives it with the list. A number is never
   * given again, so after a deletion it is not "the highest number + 1".
   */
  private nextBadgeNumber: number | null = null;

  get nextNumber(): string {
    return this.number(
      this.nextBadgeNumber ?? Math.max(0, ...this.badges.map(badge => badge.id)) + 1,
    );
  }

  openAdd() {
    const number = this.nextNumber;
    this.openLabelForm({
      badge: null,
      number,
      label: this.translate.instant('visitors.badges.defaultLabel', { number }),
    });
  }

  openRename(badge: VisitorBadge) {
    this.openLabelForm({ badge, number: this.number(badge.id), label: badge.label });
  }

  private openLabelForm(form: { badge: VisitorBadge | null; label: string; number: string }) {
    this.notice = '';
    this.error = '';
    this.labelForm = form;
    this.labelSubmitted = false;
    this.labelSaving = false;
    this.labelError = '';
  }

  closeLabelForm() {
    if (this.labelSaving) return;
    this.labelForm = null;
  }

  get labelInvalid(): boolean {
    const label = this.labelForm?.label.trim() ?? '';
    return label.length === 0 || label.length > VISITOR_BADGE_LABEL_MAX;
  }

  saveLabel() {
    const form = this.labelForm;
    if (!form || this.labelSaving) return;
    this.labelSubmitted = true;
    this.labelError = '';
    if (this.labelInvalid) return;
    const label = form.label.trim();
    if (form.badge && label === form.badge.label) {
      this.labelForm = null;
      return;
    }
    this.labelSaving = true;
    const request = form.badge
      ? this.visitorBadgeService.updateVisitorBadge(form.badge.id, { label })
      : this.visitorBadgeService.createVisitorBadge(label);
    request.subscribe({
      next: result => {
        this.labelSaving = false;
        if (!result.success) {
          this.labelError = this.errorText(result.message);
          return;
        }
        this.labelForm = null;
        this.notice = this.translate.instant(
          form.badge ? 'visitors.badges.renamed' : 'visitors.badges.created',
          { label: result.data?.label ?? label },
        );
        this.load();
      },
      error: (error: HttpErrorResponse) => {
        this.labelSaving = false;
        this.labelError = this.errorText(error.error?.message);
      },
    });
  }

  // Status

  toggleActive(badge: VisitorBadge) {
    if (this.togglingId !== null) return;
    this.notice = '';
    this.error = '';
    this.togglingId = badge.id;
    const isActive = !badge.isActive;
    this.visitorBadgeService.updateVisitorBadge(badge.id, { isActive }).subscribe({
      next: result => {
        this.togglingId = null;
        if (!result.success) {
          this.error = this.errorText(result.message);
          return;
        }
        badge.isActive = isActive;
        this.notice = this.translate.instant(
          isActive ? 'visitors.badges.reactivated' : 'visitors.badges.deactivated',
          { label: badge.label },
        );
      },
      error: (error: HttpErrorResponse) => {
        this.togglingId = null;
        this.error = this.errorText(error.error?.message);
        if (error.status === 404) this.load();
      },
    });
  }

  // Delete

  askDelete(badge: VisitorBadge) {
    if (this.hasCheckins(badge)) return;
    this.notice = '';
    this.error = '';
    this.badgeToDelete = badge;
  }

  cancelDelete() {
    if (this.deleting) return;
    this.badgeToDelete = null;
  }

  confirmDelete() {
    const badge = this.badgeToDelete;
    if (!badge || this.deleting) return;
    this.deleting = true;
    this.visitorBadgeService.deleteVisitorBadge(badge.id).subscribe({
      next: result => {
        this.deleting = false;
        this.badgeToDelete = null;
        if (!result.success) {
          this.error = this.errorText(result.message);
          this.load();
          return;
        }
        this.selected.delete(badge.id);
        this.notice = this.translate.instant('visitors.badges.deleted', { label: badge.label });
        this.load();
      },
      error: (error: HttpErrorResponse) => {
        // A check-in arrived meanwhile (409), or the badge is gone (404): the reason, then
        // the list as it is now.
        this.deleting = false;
        this.badgeToDelete = null;
        this.error = this.errorText(error.error?.message);
        this.load();
      },
    });
  }

  private errorText(message?: string): string {
    const key = message ? API_ERRORS[message] : undefined;
    if (key) return this.translate.instant(key);
    return message || this.translate.instant('visitors.badges.errors.generic');
  }
}
