import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AddActivityComponent } from './add-activity.component';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { ActivityService } from '@/app/services/activity.service';
import { NEVER } from 'rxjs';

describe('AddActivityComponent', () => {
  let component: AddActivityComponent;
  let fixture: ComponentFixture<AddActivityComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AddActivityComponent],
      providers: unitTestProviders,
    }).compileComponents();

    fixture = TestBed.createComponent(AddActivityComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
  for (const mode of ['insert', 'update'] as const) {
    it(`accepts 40 characters and rejects 41 before ${mode} submission`, () => {
      component.mode = mode;
      component.activity = {
        name: 'A'.repeat(40),
        description: 'Description',
        isPeriodic: true,
        dayOfWeek: 'tuesday',
        startTime: '09:00',
        endTime: '10:00',
        isActive: true,
      };
      expect(component.checkValidation()).toBeTrue();
      component.activity.name += 'A';
      expect(component.checkValidation()).toBeFalse();
      const insert = spyOn(component, 'insertActivity');
      const update = spyOn(component, 'updateActivity');
      component.saveActivity();
      expect(insert).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
      expect(component.loading).toBeFalse();
      component.activity.name = ' '.repeat(40);
      expect(component.checkValidation()).toBeFalse();
    });
  }

  it('preserves an existing overlength name and associates its visible error with the input', async () => {
    component.mode = 'update';
    component.activityToUpdate = {
      name: 'A'.repeat(41),
      description: 'Description',
      isPeriodic: true,
      dayOfWeek: 'tuesday',
      startTime: '09:00',
      endTime: '10:00',
      isActive: true,
    };
    component.ngOnInit();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#name');
    expect(input.value).toBe('A'.repeat(41));
    expect(input.maxLength).toBe(40);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(
      'activity-name-count activity-name-length-error',
    );
    expect(fixture.nativeElement.querySelector('#activity-name-length-error')).toBeTruthy();
    component.activity.name = 'A'.repeat(40);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#activity-name-length-error')).toBeNull();
    expect(component.checkValidation()).toBeTrue();
  });

  describe('Active toggle (#204)', () => {
    const fill = () =>
      Object.assign(component.activity, {
        name: 'Robotics',
        description: 'Description',
        isPeriodic: true,
        dayOfWeek: 'tuesday',
        startTime: '09:00',
        endTime: '10:00',
      });
    const checkbox = () => fixture.nativeElement.querySelector('#isActive') as HTMLInputElement;

    it('is on by default for a new activity', async () => {
      await fixture.whenStable();
      fixture.detectChanges();
      expect(component.activity.isActive).toBeTrue();
      expect(checkbox().checked).toBeTrue();
    });

    it('creates an inactive activity when it is turned off', () => {
      const add = spyOn(TestBed.inject(ActivityService), 'addActivity').and.returnValue(NEVER);
      fill();
      component.activity.isActive = false;
      component.saveActivity();
      expect(add.calls.mostRecent().args[0].isActive).toBeFalse();
    });

    it('shows and keeps the status of the activity to update', async () => {
      const update = spyOn(TestBed.inject(ActivityService), 'updateActivity').and.returnValue(
        NEVER,
      );
      component.mode = 'update';
      component.activityToUpdate = {
        id: 5,
        name: 'Robotics',
        description: 'Description',
        isPeriodic: true,
        dayOfWeek: 'tuesday',
        startTime: '09:00',
        endTime: '10:00',
        isActive: false,
      };
      component.ngOnInit();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(checkbox().checked).toBeFalse();
      component.saveActivity();
      expect(update.calls.mostRecent().args[0].isActive).toBeFalse();
    });
  });

  describe('accepts visitors (#138)', () => {
    const fill = () =>
      Object.assign(component.activity, {
        name: 'Robotics',
        description: 'Description',
        isPeriodic: true,
        dayOfWeek: 'tuesday',
        startTime: '09:00',
        endTime: '10:00',
      });
    const checkbox = () =>
      fixture.nativeElement.querySelector('#acceptsVisitors') as HTMLInputElement;

    it('is a checkbox under Active, with the classes of Active, off by default', async () => {
      await fixture.whenStable();
      fixture.detectChanges();
      const active = fixture.nativeElement.querySelector('#isActive') as HTMLInputElement;
      expect(checkbox()).not.toBeNull();
      expect(checkbox().className).toBe(active.className);
      expect(
        active.compareDocumentPosition(checkbox()) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(checkbox().getAttribute('aria-describedby')).toBe('acceptsVisitors-hint');
      expect(component.activity.acceptsVisitors).toBeFalse();
      expect(checkbox().checked).toBeFalse();
    });

    it('creates an activity that accepts visitors when it is turned on', () => {
      const add = spyOn(TestBed.inject(ActivityService), 'addActivity').and.returnValue(NEVER);
      fill();
      component.activity.acceptsVisitors = true;
      component.saveActivity();
      expect(add.calls.mostRecent().args[0].acceptsVisitors).toBeTrue();
    });

    it('shows and keeps the value of the activity to update', async () => {
      const update = spyOn(TestBed.inject(ActivityService), 'updateActivity').and.returnValue(
        NEVER,
      );
      component.mode = 'update';
      component.activityToUpdate = {
        id: 5,
        name: 'Robotics',
        description: 'Description',
        isPeriodic: true,
        dayOfWeek: 'tuesday',
        startTime: '09:00',
        endTime: '10:00',
        isActive: true,
        acceptsVisitors: true,
      };
      component.ngOnInit();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(checkbox().checked).toBeTrue();
      component.saveActivity();
      expect(update.calls.mostRecent().args[0].acceptsVisitors).toBeTrue();
    });
  });
});
