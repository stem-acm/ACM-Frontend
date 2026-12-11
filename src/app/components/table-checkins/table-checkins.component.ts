import { TableEmptyComponent } from '@/app/components/table-empty/table-empty.component';
import { TableSortComponent } from '@/app/components/table-sort/table-sort.component';
import { SortDirection } from '@/app/utils/table-sort';
import { ZardTableImports } from '@/shared/components/table/table.imports';
import { Component, Input, Output, EventEmitter, OnInit, OnDestroy, inject } from '@angular/core';
import { Checkin, isVisitorCheckin } from '@/app/interfaces/checkin';
import { environment } from '@/environments/environment';
import dayjs from 'dayjs';
import { RouterModule } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { AsyncPipe } from '@angular/common';
import { MemberPhotoPipe } from '@/app/pipes/member-photo.pipe';
import { MemberNamePipe } from '@/app/pipes/member-name.pipe';
import { VisitorIconComponent } from '@/app/components/visitor-icon/visitor-icon.component';

@Component({
  selector: 'app-table-checkins',
  standalone: true,
  imports: [
    MemberNamePipe,
    TableEmptyComponent,
    TableSortComponent,
    ZardTableImports,
    RouterModule,
    TranslateModule,
    AsyncPipe,
    MemberPhotoPipe,
    VisitorIconComponent,
  ],
  templateUrl: './table-checkins.component.html',
  styleUrl: './table-checkins.component.css',
})
export class TableCheckinsComponent implements OnInit, OnDestroy {
  @Input() sortDirection: SortDirection = 'none';
  @Output() sortChange = new EventEmitter<void>();
  private URL: string = environment.FILE_URL;
  @Input() checkins: Checkin[] = [];
  @Input() showDate = false;
  /** The member name opens the member profile in a new browser tab (home page). */
  @Input() memberLinks = false;
  private updateInterval?: number;
  public currentTime = new Date().getTime();
  private UPDATE_INTERVAL_TIME = 1 * 1000; // 1 seconds
  private translateService = inject(TranslateService);

  ngOnInit() {
    // Update current time every 60 seconds to refresh the green dot indicators
    this.updateInterval = window.setInterval(() => {
      this.currentTime = new Date().getTime();
    }, this.UPDATE_INTERVAL_TIME);
  }

  ngOnDestroy() {
    // Clean up the interval when component is destroyed
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
    }
  }

  /** A check-in of a visitor badge (#138): no photo, no profile link. */
  isVisitor(checkin: Checkin): boolean {
    return isVisitorCheckin(checkin);
  }

  getfileUrl(fileName: string | undefined) {
    return `${this.URL}/${fileName && fileName != '' ? fileName : 'user.png'}`;
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.onerror = null;
    img.src = `${this.URL}/user.png`;
  }

  formatTime(date?: Date | string): string {
    if (!date) return this.translateService.instant('table.noTime');
    return dayjs(date).format('h:mm A');
  }

  formatDate(date?: Date | string): string {
    if (!date) return this.translateService.instant('table.noDate');
    return dayjs(date).format('MMM D, YYYY');
  }

  /**
   * Check if a member is currently in the room
   * (no checkout time or checkout time in the future)
   */
  isInRoom(checkin: Checkin): boolean {
    if (!checkin.checkOutTime) {
      return true; // No checkout time means still in the room
    }
    const checkOutTime = new Date(checkin.checkOutTime).getTime();
    return checkOutTime >= this.currentTime; // Use currentTime which updates every UPDATE_INTERVAL_TIME
  }
}
