import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { MembersComponent } from './members.component';
import {
  MemberCounts,
  MemberFilterQuery,
  MemberPageQuery,
  MemberService,
} from '@/app/services/member.service';
import { VolunteerService } from '@/app/services/volunteer.service';
import { AppComponent } from '@/app/app.component';
import { Observable, of, Subject, throwError } from 'rxjs';
import { HttpResult } from '@/app/types/httpResult';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, ParamMap } from '@angular/router';
import { Member } from '@/app/interfaces/member';

describe('MembersComponent', () => {
  let component: MembersComponent;
  let fixture: ComponentFixture<MembersComponent>;
  let queryParams: ParamMap = convertToParamMap({});

  const mockMemberService = {
    getMembersPage: (_query: MemberPageQuery): Observable<HttpResult<Member[]>> =>
      of({
        success: true,
        message: '',
        data: [] as Member[],
        pagination: { offset: 0, limit: 100, total: 0, hasMore: false },
      }),
    getStudyPlaces: () => of({ success: true, data: [] }),
    getMemberCounts: (_filters: MemberFilterQuery): Observable<HttpResult<MemberCounts>> =>
      of({ success: true, message: '', data: emptyCounts() }),
  };

  function emptyCounts(): MemberCounts {
    return {
      tabs: { all: 0, print: 0, complete: 0 },
      occupations: { student: 0, unemployed: 0, employee: 0, entrepreneur: 0 },
      studyPlaces: {},
      joined: { month: 0, '3m': 0, year: 0, old: 0 },
      lastVisit: { '30d': 0, inactive90: 0, never: 0 },
    };
  }

  const mockVolunteerService = {
    getAllVolunteers: jasmine
      .createSpy('getAllVolunteers')
      .and.returnValue(of({ success: true, data: [] })),
  };

  const mockAppComponent = {
    showToast: jasmine.createSpy('showToast'),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MembersComponent, TranslateModule.forRoot(), HttpClientTestingModule],
      providers: [
        { provide: MemberService, useValue: mockMemberService },
        { provide: VolunteerService, useValue: mockVolunteerService },
        { provide: AppComponent, useValue: mockAppComponent },
        {
          provide: ActivatedRoute,
          useValue: {
            params: of({}),
            get snapshot() {
              return { queryParamMap: queryParams };
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MembersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('opens the work queue of ?tab= (links of the home page) and ignores an unknown tab', () => {
    const getPage = spyOn(mockMemberService, 'getMembersPage').and.callThrough();
    queryParams = convertToParamMap({ tab: 'complete' });
    const opened = TestBed.createComponent(MembersComponent);
    opened.detectChanges();
    expect(opened.componentInstance.tab).toBe('complete');
    expect(getPage.calls.mostRecent().args[0].tab).toBe('complete');

    queryParams = convertToParamMap({ tab: 'other' });
    const unknown = TestBed.createComponent(MembersComponent);
    unknown.detectChanges();
    expect(unknown.componentInstance.tab).toBe('all');
    queryParams = convertToParamMap({});
  });

  /** A members API that returns only the requested page, like the backend. */
  function pageOf(rows: Member[], query: MemberPageQuery): HttpResult<Member[]> {
    return {
      success: true,
      message: '',
      data: rows.slice(query.offset, query.offset + query.limit),
      pagination: {
        offset: query.offset,
        limit: query.limit,
        total: rows.length,
        hasMore: query.offset + query.limit < rows.length,
      },
    };
  }

  function mockPages(count = 3) {
    const members = Array.from({ length: count }, (_, i) => ({
      registrationNumber: i + 1,
      firstName: `Member ${i + 1}`,
      lastName: 'Test',
      // The eight card fields are filled: the profile is complete and its card can be printed.
      title: 'Mr',
      profileImage: 'members/photo.png',
      address: 'Lot 1',
      joinDate: '2024-05-06',
      phoneNumber: '0341234567',
      birthDate: '2001-02-03',
      birthPlace: 'Mahajanga',
      createdAt: new Date(2026, 0, count - i),
    })) as Member[];
    component.pageSize = 1;
    const getPage = spyOn(mockMemberService, 'getMembersPage').and.callFake(query =>
      of(pageOf(members, query)),
    );
    component.getMemberList();
    return { members, getPage };
  }

  const bar = (): HTMLElement | null =>
    fixture.nativeElement.querySelector('[data-testid="member-selection-bar"]');
  const printButton = (): HTMLButtonElement | null =>
    fixture.nativeElement.querySelector('[data-testid="member-selection-print"]');

  it('shows the selection bar only while members are selected, in place of the header buttons', () => {
    spyOn(component.auth, 'can').and.returnValue(true);
    mockPages();
    fixture.detectChanges();
    expect(bar()).toBeNull();
    component.printAllSelected();
    expect(component.showCard).toBeFalse();

    component.setPageSelected(true);
    fixture.detectChanges();
    expect(bar()?.textContent).toContain('memberList.selection.selected.one');
    expect(printButton()?.disabled).toBeFalse();
    expect(printButton()?.textContent).toContain('memberList.selection.print.one');
    // The header has no bulk button any more.
    const headerButtons = Array.from<HTMLButtonElement>(
      fixture.nativeElement.querySelectorAll('.acm-page > div:first-child button'),
    ).map(button => button.textContent?.trim());
    expect(headerButtons).toEqual(['buttons.newMember']);

    bar()!.querySelector<HTMLButtonElement>('.member-selbar-clear')!.click();
    fixture.detectChanges();
    expect(bar()).toBeNull();
    expect(component.selectedCount).toBe(0);
  });

  it('shows no selection bar without the members.cards permission', () => {
    spyOn(component.auth, 'can').and.returnValue(false);
    mockPages();
    component.setPageSelected(true);
    fixture.detectChanges();
    expect(bar()).toBeNull();
  });

  it('leaves the incomplete profiles out of the print and says how many', () => {
    spyOn(component.auth, 'can').and.returnValue(true);
    const complete = {
      registrationNumber: 1,
      firstName: 'Ada',
      lastName: 'Complete',
      title: 'Miss',
      profileImage: 'members/ada.png',
      address: 'Lot 1',
      joinDate: '2024-05-06',
      phoneNumber: '0341234567',
      birthDate: '2001-02-03',
      birthPlace: 'Mahajanga',
    } as Member;
    const noPhoto = { ...complete, registrationNumber: 2, profileImage: undefined } as Member;
    const blankPhone = { ...complete, registrationNumber: 3, phoneNumber: '  ' } as Member;
    spyOn(mockMemberService, 'getMembersPage').and.callFake(query =>
      of(pageOf([complete, noPhoto, blankPhone], query)),
    );
    component.getMemberList();
    component.setPageSelected(true);
    fixture.detectChanges();

    expect(component.selectedCount).toBe(3);
    expect(component.skippedCount).toBe(2);
    expect(bar()?.textContent).toContain('memberList.selection.selected.other');
    expect(
      fixture.nativeElement.querySelector('[data-testid="member-selection-skipped"]').textContent,
    ).toContain('memberList.selection.skipped.other');
    printButton()!.click();
    expect(component.showCard).toBeTrue();
    expect(component.membersClicked.map(member => member.registrationNumber)).toEqual([1]);
  });

  it('disables Print when every selected profile is incomplete', () => {
    spyOn(component.auth, 'can').and.returnValue(true);
    const incomplete = { registrationNumber: 1, firstName: 'Ada', lastName: 'NoCard' } as Member;
    spyOn(mockMemberService, 'getMembersPage').and.callFake(query =>
      of(pageOf([incomplete], query)),
    );
    component.getMemberList();
    component.setPageSelected(true);
    fixture.detectChanges();

    expect(printButton()?.disabled).toBeTrue();
    component.printAllSelected();
    expect(component.showCard).toBeFalse();
  });

  it('clears only the displayed page with the header checkbox and all pages with Clear', () => {
    mockPages();
    component.setPageSelected(true);
    component.changePage(2);
    component.setPageSelected(true);
    expect(component.countMembersChooseList(true)).toBe(2);
    component.setPageSelected(false);
    expect(component.countMembersChooseList(true)).toBe(1);
    component.changePage(1);
    expect(component.membersChooseList[0].selected).toBeTrue();
    component.changePage(2);
    component.clearSelection();
    expect(component.countMembersChooseList(true)).toBe(0);
    component.changePage(1);
    expect(component.membersChooseList[0].selected).toBeFalse();
  });

  it('keeps selections across three pages and prints every selected member once', () => {
    const { members } = mockPages();
    component.onMemberSelectionChange({ member: members[0], selected: true });
    component.changePage(2);
    component.onMemberSelectionChange({ member: members[1], selected: true });
    component.changePage(3);
    component.onMemberSelectionChange({ member: members[2], selected: true });
    component.changePage(1);

    expect(component.membersChooseList[0].selected).toBeTrue();
    component.onMemberSelectionChange({ member: members[0], selected: true });
    expect(component.countMembersChooseList(true)).toBe(3);
    component.printAllSelected();
    expect(component.membersClicked.map(member => member.registrationNumber)).toEqual([1, 2, 3]);
    expect(component.showCard).toBeTrue();

    component.onMemberSelectionChange({ member: members[0], selected: false });
    component.changePage(2);
    component.printAllSelected();
    expect(component.membersClicked.map(member => member.registrationNumber)).toEqual([2, 3]);
  });

  it('adds the current page with select all and clears selections from every page', () => {
    mockPages();
    component.selectAll(true);
    component.changePage(2);
    expect(component.countMembersChooseList(false)).toBe(1);
    component.selectAll(true);
    expect(component.countMembersChooseList(true)).toBe(2);
    component.selectAll(false);
    expect(component.countMembersChooseList(true)).toBe(0);
    expect(component.membersChooseList[0].selected).toBeFalse();
    component.changePage(1);
    expect(component.membersChooseList[0].selected).toBeFalse();
  });

  it('removes deleted members from the selection used for printing', () => {
    const { members, getPage } = mockPages();
    component.selectAll(true);
    component.changePage(2);
    component.selectAll(true);
    const remaining = members.filter(member => member.registrationNumber !== 1);
    getPage.and.callFake(query => of(pageOf(remaining, query)));
    component.onMemberDeleted(1);
    component.printAllSelected();
    expect(component.membersClicked.map(member => member.registrationNumber)).toEqual([2]);
    expect(component.totalMembers).toBe(2);
  });

  it('requests only the current page with its offset and the total from the API', () => {
    const { getPage } = mockPages(5);
    expect(getPage).toHaveBeenCalledWith(
      jasmine.objectContaining({ offset: 0, limit: 1, sortBy: 'createdAt', order: 'desc' }),
    );
    expect(component.totalMembers).toBe(5);
    expect(component.totalPages).toBe(5);
    component.changePage(4);
    expect(getPage.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ offset: 3, limit: 1 }),
    );
    expect(component.membersChooseList.map(item => item.member.registrationNumber)).toEqual([4]);
  });

  it('sorts newest first by default, then by name ascending and descending, back on page 1', () => {
    const { getPage } = mockPages();
    const lastQuery = () => getPage.calls.mostRecent().args[0];
    expect(lastQuery()).toEqual(jasmine.objectContaining({ sortBy: 'createdAt', order: 'desc' }));
    expect(component.sortDirectionFor('name')).toBe('none');

    component.changePage(3);
    component.sortByColumn('name');
    expect(component.currentPage).toBe(1);
    expect(component.sortDirectionFor('name')).toBe('ascending');
    expect(lastQuery()).toEqual(
      jasmine.objectContaining({ offset: 0, sortBy: 'name', order: 'asc' }),
    );

    component.changePage(2);
    component.sortByColumn('name');
    expect(component.currentPage).toBe(1);
    expect(component.sortDirectionFor('name')).toBe('descending');
    expect(lastQuery()).toEqual(
      jasmine.objectContaining({ offset: 0, sortBy: 'name', order: 'desc' }),
    );
  });

  it('the sort menu has four choices and each one sends its API sort', () => {
    const { getPage } = mockPages();
    const lastQuery = () => getPage.calls.mostRecent().args[0];
    expect(component.sortChoices).toEqual(['newest', 'name', 'member', 'visit']);
    const expected: Record<string, Partial<MemberPageQuery>> = {
      newest: { sortBy: 'createdAt', order: 'desc' },
      name: { sortBy: 'name', order: 'asc' },
      member: { sortBy: 'joinDate', order: 'asc' },
      visit: { sortBy: 'lastVisit', order: 'desc' },
    };
    for (const choice of component.sortChoices) {
      component.changePage(2);
      component.openPanel = 'sort';
      component.selectSort(choice);
      expect(lastQuery()).toEqual(jasmine.objectContaining({ offset: 0, ...expected[choice] }));
      expect(component.openPanel).toBeNull();
      expect(component.sortReversed).toBeFalse();
    }
  });

  it('the headers Member for and Last visit select the menu choice, then reverse it', () => {
    const { getPage } = mockPages();
    const lastQuery = () => getPage.calls.mostRecent().args[0];

    component.sortByColumn('member');
    expect(component.sortChoice).toBe('member');
    expect(lastQuery()).toEqual(jasmine.objectContaining({ sortBy: 'joinDate', order: 'asc' }));
    expect(component.sortDirections).toEqual({
      name: 'none',
      member: 'ascending',
      visit: 'none',
    });
    component.sortByColumn('member');
    expect(lastQuery()).toEqual(jasmine.objectContaining({ sortBy: 'joinDate', order: 'desc' }));
    expect(component.sortDirectionFor('member')).toBe('descending');

    component.sortByColumn('visit');
    expect(component.sortChoice).toBe('visit');
    expect(lastQuery()).toEqual(jasmine.objectContaining({ sortBy: 'lastVisit', order: 'desc' }));
    expect(component.sortDirectionFor('visit')).toBe('ascending');
    component.sortByColumn('visit');
    expect(lastQuery()).toEqual(jasmine.objectContaining({ sortBy: 'lastVisit', order: 'asc' }));
    expect(component.sortDirectionFor('visit')).toBe('descending');

    // The menu puts a reversed choice back in its own order.
    component.selectSort('visit');
    expect(lastQuery()).toEqual(jasmine.objectContaining({ sortBy: 'lastVisit', order: 'desc' }));
  });

  it('resets to page 1 when the study place filter changes', () => {
    const { getPage } = mockPages();
    component.changePage(3);
    component.toggleStudyPlace('ENI');
    expect(component.currentPage).toBe(1);
    expect(getPage.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ offset: 0, studyPlaces: 'ENI' }),
    );
  });

  // --- tabs ----------------------------------------------------------------------------------

  const tabButtons = () =>
    Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('[role="tab"]'));

  it('shows three tabs with their counts, and Cards to print only with members.cards', () => {
    const can = spyOn(component.auth, 'can').and.returnValue(true);
    spyOn(mockMemberService, 'getMemberCounts').and.returnValue(
      of({
        success: true,
        message: '',
        data: { ...emptyCounts(), tabs: { all: 12, print: 5, complete: 3 } },
      }),
    );
    component.getMemberList();
    fixture.detectChanges();
    expect(tabButtons().map(tab => tab.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'memberList.tabs.all 12',
      'memberList.tabs.print 5',
      'memberList.tabs.complete 3',
    ]);
    expect(tabButtons().map(tab => tab.getAttribute('aria-selected'))).toEqual([
      'true',
      'false',
      'false',
    ]);

    can.and.callFake(feature => feature !== 'members.cards');
    fixture.detectChanges();
    expect(tabButtons().map(tab => tab.dataset['tab'])).toEqual(['all', 'complete']);
  });

  it('a tab change keeps the search and the filters, clears the selection and goes to page 1', () => {
    spyOn(component.auth, 'can').and.returnValue(true);
    const { getPage } = mockPages();
    const getCounts = spyOn(mockMemberService, 'getMemberCounts').and.callThrough();
    component.searchWord = 'ada';
    component.toggleOccupation('student');
    component.setLastVisit('never');
    component.changePage(2);
    component.setPageSelected(true);
    expect(component.selectedCount).toBe(1);
    fixture.detectChanges();

    tabButtons()[1].click();

    expect(component.tab).toBe('print');
    expect(component.currentPage).toBe(1);
    expect(component.selectedCount).toBe(0);
    const filters = { tab: 'print', search: 'ada', occupations: 'student', lastVisit: 'never' };
    expect(getPage.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ offset: 0, ...filters }),
    );
    // The counts are loaded with the list, with the same tab, search and filters.
    expect(getCounts.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining(filters));
    expect(getCounts.calls.count()).toBe(getPage.calls.count() - 1);
  });

  it('keeps the list when the counts request fails', () => {
    const { getPage } = mockPages();
    spyOn(mockMemberService, 'getMemberCounts').and.returnValue(
      throwError(() => new Error('offline')),
    );
    component.getMemberList();
    expect(getPage).toHaveBeenCalled();
    expect(component.loadError).toBeFalse();
    expect(component.membersChooseList.length).toBe(1);
  });

  // --- filters -------------------------------------------------------------------------------

  it('sends each filter group to the API: several occupations and places, one joined, one last visit', () => {
    const { getPage } = mockPages();
    const lastQuery = () => getPage.calls.mostRecent().args[0];
    component.toggleOccupation('student');
    component.toggleOccupation('employee');
    component.toggleStudyPlace('ENI');
    component.toggleStudyPlace('ISPM');
    component.setJoined('month');
    component.setJoined('year');
    component.setLastVisit('30d');
    expect(lastQuery()).toEqual(
      jasmine.objectContaining({
        occupations: 'student,employee',
        studyPlaces: 'ENI,ISPM',
        joined: 'year',
        lastVisit: '30d',
      }),
    );
    expect(component.activeFilterCount).toBe(6);

    // A second click on the active single choice removes it.
    component.setJoined('year');
    component.toggleOccupation('student');
    expect(lastQuery()).toEqual(
      jasmine.objectContaining({ occupations: 'employee', joined: null, lastVisit: '30d' }),
    );
    expect(component.activeFilterCount).toBe(4);
  });

  it('shows the panel with four groups, the option counts and the footer', () => {
    spyOn(component.auth, 'can').and.returnValue(true);
    component.studyPlaces = ['ENI', 'ISPM'];
    spyOn(mockMemberService, 'getMemberCounts').and.returnValue(
      of({
        success: true,
        message: '',
        data: {
          tabs: { all: 9, print: 4, complete: 2 },
          occupations: { student: 5, unemployed: 0, employee: 3, entrepreneur: 1 },
          studyPlaces: { ENI: 6 },
          joined: { month: 1, '3m': 2, year: 3, old: 4 },
          lastVisit: { '30d': 7, inactive90: 8, never: 9 },
        },
      }),
    );
    mockPages(9);
    fixture.detectChanges();
    const filtersButton = fixture.nativeElement.querySelector(
      '[data-testid="member-filters-button"]',
    ) as HTMLButtonElement;
    expect(fixture.nativeElement.querySelector('[data-testid="member-filters-count"]')).toBeNull();
    filtersButton.click();
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector(
      '[data-testid="member-filters-panel"]',
    ) as HTMLElement;
    const texts = (selector: string) =>
      Array.from<HTMLElement>(panel.querySelectorAll(selector)).map(element =>
        element.textContent?.replace(/\s+/g, ' ').trim(),
      );
    expect(texts('.member-group-title')).toEqual([
      'memberList.groups.occupations',
      'memberList.groups.studyPlaces',
      'memberList.groups.joined',
      'memberList.groups.lastVisit',
    ]);
    expect(texts('[data-group="occupations"] .member-opt')).toEqual([
      'memberList.occupations.student 5',
      'memberList.occupations.unemployed 0',
      'memberList.occupations.employee 3',
      'memberList.occupations.entrepreneur 1',
    ]);
    // A place that the counts do not give shows 0.
    expect(texts('[data-group="studyPlaces"] label .uppercase')).toEqual(['ENI', 'ISPM']);
    expect(texts('[data-group="studyPlaces"] .member-place-count')).toEqual(['6', '0']);
    expect(texts('[data-group="joined"] .member-opt')).toEqual([
      'memberList.joined.month 1',
      'memberList.joined.3m 2',
      'memberList.joined.year 3',
      'memberList.joined.old 4',
    ]);
    expect(texts('[data-group="lastVisit"] .member-opt')).toEqual([
      'memberList.lastVisit.30d 7',
      'memberList.lastVisit.inactive90 8',
      'memberList.lastVisit.never 9',
    ]);
    expect(texts('.member-sheet-foot button')).toEqual([
      'memberList.clearAll',
      'memberList.show.other',
    ]);

    // A click in the panel keeps it open and applies the filter at once.
    panel.querySelector<HTMLButtonElement>('[data-group="joined"] .member-opt')!.click();
    fixture.detectChanges();
    expect(component.openPanel).toBe('filters');
    expect(component.joined).toBe('month');
    expect(
      fixture.nativeElement.querySelector('[data-testid="member-filters-count"]').textContent,
    ).toContain('1');
    fixture.nativeElement
      .querySelector('[data-testid="member-filters-show"]')
      .dispatchEvent(new Event('click', { bubbles: true }));
    fixture.detectChanges();
    expect(component.openPanel).toBeNull();
  });

  it('closes the open panel on a click outside and on Escape', () => {
    component.openPanel = 'filters';
    document.body.click();
    expect(component.openPanel).toBeNull();
    component.openPanel = 'sort';
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(component.openPanel).toBeNull();
  });

  it('shows the result count, one chip per active choice and Clear filters, which also clears the search', () => {
    const { getPage } = mockPages();
    component.toggleOccupation('student');
    component.toggleStudyPlace('ENI');
    component.setJoined('3m');
    component.setLastVisit('inactive90');
    fixture.detectChanges();
    const summary = fixture.nativeElement.querySelector('.acm-filter-summary') as HTMLElement;
    const chips = () =>
      Array.from<HTMLElement>(summary.querySelectorAll('[data-testid="member-filter-chip"]')).map(
        chip => chip.textContent?.replace(/\s+/g, ' ').trim(),
      );
    expect(summary.querySelector('span')?.textContent).toContain('ux.results');
    expect(chips()).toEqual([
      'memberList.occupations.student ×',
      'ENI ×',
      'memberList.chips.joined ×',
      'memberList.chips.lastVisit ×',
    ]);

    // A chip removes its own choice only.
    summary.querySelectorAll<HTMLButtonElement>('[data-testid="member-filter-chip"]')[2].click();
    fixture.detectChanges();
    expect(component.joined).toBeNull();
    expect(chips().length).toBe(3);

    component.clearFilters();
    fixture.detectChanges();
    expect(chips()).toEqual([]);
    expect(component.activeFilterCount).toBe(0);
    expect(getPage.calls.mostRecent().args[0]).toEqual(
      jasmine.objectContaining({ occupations: '', studyPlaces: '', joined: null, lastVisit: null }),
    );

    // With a search, it clears the search too (the list reloads after the search debounce).
    component.searchWord = 'ada';
    component.toggleOccupation('student');
    component.clearFilters();
    expect(component.searchWord).toBe('');
    expect(component.activeFilterCount).toBe(0);
    expect(component.hasSearchOrFilters).toBeFalse();
  });

  it('Clear all of the panel clears the filters and keeps the search', () => {
    mockPages();
    component.searchWord = 'ada';
    component.toggleOccupation('student');
    component.setLastVisit('never');
    component.clearPanelFilters();
    expect(component.activeFilterCount).toBe(0);
    expect(component.searchWord).toBe('ada');
  });

  // --- hint row and empty states ---------------------------------------------------

  const hint = (): HTMLElement | null =>
    fixture.nativeElement.querySelector('[data-testid="member-hint"]');

  it('shows the hint of each queue and none in All members', () => {
    spyOn(component.auth, 'can').and.returnValue(true);
    mockPages();
    fixture.detectChanges();
    expect(hint()).toBeNull();

    component.selectTab('print');
    fixture.detectChanges();
    expect(hint()?.textContent).toContain('memberList.hint.print.other');
    // R6: no control selects members on other pages.
    expect(hint()?.querySelector('button')).toBeNull();

    component.selectTab('complete');
    fixture.detectChanges();
    expect(hint()?.textContent).toContain('memberList.hint.complete');
    expect(hint()?.querySelector('button')).toBeNull();
  });

  it('chooses the empty message: printed queue, search or filters, no member', () => {
    expect(component.emptyMessage).toBe('ux.noMembers');
    component.tab = 'print';
    expect(component.emptyMessage).toBe('memberList.emptyPrint');
    component.joined = 'month';
    expect(component.emptyMessage).toBe('ux.noMatches');
    component.joined = null;
    component.searchWord = 'ada';
    expect(component.emptyMessage).toBe('ux.noMatches');
    component.searchWord = '';
    component.tab = 'complete';
    expect(component.emptyMessage).toBe('ux.noMembers');

    component.tab = 'print';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.acm-list-state').textContent).toContain(
      'memberList.emptyPrint',
    );
  });

  it('loads the list and the counts again when the card viewer closes', () => {
    const { getPage } = mockPages();
    const getCounts = spyOn(mockMemberService, 'getMemberCounts').and.callThrough();
    const before = getPage.calls.count();
    component.showCard = true;
    component.close(true);
    expect(component.showCard).toBeFalse();
    expect(getPage.calls.count()).toBe(before + 1);
    expect(getCounts).toHaveBeenCalledTimes(1);
  });

  it('loads the previous page after deleting the last row of the last page', () => {
    const { members, getPage } = mockPages();
    component.changePage(3);
    expect(component.membersChooseList[0].member.registrationNumber).toBe(3);
    const remaining = members.slice(0, 2);
    getPage.and.callFake(query => of(pageOf(remaining, query)));

    component.onMemberDeleted(3);

    expect(component.currentPage).toBe(2);
    expect(component.totalPages).toBe(2);
    expect(getPage.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ offset: 1 }));
    expect(component.membersChooseList.map(item => item.member.registrationNumber)).toEqual([2]);
    expect(component.pageInput).toBe(2);
    expect(component.isLoading).toBeFalse();
  });

  it('ignores the response of an older request that arrives after a newer one', () => {
    const responses: Subject<HttpResult<Member[]>>[] = [];
    spyOn(mockMemberService, 'getMembersPage').and.callFake(() => {
      const response = new Subject<HttpResult<Member[]>>();
      responses.push(response);
      return response;
    });
    const row = (registrationNumber: number) =>
      ({ registrationNumber, firstName: `M${registrationNumber}`, lastName: 'T' }) as Member;
    const result = (data: Member[], total: number): HttpResult<Member[]> => ({
      success: true,
      message: '',
      data,
      pagination: { offset: 0, limit: 100, total, hasMore: false },
    });

    component.getMemberList();
    component.sortByColumn('name');
    expect(responses.length).toBe(2);

    // An HTTP response emits once, then completes.
    responses[1].next(result([row(2)], 1));
    responses[1].complete();
    responses[0].next(result([row(1)], 9));
    responses[0].complete();

    expect(component.membersChooseList.map(item => item.member.registrationNumber)).toEqual([2]);
    expect(component.totalMembers).toBe(1);
  });

  it('does not request volunteers', () => {
    expect(mockVolunteerService.getAllVolunteers).not.toHaveBeenCalled();
  });

  it('shows an empty state when there are no members', () => {
    expect(fixture.nativeElement.querySelector('.acm-list-state')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.acm-list-state').textContent).toContain(
      'ux.noMembers',
    );
  });

  it('offers retry after the member list fails to load', () => {
    const getMembers = spyOn(mockMemberService, 'getMembersPage').and.returnValue(
      throwError(() => new Error('offline')),
    );
    component.getMemberList();
    fixture.detectChanges();

    expect(component.loadError).toBeTrue();
    expect(fixture.nativeElement.querySelector('.acm-list-state').textContent).toContain(
      'ux.loadError',
    );

    getMembers.and.returnValue(
      of({
        success: true,
        message: '',
        data: [],
        pagination: { offset: 0, limit: 100, total: 0, hasMore: false },
      }),
    );
    fixture.nativeElement.querySelector('.acm-list-state button').click();
    fixture.detectChanges();

    expect(component.loadError).toBeFalse();
    expect(fixture.nativeElement.querySelector('.acm-list-state').textContent).toContain(
      'ux.noMembers',
    );
  });
});
