import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MemberBadgeRectoComponent } from './member-badge-recto.component';
import { Member } from '@/app/interfaces/member';
import { MemberPhotoService } from '@/app/services/member-photo.service';
import { of } from 'rxjs';

describe('MemberBadgeRectoComponent', () => {
  let component: MemberBadgeRectoComponent;
  let fixture: ComponentFixture<MemberBadgeRectoComponent>;
  const defaultUrl = '/uploads/user.png';
  const photoUrl = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const loadPhoto = jasmine.createSpy('load');

  beforeEach(async () => {
    loadPhoto.and.returnValue(of(photoUrl));
    await TestBed.configureTestingModule({
      imports: [MemberBadgeRectoComponent],
      providers: [{ provide: MemberPhotoService, useValue: { defaultUrl, load: loadPhoto } }],
    }).compileComponents();

    fixture = TestBed.createComponent(MemberBadgeRectoComponent);
    component = fixture.componentInstance;
    component.member = {
      firstName: 'Test',
      lastName: 'Member',
      birthPlace: 'Mahajanga',
      address: 'Short',
    } as Member;
    component.checkData = { stamp: false, signature: false };
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('replaces Photo 4x4 with the loaded member photo', () => {
    expect(fixture.nativeElement.textContent).toContain('4x4');

    fixture.componentRef.setInput('member', { ...component.member, profileImage: 'member.jpg' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('img')?.src).toBe(photoUrl);
    expect(fixture.nativeElement.textContent).not.toContain('4x4');
  });

  it('keeps Photo 4x4 when the member photo cannot be retrieved', () => {
    loadPhoto.and.returnValue(of(defaultUrl));
    fixture.componentRef.setInput('member', { ...component.member, profileImage: 'missing.jpg' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('4x4');
  });

  it('shrinks long addresses to one line and restores the normal size for short addresses', async () => {
    const text = fixture.nativeElement.querySelector('.badge-address-text') as HTMLElement;
    const container = text.parentElement!;
    container.style.width = '160px';
    container.style.flex = 'none';
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(resolve));
    const normalSize = parseFloat(getComputedStyle(text).fontSize);
    const originalHeight = container.getBoundingClientRect().height;

    component.member = {
      ...component.member,
      address: 'A very long physical address in Mahajanga '.repeat(8),
    };
    component.ngOnChanges();
    fixture.detectChanges();
    await Promise.resolve();
    expect(parseFloat(getComputedStyle(text).fontSize)).toBeLessThan(normalSize);
    expect(text.getBoundingClientRect().width).toBeLessThanOrEqual(container.clientWidth - 8);
    expect(container.getBoundingClientRect().height).toBe(originalHeight);
    expect(text.textContent?.trim()).toBe(component.member.address.trim());

    component.member = { ...component.member, address: 'Short' };
    component.ngOnChanges();
    fixture.detectChanges();
    await Promise.resolve();
    expect(parseFloat(getComputedStyle(text).fontSize)).toBe(normalSize);
  });
});
