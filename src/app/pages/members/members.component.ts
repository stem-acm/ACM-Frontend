import { SortDirection } from '@/app/utils/table-sort';
import { TableEmptyComponent } from '@/app/components/table-empty/table-empty.component';
import { ZardInputComponent } from '@/shared/components/input';
import { ZardButtonComponent } from '@/shared/components/button';
import { Component, DestroyRef, HostListener, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  forkJoin,
  of,
  Subject,
  switchMap,
} from 'rxjs';
import {
  MemberSortColumn,
  TableMembersComponent,
} from '@/app/components/table-members/table-members.component';
import { ActivatedRoute } from '@angular/router';
import {
  MEMBER_JOINED,
  MEMBER_LAST_VISIT,
  MemberCounts,
  MemberFilterQuery,
  MemberJoined,
  MemberLastVisit,
  MemberPageQuery,
  MemberService,
  MemberSortKey,
  MEMBER_TABS,
  MemberTab,
} from '@/app/services/member.service';
import { HttpResult } from '@/app/types/httpResult';
import { Member } from '@/app/interfaces/member';
import { AddMemberComponent } from '@/app/components/add-member/add-member.component';
import { AppComponent } from '@/app/app.component';
import { TableLoadingComponent } from '@/app/components/table-loading/table-loading.component';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { MemberCardViewerComponent } from '@/app/components/member-card-viewer/member-card-viewer.component';
import { CommonModule } from '@angular/common';
import { AuthService } from '@/app/services/auth.service';
import { OccupationEnum } from '@/app/enums/occupation.enum';
import { Occupation } from '@/app/types/occupation';
import { isProfileComplete } from '@/app/utils/member-card.util';

/** The choices of the sort menu. A header of the table selects the choice of its column. */
export type MemberSortChoice = 'newest' | MemberSortColumn;

/** The API sort of each choice. A reversed choice uses the other order. */
const SORTS: Record<MemberSortChoice, { sortBy: MemberSortKey; order: 'asc' | 'desc' }> = {
  newest: { sortBy: 'createdAt', order: 'desc' },
  name: { sortBy: 'name', order: 'asc' },
  member: { sortBy: 'joinDate', order: 'asc' },
  visit: { sortBy: 'lastVisit', order: 'desc' },
};

interface PageLoad {
  page: HttpResult<Member[]> | null;
  counts: HttpResult<MemberCounts> | null;
}

interface FilterChip {
  /** Translation key of the text, with its params. */
  key: string;
  params?: Record<string, string>;
  /** Text shown as it is (a place name). */
  text?: string;
  remove: () => void;
}

@Component({
  selector: 'app-members',
  standalone: true,
  imports: [
    TableEmptyComponent,
    ZardInputComponent,
    ZardButtonComponent,
    TableMembersComponent,
    AddMemberComponent,
    TableLoadingComponent,
    MemberCardViewerComponent,
    FormsModule,
    TranslateModule,
    CommonModule,
  ],
  templateUrl: './members.component.html',
  styleUrl: './members.component.css',
})
export class MembersComponent implements OnInit {
  public auth = inject(AuthService);
  protected Math = Math;
  public showAddForm = false;
  public searchWord = '';

  public currentPage = 1;
  public pageSize = 100;
  public totalMembers = 0;
  public isLoading = false;
  public loadError = false;
  public pageInput = 1;
  private searchSubject = new Subject<string>();
  /** One emission per page load; switchMap drops the response of an older load. */
  private pageRequests = new Subject<MemberPageQuery>();

  public membersClicked!: Member[];
  public membersChooseList: { selected: boolean; member: Member }[] = [];
  private selectedMembers = new Map<number, Member>();
  public showCard = false;

  // Tabs: the work queues.
  public tab: MemberTab = 'all';
  public counts: MemberCounts | null = null;

  // Filters.
  readonly occupationOptions = Object.keys(OccupationEnum) as Occupation[];
  readonly joinedOptions = MEMBER_JOINED;
  readonly lastVisitOptions = MEMBER_LAST_VISIT;
  public selectedOccupations: Occupation[] = [];
  public studyPlaces: string[] = [];
  public selectedStudyPlaces: string[] = [];
  public studyPlacesSearch = '';
  public joined: MemberJoined | null = null;
  public lastVisit: MemberLastVisit | null = null;

