import {
  ComponentFixture,
  DeferBlockBehavior,
  DeferBlockState,
  TestBed,
} from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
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

  it('combines selection and name in five columns and reflects partial and complete page selections', () => {
    spyOn(component.auth, 'can').and.returnValue(true);
    showRows([false, false]);
    expect(fixture.nativeElement.querySelectorAll('thead th').length).toBe(5);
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

  it('shows the printed sign only on the rows of printed cards, in the same five columns', () => {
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

    expect(fixture.nativeElement.querySelectorAll('thead th').length).toBe(5);
    const signsIn = (selector: string) =>
      Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll(selector)).map(
        row => row.querySelectorAll('[data-testid="card-printed-sign"]').length,
      );
    // One sign in the mobile record and one in the desktop row of the printed member only.
    expect(signsIn('.acm-mobile-record')).toEqual([1, 0]);
    expect(signsIn('tbody tr')).toEqual([1, 0]);
  });
});
