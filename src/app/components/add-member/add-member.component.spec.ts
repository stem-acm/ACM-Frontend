import { ElementRef, NgZone } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AddMemberComponent } from './add-member.component';
import { MemberService } from '@/app/services/member.service';
import { MemberPhotoService } from '@/app/services/member-photo.service';
import { environment } from '@/environments/environment';
import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';

describe('AddMemberComponent', () => {
  let component: AddMemberComponent;
  let fixture: ComponentFixture<AddMemberComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddMemberComponent, TranslateModule.forRoot()],
      providers: [
        {
          provide: MemberService,
          useValue: { addMember: () => of(), updateMember: () => of() },
        },
        {
          provide: MemberPhotoService,
          useValue: { load: (url: string) => of(`blob:${url}`) },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AddMemberComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the stored photo of a member through the photo service', () => {
    component.mode = 'update';
    component.memberToUpdate = { ...component.member, profileImage: 'members/a.png' };
    component.ngOnInit();

    expect(component.photoPreviewUrl).toBe(`blob:${environment.FILE_URL}/members/a.png`);
  });

  it('previews an imported image and allows it to be removed', () => {
    const photo = new File(['photo'], 'member.png', { type: 'image/png' });
    component.onPhotoSelected({
      target: { files: [photo], value: 'member.png' },
    } as unknown as Event);

    expect(component.selectedPhoto).toBe(photo);
    expect(component.photoPreviewUrl.startsWith('blob:')).toBeTrue();

    component.removePhoto();
    expect(component.selectedPhoto).toBeNull();
    expect(component.removeCurrentPhoto).toBeTrue();
  });

  it('rejects unsupported files before upload', () => {
    const file = new File(['bad'], 'member.svg', { type: 'image/svg+xml' });
    component.onPhotoSelected({
      target: { files: [file], value: 'member.svg' },
    } as unknown as Event);

    expect(component.selectedPhoto).toBeNull();
    expect(component.cameraError).toBeTruthy();
  });

  it('releases every camera track when capture is closed', () => {
    const stop = jasmine.createSpy('stop');
    component['cameraStream'] = {
      getTracks: () => [{ stop }],
    } as unknown as MediaStream;
    component.cameraOpen = true;

    component.stopCamera();

    expect(stop).toHaveBeenCalled();
    expect(component.cameraOpen).toBeFalse();
  });

  it('applies a captured photo inside the Angular zone', () => {
    const zone = TestBed.inject(NgZone);
    spyOn(HTMLCanvasElement.prototype, 'getContext').and.returnValue(null);
    spyOn(HTMLCanvasElement.prototype, 'toBlob').and.callFake(callback =>
      zone.runOutsideAngular(() => callback(new Blob(['photo'], { type: 'image/jpeg' }))),
    );
    let closedInZone = false;
    spyOn(component, 'stopCamera').and.callFake(() => {
      closedInZone = NgZone.isInAngularZone();
    });
    component.cameraVideo = new ElementRef({
      videoWidth: 4,
      videoHeight: 4,
    } as unknown as HTMLVideoElement);

    component.capturePhoto();

    expect(component.selectedPhoto).not.toBeNull();
    expect(closedInZone).toBeTrue();
  });

  describe('card print date', () => {
    const control = () =>
      fixture.nativeElement.querySelector('[data-testid="card-printed-control"]') as HTMLElement;
    const buttonOf = (text: string) =>
      Array.from<HTMLButtonElement>(control().querySelectorAll('button')).find(
        button => button.textContent?.trim() === text,
      )!;

    function editMember(cardPrintedAt: string | null) {
      fixture.componentRef.setInput('mode', 'update');
      fixture.componentRef.setInput('memberToUpdate', {
        ...component.member,
        registrationNumber: 5,
        firstName: 'Ada',
        cardPrintedAt,
      });
      fixture.detectChanges();
    }

    it('is hidden in insert mode and for a card that is not printed', () => {
      expect(control()).toBeNull();
      editMember(null);
      expect(control()).toBeNull();
    });

    it('clears the print date on save after "Mark as not printed"', () => {
      const update = spyOn(TestBed.inject(MemberService), 'updateMember').and.returnValue(of());
      editMember('2026-11-30T10:00:00.000Z');
      expect(control().querySelector('[data-testid="card-printed-sign"]')).not.toBeNull();

      buttonOf('cards.markNotPrinted').click();
      fixture.detectChanges();
      expect(control().textContent).toContain('cards.willBeNotPrinted');
      expect(control().querySelector('[data-testid="card-printed-sign"]')).toBeNull();

      component.saveMember();
      expect(update).toHaveBeenCalledOnceWith(jasmine.anything(), null, false, true);
    });

    it('keeps the print date after "Undo"', () => {
      const update = spyOn(TestBed.inject(MemberService), 'updateMember').and.returnValue(of());
      editMember('2026-11-30T10:00:00.000Z');
      buttonOf('cards.markNotPrinted').click();
      fixture.detectChanges();
      buttonOf('cards.keepPrinted').click();
      fixture.detectChanges();
      expect(control().querySelector('[data-testid="card-printed-sign"]')).not.toBeNull();

      component.saveMember();
      expect(update).toHaveBeenCalledOnceWith(jasmine.anything(), null, false, false);
    });
  });
});
