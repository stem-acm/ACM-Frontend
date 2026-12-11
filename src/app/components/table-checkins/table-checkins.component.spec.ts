import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TableCheckinsComponent } from './table-checkins.component';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { Checkin } from '@/app/interfaces/checkin';

describe('TableCheckinsComponent', () => {
  let component: TableCheckinsComponent;
  let fixture: ComponentFixture<TableCheckinsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TableCheckinsComponent],
      providers: unitTestProviders,
    }).compileComponents();

    fixture = TestBed.createComponent(TableCheckinsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('checkins', []);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('a visitor row (#138)', () => {
    const member: Checkin = {
      id: 1,
      registrationNumber: 1204,
      activityId: 2,
      checkInTime: new Date('2026-12-11T06:48:00Z'),
      Member: {
        registrationNumber: 1204,
        firstName: 'Andry',
        lastName: 'Rakoto',
      } as Checkin['Member'],
      Activity: { id: 2, name: 'Library' } as Checkin['Activity'],
    };
    const visitor: Checkin = {
      id: 2,
      registrationNumber: null,
      visitorBadgeId: 3,
      activityId: 4,
      checkInTime: new Date('2026-12-11T06:42:00Z'),
      Member: null,
      VisitorBadge: { id: 3, label: 'Visitor 03' },
      Activity: { id: 4, name: 'Open day: robotics' } as Checkin['Activity'],
    };
    const element = () => fixture.nativeElement as HTMLElement;

    beforeEach(() => {
      fixture.componentRef.setInput('checkins', [member, visitor]);
      fixture.componentRef.setInput('memberLinks', true);
      fixture.detectChanges();
    });

    it('shows the label, the visitor icon and the Visitor pill, without photo or profile link', () => {
      const [memberRow, visitorRow] = Array.from(
        element().querySelectorAll<HTMLElement>('table tbody tr'),
      );
      expect(memberRow.getAttribute('data-kind')).toBe('member');
      expect(memberRow.querySelector('img')).not.toBeNull();
      expect(memberRow.querySelectorAll('a[href*="/profil/1204"]').length).toBe(2);

      expect(visitorRow.getAttribute('data-kind')).toBe('visitor');
      expect(visitorRow.classList).toContain('acm-visitor-row');
      expect(visitorRow.querySelector('img')).toBeNull();
      expect(visitorRow.querySelector('.acm-visitor-avatar app-visitor-icon')).not.toBeNull();
      expect(visitorRow.querySelector('th')?.textContent).toContain('Visitor 03');
      expect(visitorRow.querySelector('.acm-visitor-pill')?.textContent?.trim()).toBe(
        'visitors.pill',
      );
      expect(visitorRow.querySelector('a')).toBeNull();
      expect(visitorRow.textContent).toContain('Open day: robotics');
    });

    it('shows the same on the phone layout', () => {
      const records = Array.from(element().querySelectorAll<HTMLElement>('.acm-mobile-record'));
      const visitorRecord = records[1];
      expect(visitorRecord.classList).toContain('acm-visitor-record');
      expect(visitorRecord.querySelector('img')).toBeNull();
      expect(visitorRecord.querySelector('strong')?.textContent).toContain('Visitor 03');
      expect(visitorRecord.querySelector('.acm-visitor-pill')).not.toBeNull();
      expect(visitorRecord.querySelector('a')).toBeNull();
      expect(records[0].querySelector('a')).not.toBeNull();
    });
  });
});
