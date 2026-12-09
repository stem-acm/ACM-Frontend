import {
  ComponentFixture,
  DeferBlockBehavior,
  DeferBlockState,
  TestBed,
} from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { TableMembersComponent } from './table-members.component';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { Member } from '@/app/interfaces/member';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { MemberPhotoService } from '@/app/services/member-photo.service';
import { environment } from '@/environments/environment';

describe('TableMembersComponent', () => {
  let component: TableMembersComponent;
  let fixture: ComponentFixture<TableMembersComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TableMembersComponent, TranslateModule.forRoot()],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        ...unitTestProviders,
        {
          provide: ActivatedRoute,
          useValue: {
            params: of({}),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TableMembersComponent);
    component = fixture.componentInstance;
    component.data = []; // Initialize required input
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
  function showRows(selected: boolean[]) {
    fixture.componentRef.setInput(
      'data',
      selected.map((value, index) => ({
        selected: value,
        member: {
          registrationNumber: index + 1,
          firstName: 'Member',
          lastName: String(index + 1),
        } as Member,
      })),
    );
    fixture.detectChanges();
  }

  const header = () =>
    fixture.nativeElement.querySelector('thead input[type="checkbox"]') as HTMLInputElement;

  it('combines selection and name in six columns and reflects partial and complete page selections', () => {
    spyOn(component.auth, 'can').and.returnValue(true);
    showRows([false, false]);
    expect(fixture.nativeElement.querySelectorAll('thead th').length).toBe(6);
    expect(header().checked).toBeFalse();
    expect(header().indeterminate).toBeFalse();
    showRows([true, false]);
    expect(header().checked).toBeFalse();
    expect(header().indeterminate).toBeTrue();
    showRows([true, true]);
    expect(header().checked).toBeTrue();
    expect(header().indeterminate).toBeFalse();
  });

  it('emits page selection independently of name sorting', () => {
    spyOn(component.auth, 'can').and.returnValue(true);
    showRows([false, false]);
    const selection = spyOn(component.pageSelectionChange, 'emit');
    const sorting = spyOn(component.sortChange, 'emit');
    header().click();
    expect(selection).toHaveBeenCalledOnceWith(true);
    expect(sorting).not.toHaveBeenCalled();
  });

  it('does not expose selection controls without card permissions', () => {
    spyOn(component.auth, 'can').and.returnValue(false);
    showRows([false]);
    expect(fixture.nativeElement.querySelectorAll('input[type="checkbox"]').length).toBe(0);
  });

  it('shows the default avatar and loads no photo until a row reaches the viewport', async () => {
    const load = spyOn(TestBed.inject(MemberPhotoService), 'load').and.returnValue(
      of('blob:photo-1'),
    );
    fixture.componentRef.setInput('data', [
      {
        selected: false,
        member: {
          registrationNumber: 1,
          firstName: 'Ada',
          lastName: 'Lovelace',
          profileImage: 'members/ada.png',
        } as Member,
      },
    ]);
    fixture.detectChanges();

    // One avatar in the mobile layout, one in the desktop table.
    const avatars = () =>
      Array.from<HTMLImageElement>(fixture.nativeElement.querySelectorAll('img')).map(img =>
        img.getAttribute('src'),
      );
    const deferBlocks = await fixture.getDeferBlocks();
    expect(deferBlocks.length).toBe(2);
    expect(avatars()).toEqual([component.userImg, component.userImg]);
    expect(load).not.toHaveBeenCalled();

    await deferBlocks[1].render(DeferBlockState.Complete);
    fixture.detectChanges();

    expect(load).toHaveBeenCalledOnceWith(`${environment.FILE_URL}/members/ada.png`);
    expect(avatars()).toEqual([component.userImg, 'blob:photo-1']);
  });

  it('shows the printed sign only on the rows of printed cards, in the same six columns', () => {
    spyOn(component.auth, 'can').and.returnValue(true);
    fixture.componentRef.setInput('data', [
      {
        selected: false,
        member: {
          registrationNumber: 1,
          firstName: 'Ada',
          lastName: 'Printed',
          cardPrintedAt: '2026-11-30T10:00:00.000Z',
        } as Member,
      },
      {
        selected: false,
        member: { registrationNumber: 2, firstName: 'Bob', lastName: 'NotPrinted' } as Member,
      },
    ]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('thead th').length).toBe(6);
    const signsIn = (selector: string) =>
      Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll(selector)).map(
        row => row.querySelectorAll('[data-testid="card-printed-sign"]').length,
      );
    // One sign in the mobile record and one in the desktop row of the printed member only.
    expect(signsIn('.acm-mobile-record')).toEqual([1, 0]);
    expect(signsIn('tbody tr')).toEqual([1, 0]);
  });

  const headers = () => Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('thead th'));

  it('has the columns Name, Occupation, Place, Member for, Last visit and Action', () => {
    showRows([false]);
    expect(headers().map(th => th.textContent?.replace(/[↑↓↕]/g, '').trim())).toEqual([
      'table.columns.name',
      'table.columns.occupation',
      'table.columns.placeOfWorkStudy',
      'table.columns.memberFor',
      'table.columns.lastVisit',
      'table.columns.action',
    ]);
  });

  it('sorts from the headers Name, Member for and Last visit and keeps aria-sort', () => {
    showRows([false]);
    const sorting = spyOn(component.sortChange, 'emit');
    for (const [index, column] of [
      [0, 'name'],
      [3, 'member'],
      [4, 'visit'],
    ] as const) {
      headers()[index].querySelector('button')!.click();
      expect(sorting.calls.mostRecent().args[0]).toBe(column);
    }
    expect(headers().map(th => th.getAttribute('aria-sort'))).toEqual([
      'none',
      null,
      null,
      'none',
      'none',
      null,
    ]);

    fixture.componentRef.setInput('sortDirections', {
      name: 'none',
      member: 'descending',
      visit: 'ascending',
    });
    fixture.detectChanges();
    expect(headers()[3].getAttribute('aria-sort')).toBe('descending');
    expect(headers()[3].textContent).toContain('↓');
    expect(headers()[4].getAttribute('aria-sort')).toBe('ascending');
    expect(headers()[4].textContent).toContain('↑');
  });

  function showMembers(members: Partial<Member>[]) {
    fixture.componentRef.setInput(
      'data',
      members.map((member, index) => ({
        selected: false,
        member: { registrationNumber: index + 1, firstName: 'Ada', lastName: 'Row', ...member },
      })),
    );
    fixture.detectChanges();
  }

  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const visitCells = (selector: string) =>
    Array.from<HTMLElement>(
      fixture.nativeElement.querySelectorAll(`${selector} [data-testid="member-last-visit"]`),
    );

  it('shows the last visit as a relative date, Never when null, and a warning after 90 days', () => {
    showMembers([
      { lastVisit: daysAgo(0) },
      { lastVisit: daysAgo(1) },
      { lastVisit: daysAgo(12) },
      { lastVisit: daysAgo(45) },
      { lastVisit: daysAgo(90) },
      { lastVisit: daysAgo(91) },
      { lastVisit: null },
      {},
    ]);
    const expected = [
      'memberList.visit.today',
      'memberList.visit.yesterday',
      'memberList.visit.days',
      'memberList.visit.months.one',
      'memberList.visit.months.other',
      'memberList.visit.months.other',
      'memberList.visit.never',
      'memberList.visit.never',
    ];
    const warnings = [false, false, false, false, false, true, false, false];
    // The desktop table and the mobile records show the same values.
    for (const selector of ['tbody', '.acm-mobile-records']) {
      const cells = visitCells(selector);
      expect(cells.map(cell => cell.textContent?.trim())).toEqual(expected);
      expect(cells.map(cell => !!cell.querySelector('.member-visit-warning'))).toEqual(warnings);
    }
  });

  it('gives the number of days and months of the last visit to the translation', () => {
    const translate = TestBed.inject(TranslateService);
    const instant = spyOn(translate, 'instant').and.callThrough();
    component.lastVisitText(daysAgo(12));
    expect(instant).toHaveBeenCalledWith('memberList.visit.days', { count: 12 });
    component.lastVisitText(daysAgo(200));
    expect(instant).toHaveBeenCalledWith('memberList.visit.months.other', { count: 6 });
  });

  const pills = (selector: string) =>
    Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll(selector)).map(row =>
      Array.from<HTMLElement>(row.querySelectorAll('[data-testid="member-missing"]')).map(
        pill => pill.textContent?.trim() ?? '',
      ),
    );
  const actions = () =>
    Array.from<HTMLAnchorElement>(fixture.nativeElement.querySelectorAll('tbody a')).map(a => ({
      text: a.textContent?.trim(),
      href: a.getAttribute('href'),
    }));

  it('shows one pill per missing card field and "Complete profile" only in the To complete tab', () => {
    const complete = {
      title: 'Mr',
      profileImage: 'members/a.png',
      address: 'Lot 1',
      joinDate: '2024-05-06',
      phoneNumber: '0341234567',
      birthDate: '2001-02-03',
      birthPlace: 'Mahajanga',
    };
    const rows: Partial<Member>[] = [
      complete,
      { ...complete, profileImage: undefined },
      {
        ...complete,
        firstName: ' ',
        lastName: null,
        title: '',
        address: '  ',
        birthDate: undefined,
      },
    ];
    showMembers(rows);
    // All members and Cards to print: no pill, the action of today.
    expect(pills('tbody tr')).toEqual([[], [], []]);
    expect(actions()[0]).toEqual({ text: 'table.viewProfil', href: '/profil/1' });

    fixture.componentRef.setInput('showMissing', true);
    fixture.detectChanges();
    // One pill per field: the translate mock prints the key of the label.
    expect(pills('tbody tr').map(row => row.length)).toEqual([0, 1, 5]);
    expect(pills('.acm-mobile-record').map(row => row.length)).toEqual([0, 1, 5]);
    const shown = component.data.map(item => item.member);
    expect(component.missingFields(shown[1])).toEqual(['photo']);
    expect(component.missingFields(shown[2])).toEqual([
      'title',
      'firstName',
      'lastName',
      'birthDate',
      'address',
    ]);
    // Same profile route as "View profil".
    expect(actions().map(action => action.text)).toEqual(
      Array(3).fill('memberList.completeProfile'),
    );
    expect(actions()[1].href).toBe('/profil/2');
  });
});