  // Sort.
  readonly sortChoices = Object.keys(SORTS) as MemberSortChoice[];
  public sortChoice: MemberSortChoice = 'newest';
  public sortReversed = false;

  /** The open panel of the tools row. */
  public openPanel: 'filters' | 'sort' | null = null;

  get filteredStudyPlaces(): string[] {
    if (!this.studyPlacesSearch) return this.studyPlaces;
    const search = this.studyPlacesSearch.toLowerCase();
    return this.studyPlaces.filter(place => place.toLowerCase().includes(search));
  }

  private memberService = inject(MemberService);
  private app = inject(AppComponent);
  private translate = inject(TranslateService);
  private destroyRef = inject(DestroyRef);
  private route = inject(ActivatedRoute);

  constructor() {
    this.pageRequests
      .pipe(
        switchMap(query =>
          // The counts are loaded with each list load. A failed count request keeps the list.
          forkJoin({
            page: this.memberService
              .getMembersPage(query)
              .pipe(catchError(() => of(null as HttpResult<Member[]> | null))),
            counts: this.memberService
              .getMemberCounts(this.filterQuery())
              .pipe(catchError(() => of(null as HttpResult<MemberCounts> | null))),
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(result => this.showPage(result));
  }

  ngOnInit() {
    // `?tab=print|complete` opens a work queue (links of the home page).
    const tab = this.route.snapshot.queryParamMap.get('tab') as MemberTab | null;
    if (tab && MEMBER_TABS.includes(tab) && this.tabs.includes(tab)) this.tab = tab;
    this.getMemberList();
    this.getStudyPlacesList();
    this.searchSubject.pipe(debounceTime(500), distinctUntilChanged()).subscribe(value => {
      this.searchWord = value;
      this.currentPage = 1;
      this.getMemberList();
    });
  }

  @HostListener('document:click')
  @HostListener('document:keydown.escape')
  closePanels(): void {
    this.openPanel = null;
  }

  togglePanel(panel: 'filters' | 'sort', event: Event): void {
    event.stopPropagation();
    this.openPanel = this.openPanel === panel ? null : panel;
  }

  getStudyPlacesList() {
    this.memberService.getStudyPlaces().subscribe((result: HttpResult<string[]>) => {
      if (result.success && result.data) {
        this.studyPlaces = result.data;
      }
    });
  }

  // --- Tabs ---------------------------------------------------------------------------------

  get tabs(): MemberTab[] {
    return this.auth.can('members.cards') ? ['all', 'print', 'complete'] : ['all', 'complete'];
  }

  /** A tab change keeps the search and the filters, clears the selection and goes to page 1. */
  selectTab(tab: MemberTab): void {
    if (tab === this.tab) return;
    this.tab = tab;
    this.clearSelection();
    this.reloadFirstPage();
  }

  // --- Filters ------------------------------------------------------------------------------

  private reloadFirstPage(): void {
    this.currentPage = 1;
    this.getMemberList();
  }

  private toggleIn<T>(list: T[], value: T): void {
    const index = list.indexOf(value);
    if (index >= 0) list.splice(index, 1);
    else list.push(value);
  }

  toggleOccupation(occupation: Occupation): void {
    this.toggleIn(this.selectedOccupations, occupation);
    this.reloadFirstPage();
  }

  toggleStudyPlace(place: string) {
    this.toggleIn(this.selectedStudyPlaces, place);
    this.reloadFirstPage();
  }

  isStudyPlaceSelected(place: string): boolean {
    return this.selectedStudyPlaces.includes(place);
  }

  /** Joined and Last visit take one value: a click on the active value removes it. */
  setJoined(value: MemberJoined): void {
    this.joined = this.joined === value ? null : value;
    this.reloadFirstPage();
  }

  setLastVisit(value: MemberLastVisit): void {
    this.lastVisit = this.lastVisit === value ? null : value;
    this.reloadFirstPage();
  }

  /** The number of active filter choices, shown on the Filters button. */
  get activeFilterCount(): number {
    return (
      this.selectedOccupations.length +
      this.selectedStudyPlaces.length +
      (this.joined ? 1 : 0) +
      (this.lastVisit ? 1 : 0)
    );
  }

  /** One chip per active filter choice. */
  get filterChips(): FilterChip[] {
    const chips: FilterChip[] = [];
    for (const occupation of this.selectedOccupations) {
      chips.push({
        key: `memberList.occupations.${occupation}`,
        remove: () => this.toggleOccupation(occupation),
      });
    }
    for (const place of this.selectedStudyPlaces) {
      chips.push({ key: '', text: place, remove: () => this.toggleStudyPlace(place) });
    }
    const joined = this.joined;
    if (joined) {
      chips.push({
        key: 'memberList.chips.joined',
        params: { value: this.translate.instant(`memberList.joined.${joined}`) },
        remove: () => this.setJoined(joined),
      });
    }
    const lastVisit = this.lastVisit;
    if (lastVisit) {
      chips.push({
        key: 'memberList.chips.lastVisit',
        params: { value: this.translate.instant(`memberList.lastVisit.${lastVisit}`) },
        remove: () => this.setLastVisit(lastVisit),
      });
    }
    return chips;
  }

  private resetFilters(): void {
    this.selectedOccupations = [];
    this.selectedStudyPlaces = [];
    this.studyPlacesSearch = '';
    this.joined = null;
    this.lastVisit = null;
  }

  /** "Clear all" of the Filters panel: the filters only. */
  clearPanelFilters(): void {
    this.resetFilters();
    this.reloadFirstPage();
  }

  /** "Clear filters" of the summary row: the filters and the search. */
  clearFilters() {
    const hadSearch = !!this.searchWord;
    this.resetFilters();
    this.searchWord = '';
    this.currentPage = 1;
    if (hadSearch) this.searchSubject.next('');
    else this.getMemberList();
  }

  // --- Sort ---------------------------------------------------------------------------------

  /** The sort menu selects a choice in its own order. */
  selectSort(choice: MemberSortChoice): void {
    this.sortChoice = choice;
    this.sortReversed = false;
    this.openPanel = null;
    this.reloadFirstPage();
  }

  /** A header selects the choice of its column; a second click reverses the order. */
  sortByColumn(column: MemberSortColumn): void {
    if (this.sortChoice === column) this.sortReversed = !this.sortReversed;
    else {
      this.sortChoice = column;
      this.sortReversed = false;
    }
    this.reloadFirstPage();
  }

  /** `aria-sort` of a header: ascending for the order of the menu, descending when reversed. */
  sortDirectionFor(column: MemberSortColumn): SortDirection {
    if (this.sortChoice !== column) return 'none';
    return this.sortReversed ? 'descending' : 'ascending';
  }

  get sortDirections(): Record<MemberSortColumn, SortDirection> {
    return {
      name: this.sortDirectionFor('name'),
      member: this.sortDirectionFor('member'),
      visit: this.sortDirectionFor('visit'),
    };
  }

  private sortQuery(): { sortBy: MemberSortKey; order: 'asc' | 'desc' } {
    const { sortBy, order } = SORTS[this.sortChoice];
    const reversed = order === 'asc' ? 'desc' : 'asc';
    return { sortBy, order: this.sortReversed ? reversed : order };
  }

  // --- List ---------------------------------------------------------------------------------

  private filterQuery(): MemberFilterQuery {
    return {
      tab: this.tab,
      search: this.searchWord,
      studyPlaces: this.selectedStudyPlaces.join(','),
      occupations: this.selectedOccupations.join(','),
      joined: this.joined,
      lastVisit: this.lastVisit,
    };
  }

  get hasSearchOrFilters(): boolean {
    return !!this.searchWord || this.activeFilterCount > 0;
  }

  /** The message of an empty list. */
  get emptyMessage(): string {
    if (this.hasSearchOrFilters) return 'ux.noMatches';
    return this.tab === 'print' ? 'memberList.emptyPrint' : 'ux.noMembers';
  }

  /** Loads only the current page; the API filters, sorts and counts. */
  getMemberList() {
    this.isLoading = true;
    this.loadError = false;
    this.pageRequests.next({
      offset: (this.currentPage - 1) * this.pageSize,
      limit: this.pageSize,
      ...this.filterQuery(),
      ...this.sortQuery(),
    });
  }

  private showPage({ page: result, counts }: PageLoad) {
    if (counts?.success && counts.data) this.counts = counts.data;
    if (!result?.success || !result.data) {
      this.isLoading = false;
      this.loadError = true;
      return;
    }
    this.totalMembers = result.pagination?.total ?? result.data.length;

    // The page is empty after a delete (or the list shrank): go back one page, within range.
    if (result.data.length === 0 && this.currentPage > 1) {
      this.currentPage = Math.max(1, Math.min(this.currentPage - 1, this.totalPages));
      this.getMemberList();
      return;
    }

    // Restore selections and refresh stored member details for this page.
    result.data.forEach(m => {
      if (m.registrationNumber != null && this.selectedMembers.has(m.registrationNumber)) {
        this.selectedMembers.set(m.registrationNumber, m);
      }
    });
    this.membersChooseList = result.data.map(m => ({
      selected: m.registrationNumber != null && this.selectedMembers.has(m.registrationNumber),
      member: m,
    }));
    this.pageInput = this.currentPage;
    this.isLoading = false;
  }

  onMemberDeleted(registrationNumber?: number) {
    if (registrationNumber != null) this.selectedMembers.delete(registrationNumber);
    this.getMemberList();
  }

  changePage(page: number) {
    this.currentPage = Math.max(1, Math.min(page, this.totalPages));
    this.pageInput = this.currentPage;
    this.getMemberList();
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

  get totalPages(): number {
    return Math.ceil(this.totalMembers / this.pageSize);
  }

  addMember() {
    this.showAddForm = true;
  }

  cancelForm(event: boolean) {
    if (event) this.showAddForm = false;
  }

  closeForm(event: boolean) {
    if (event) {
      this.showAddForm = false;
      this.onMemberDeleted(); // Refresh everything
    }
  }

  showAlert(event: string) {
    this.app.showToast(event);
  }

  search(keyWord: string) {
    this.searchSubject.next(keyWord);
  }

  // --- Selection ----------------------------------------------------------------------------

  /** `false` clears the selection of every page; `true` adds the page on screen. */
  selectAll(select: boolean) {
    if (!select) this.selectedMembers.clear();
    this.setPageSelected(select);
  }

  clearSelection(): void {
    this.selectAll(false);
  }

  setPageSelected(selected: boolean): void {
    this.membersChooseList.forEach(item => {
      this.onMemberSelectionChange({ member: item.member, selected });
    });
  }

  onMemberSelectionChange(event: { member: Member; selected: boolean }) {
    const registrationNumber = event.member.registrationNumber;
    if (registrationNumber == null) return;
    if (event.selected) {
      this.selectedMembers.set(registrationNumber, event.member);
    } else {
      this.selectedMembers.delete(registrationNumber);
    }
    const item = this.membersChooseList.find(
      e => e.member.registrationNumber === event.member.registrationNumber,
    );
    if (item) {
      item.selected = event.selected;
    }
  }

  countMembersChooseList(select: boolean): number {
    return select
      ? this.selectedMembers.size
      : this.membersChooseList.filter(e => !e.selected).length;
  }

  get selectedCount(): number {
    return this.selectedMembers.size;
  }

  /** The selected members whose card can be printed: the complete profiles. */
  get printableMembers(): Member[] {
    return Array.from(this.selectedMembers.values()).filter(isProfileComplete);
  }

  /** The selected members with an incomplete profile: left out of the print. */
  get skippedCount(): number {
    return this.selectedCount - this.printableMembers.length;
  }

  /** Opens the card viewer with the selected members that have a complete profile. */
  printAllSelected() {
    const printable = this.printableMembers;
    if (printable.length === 0) return;

    this.membersClicked = printable;
    this.showCard = true;
  }

  /** The viewer is closed: a print changes the queues, so the list and the counts load again. */
  close(_: boolean) {
    this.showCard = false;
    this.getMemberList();
  }

  open(member: Member) {
    this.membersClicked = [member];
    this.showCard = true;
  }
}
