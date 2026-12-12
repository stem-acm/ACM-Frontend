import { TableEmptyComponent } from '@/app/components/table-empty/table-empty.component';
import { TableSortComponent } from '@/app/components/table-sort/table-sort.component';
import { SortDirection } from '@/app/utils/table-sort';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardTableImports } from '@/shared/components/table/table.imports';
import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { Activity } from '@/app/interfaces/activity';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ModalAlertComponent } from '../modal-alert/modal-alert.component';
import { ActivityService } from '@/app/services/activity.service';
import { ToastService } from '@/app/services/toast.service';
import { HttpResult } from '@/app/types/httpResult';
import { CommonModule } from '@angular/common';
import { AuthService } from '@/app/services/auth.service';
import { VisitorIconComponent } from '../visitor-icon/visitor-icon.component';

@Component({
  selector: 'app-table-activities',
  standalone: true,
  imports: [
    TableEmptyComponent,
    TableSortComponent,
    ZardButtonComponent,
    ZardTableImports,
    TranslateModule,
    ModalAlertComponent,
    CommonModule,
    VisitorIconComponent,
  ],
  templateUrl: './table-activities.component.html',
  styleUrl: './table-activities.component.css',
})
export class TableActivitiesComponent {
  @Input() sortDirection: SortDirection = 'none';
  @Output() sortChange = new EventEmitter<void>();
  public auth = inject(AuthService);
  @Input() data: Activity[] = [];
  @Output() editClicked = new EventEmitter<Activity>();
  @Output() activityDeleted = new EventEmitter<void>();
  /** An activity was activated or deactivated (#204). */
  @Output() activityStatusChanged = new EventEmitter<Activity>();

  private translateService = inject(TranslateService);
  private activityService = inject(ActivityService);
  private toastService = inject(ToastService);

  showDeleteModal = false;
  activityToDeleteId: number | null = null;
  /** The activity of the delete modal, which can be deactivated instead (#204). */
  activityToDelete: Activity | null = null;
  deleteTitle = '';
  deleteMessage = '';
  /** The id of the activity whose status is being changed: its button waits for the API. */
  togglingId: number | null = null;

  updateMember(activity: Activity) {
    this.editClicked.emit(activity);
  }

  /**
   * Activates or deactivates an activity (#204). The row shows the new status when the API
   * accepts it; the check-ins of the activity are kept either way.
   */
  toggleActive(activity: Activity, done?: () => void) {
    if (!activity.id || this.togglingId !== null || !this.auth.can('activities.update')) return;
    const isActive = !this.isActive(activity);
    this.togglingId = activity.id;
    this.activityService.setActivityActive(activity.id, isActive).subscribe({
      next: (result: HttpResult<Activity>) => {
        this.togglingId = null;
        if (!result.success) {
          this.toastService.showToast(
            result.message || this.translateService.instant('activityStatus.toggleFailed'),
          );
          return;
        }
        activity.isActive = result.data?.isActive ?? isActive;
        this.toastService.showToast(
          this.translateService.instant(
            activity.isActive ? 'activityStatus.activated' : 'activityStatus.deactivated',
            { name: activity.name },
          ),
        );
        this.activityStatusChanged.emit(activity);
        done?.();
      },
      error: error => {
        this.togglingId = null;
        this.toastService.showToast(
          error.error?.message || this.translateService.instant('activityStatus.toggleFailed'),
        );
      },
    });
  }

  /** An activity from an API without the status is active. */
  isActive(activity: Activity): boolean {
    return activity.isActive !== false;
  }

  /** From the delete modal: keeps the activity and its check-ins, and deactivates it. */
  deactivateInstead() {
    const activity = this.activityToDelete;
    if (!activity) return;
    this.toggleActive(activity, () => this.cancelDelete());
  }

  onDeleteClick(activity: Activity) {
    this.activityToDeleteId = activity.id!;
    this.activityToDelete = activity;
    this.deleteTitle = this.translateService.instant('alert.deleteTitle');
    this.deleteMessage = this.translateService.instant('alert.deleteMessage', {
      name: activity.name,
    });
    // Fallback if translation missing
    if (this.deleteTitle === 'alert.deleteTitle') this.deleteTitle = 'Delete Activity';
    if (this.deleteMessage === 'alert.deleteMessage')
      this.deleteMessage = `Are you sure you want to delete ${activity.name}?`;

    this.showDeleteModal = true;
  }

  cancelDelete() {
    this.showDeleteModal = false;
    this.activityToDeleteId = null;
    this.activityToDelete = null;
  }

  confirmDelete() {
    if (this.activityToDeleteId) {
      this.activityService.deleteActivity(this.activityToDeleteId).subscribe({
        next: (result: HttpResult<null>) => {
          if (result.success) {
            this.toastService.showToast('Activity deleted successfully');
            this.activityDeleted.emit();
          } else {
            this.toastService.showToast(result.message || 'Failed to delete activity');
          }
          this.showDeleteModal = false;
          this.activityToDeleteId = null;
        },
        error: error => {
          const msg = error.error?.message || error.message || 'Failed to delete activity';
          this.toastService.showToast(msg);
          this.showDeleteModal = false;
          this.activityToDeleteId = null;
        },
      });
    }
  }
}
