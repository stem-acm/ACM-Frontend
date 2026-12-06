import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FlexMenusComponent } from './flex-menus.component';
import { unitTestProviders } from '@/testing/unit-test-providers';

describe('FlexMenusComponent', () => {
  let component: FlexMenusComponent;
  let fixture: ComponentFixture<FlexMenusComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FlexMenusComponent],
      providers: unitTestProviders,
    }).compileComponents();

    fixture = TestBed.createComponent(FlexMenusComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('marks only the Checkin link as mobile-only when checkins.create is allowed', () => {
    spyOn(component.auth, 'can').and.returnValue(true);
    fixture.detectChanges();

    const checkinLink = fixture.nativeElement.querySelector(
      'a[href="/checkin"]',
    ) as HTMLAnchorElement | null;
    const membersLink = fixture.nativeElement.querySelector(
      'a[href="/members"]',
    ) as HTMLAnchorElement | null;

    expect(checkinLink).not.toBeNull();
    expect(checkinLink?.classList.contains('acm-nav-mobile-only')).toBeTrue();
    expect(checkinLink?.textContent?.trim()).toBe('nav.checkin');
    expect(membersLink).not.toBeNull();
    expect(membersLink?.classList.contains('acm-nav-mobile-only')).toBeFalse();
  });

  it('omits the Checkin link when checkins.create is denied', () => {
    spyOn(component.auth, 'can').and.callFake(feature => feature !== 'checkins.create');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('a[href="/checkin"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/members"]')).not.toBeNull();
  });
});
