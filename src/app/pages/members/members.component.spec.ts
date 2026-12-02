import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { MembersComponent } from './members.component';
import { MemberPageQuery, MemberService } from '@/app/services/member.service';
import { VolunteerService } from '@/app/services/volunteer.service';
import { AppComponent } from '@/app/app.component';
import { Observable, of, Subject, throwError } from 'rxjs';
import { HttpResult } from '@/app/types/httpResult';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';
import { Member } from '@/app/interfaces/member';

describe('MembersComponent', () => {
  let component: MembersComponent;
  let fixture: ComponentFixture<MembersComponent>;

  const mockMemberService = {
    getMembersPage: (_query: MemberPageQuery): Observable<HttpResult<Member[]>> =>
      of({
        success: true,
        message: '',
        data: [] as Member[],
        pagination: { offset: 0, limit: 100, total: 0, hasMore: false },
      }),
    getStudyPlaces: () => of({ success: true, data: [] }),
  };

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
      createdAt: new Date(2026, 0, count - i),
    })) as Member[];
    component.pageSize = 1;
    const getPage = spyOn(mockMemberService, 'getMembersPage').and.callFake(query =>
      of(pageOf(members, query)),
    );
    component.getMemberList();
    return { members, getPage };
  }

  it('shows bulk actions only while members are selected and keeps the viewer closed without a selection', () => {
    spyOn(component.auth, 'can').and.returnValue(true);
    mockPages();
    fixture.detectChanges();
    const action = (key: string): HTMLButtonElement | undefined =>
      Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button')).find(button =>
        button.textContent?.includes(key),
      );
    expect(action('cards.printCards')).toBeUndefined();
    expect(action('cards.unselectAll')).toBeUndefined();
    expect(action('cards.selectAll')).toBeUndefined();
    component.printAllSelected();
    expect(component.showCard).toBeFalse();

    component.setPageSelected(true);
    fixture.detectChanges();
    expect(action('cards.printCards')?.disabled).toBeFalse();
    expect(action('cards.printCards')?.textContent).toContain('(1)');
    expect(action('cards.unselectAll')?.textContent).toContain('(1)');
    action('cards.unselectAll')!.click();
    fixture.detectChanges();
    expect(action('cards.printCards')).toBeUndefined();
    expect(action('cards.unselectAll')).toBeUndefined();
  });

  it('clears only the displayed page with the header checkbox and all pages with Unselect all', () => {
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
    component.selectAll(false);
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

    component.changePage(3);
    component.sortByName();
    expect(component.currentPage).toBe(1);
    expect(lastQuery()).toEqual(
      jasmine.objectContaining({ offset: 0, sortBy: 'name', order: 'asc' }),
    );

    component.changePage(2);
    component.sortByName();
    expect(component.currentPage).toBe(1);
    expect(lastQuery()).toEqual(
      jasmine.objectContaining({ offset: 0, sortBy: 'name', order: 'desc' }),
    );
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
    component.sortByName();
    expect(responses.length).toBe(2);

    responses[1].next(result([row(2)], 1));
    responses[0].next(result([row(1)], 9));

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
