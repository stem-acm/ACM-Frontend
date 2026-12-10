import { TableSort } from '@/app/utils/table-sort';
import { TableEmptyComponent } from '@/app/components/table-empty/table-empty.component';
import { ZardInputComponent } from '@/shared/components/input';
import { ZardButtonComponent } from '@/shared/components/button';
import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { AuthService } from '@/app/services/auth.service';
import { AddActivityComponent } from '@/app/components/add-activity/add-activity.component';
import { Activity } from '@/app/interfaces/activity';
import { ActivityService } from '@/app/services/activity.service';
import { AppComponent } from '@/app/app.component';
import { HttpResult } from '@/app/types/httpResult';
import { TableActivitiesComponent } from '@/app/components/table-activities/table-activities.component';
import { TableLoadingComponent } from '@/app/components/table-loading/table-loading.component';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { TranslateModule } from '@ngx-translate/core';

@Component({
  selector: 'app-activity',
  standalone: true,
  imports: [
    TableEmptyComponent,
    ZardInputComponent,
    ZardButtonComponent,
    CommonModule,
    AddActivityComponent,
    TableActivitiesComponent,
    TableLoadingComponent,
    FormsModule,
    TranslateModule,
  ],
  templateUrl: './activity.component.html',
  styleUrl: './activity.component.css',
})
export class ActivityComponent implements OnInit {
  sortByName(): void {
    this.tableSort.toggle();
    this.currentPage = 1;
    this.getActivityList();
  }

  readonly tableSort = new TableSort();
  public auth = inject(AuthService);
  protected Math = Math;
  public activity!: Activity[];
  public activityToUpdate!: Activity;
  public showAddForm = false;
  public title = 'New Activity';
  public mode: 'insert' | 'update' = 'insert';
  public searchWord = '';
  private searchSubject = new Subject<string>();
  public isLoading = false;
  public loadError = false;

  public currentPage = 1;
  public pageSize = 100;
  public totalActivities = 0;
  public pageInput = 1;

  private activityService = inject(ActivityService);
  private app = inject(AppComponent);
  private route = inject(ActivatedRoute);

  ngOnInit() {
    // `?search=<name>` opens the list filtered on an activity (links of the home page).
    this.searchWord = this.route.snapshot.queryParamMap.get('search')?.trim() ?? '';
    this.searchSubject.pipe(debounceTime(500), distinctUntilChanged()).subscribe(value => {
      this.searchWord = value;
      this.currentPage = 1;
      this.getActivityList();
    });
    this.getActivityList();
  }

  getActivityList() {
    this.isLoading = true;
    this.loadError = false;
    this.activityService
      .getAllActivity(
        (this.currentPage - 1) * this.pageSize,
        this.pageSize,
        this.searchWord,
        this.tableSort.key === 'createdAt' ? 'createdAt' : 'name',
        this.tableSort.direction === 'ascending' ? 'asc' : 'desc',
      )
      .subscribe({
        next: (result: HttpResult<Activity[]>) => {
          if (result.success && result.data) {
            this.activity = result.data;
            this.totalActivities = result.pagination?.total ?? result.data.length;

            if (result.pagination) {
              if (this.activity.length === 0 && this.currentPage > 1) {
                this.currentPage--;
                this.getActivityList();
                return;
              }
            }
          } else {
            this.loadError = true;
          }
          this.pageInput = this.currentPage;
          this.isLoading = false;
        },
        error: () => {
          this.isLoading = false;
          this.loadError = true;
        },
      });
  }

  get totalPages(): number {
    return Math.ceil(this.totalActivities / this.pageSize);
  }

  changePage(page: number) {
    this.currentPage = Math.max(1, Math.min(page, this.totalPages));
    this.pageInput = this.currentPage;
    this.getActivityList();
  }

  goToPage() {
    const page = Number(this.pageInput);
    if (!Number.isInteger(page) || page < 1) {
      this.pageInput = 1;
    } else if (page > this.totalPages) {
      this.pageInput = this.totalPages;
    }
    this.changePage(this.pageInput);
  }

  addActivity() {
    this.mode = 'insert';
    this.title = 'New Activity';
    this.activityToUpdate = undefined!;
    this.showAddForm = true;
  }

  cancelForm(event: boolean) {
    if (event) this.showAddForm = false;
  }

  closeForm(event: boolean) {
    if (event) {
      this.showAddForm = false;
      this.getActivityList();
    }
  }

  showAlert(event: string) {
    this.app.showToast(event);
    this.getActivityList();
  }

  clickEdit(event: Activity) {
    this.mode = 'update';
    this.title = 'Update Activity';
    this.showAddForm = true;
    this.activityToUpdate = event;
  }

  showToast(event: { data: Activity; message: string }) {
    if (event) this.showAddForm = false;
    this.app.showToast(event.message);
    this.activityToUpdate = event.data;
    this.getActivityList();
  }

  search(keyWord: string) {
    this.searchSubject.next(keyWord);
  }

  clearSearch() {
    this.searchWord = '';
    this.currentPage = 1;
    this.searchSubject.next('');
  }
}
