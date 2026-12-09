import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ScannerComponent } from './scanner.component';

interface FakeTrack {
  label: string;
  settings: MediaTrackSettings;
}

function device(deviceId: string, label: string): MediaDeviceInfo {
  return {
    deviceId,
    label,
    kind: 'videoinput',
    groupId: '',
    toJSON: () => ({}),
  } as MediaDeviceInfo;
}

/** Puts a stream on the video element, as ZXing does once the camera is open. */
function attachTrack(video: HTMLVideoElement, track: FakeTrack) {
  const stream = {
    getVideoTracks: () => [{ label: track.label, getSettings: () => track.settings }],
  };
  Object.defineProperty(video, 'srcObject', { value: stream, configurable: true, writable: true });
}

describe('ScannerComponent', () => {
  let component: ScannerComponent;
  let fixture: ComponentFixture<ScannerComponent>;
  let decodeSpy: jasmine.Spy;
  let listSpy: jasmine.Spy;
  let opened: FakeTrack;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScannerComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ScannerComponent);
    component = fixture.componentInstance;

    opened = { label: 'Front Camera', settings: { deviceId: 'front-id', facingMode: 'user' } };
    decodeSpy = spyOn(component.codeReader, 'decodeFromConstraints').and.callFake(
      async (_constraints, video) => attachTrack(video as HTMLVideoElement, opened),
    );
    listSpy = spyOn(component.codeReader, 'listVideoInputDevices').and.resolveTo([
      device('front-id', 'Front Camera'),
      device('back-id', 'Back Camera'),
    ]);
    spyOn(component.codeReader, 'reset');
  });

  function video(): HTMLVideoElement {
    return component.videoElement.nativeElement;
  }

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('opens the front camera by facingMode, without choosing a device by label first', async () => {
    await component.startScan();

    expect(decodeSpy).toHaveBeenCalledTimes(1);
    const constraints = decodeSpy.calls.mostRecent().args[0] as MediaStreamConstraints;
    expect(constraints.video).toEqual({ facingMode: 'user' });
    expect(component.usingFrontCamera).toBeTrue();
    expect(component.currentDeviceId).toBe('front-id');
    expect(video().style.transform).toBe('scaleX(-1)');
  });

  it('still asks for the front camera when the permission is not granted yet (empty labels and ids)', async () => {
    listSpy.and.resolveTo([device('', '')]);

    await component.startScan();

    const constraints = decodeSpy.calls.mostRecent().args[0] as MediaStreamConstraints;
    expect(constraints.video).toEqual({ facingMode: 'user' });
    expect(JSON.stringify(constraints)).not.toContain('"deviceId":""');
  });

  it('does not mirror the preview when the browser opened a back camera anyway', async () => {
    opened = { label: 'Back Camera', settings: { deviceId: 'back-id', facingMode: 'environment' } };

    await component.startScan();

    expect(component.usingFrontCamera).toBeFalse();
    expect(video().style.transform).toBe('scaleX(1)');
  });

  it('uses the requested side when the browser does not report facingMode (desktop webcam)', async () => {
    opened = { label: 'Integrated Webcam', settings: { deviceId: 'cam-id' } };

    await component.startScan();

    expect(component.usingFrontCamera).toBeTrue();
    expect(video().style.transform).toBe('scaleX(-1)');
  });

  it('toggles to the back camera by its id, then back to the front one', async () => {
    await component.startScan();

    opened = { label: 'Back Camera', settings: { deviceId: 'back-id', facingMode: 'environment' } };
    await component.toggleCamera();
    let constraints = decodeSpy.calls.mostRecent().args[0] as MediaStreamConstraints;
    expect(constraints.video).toEqual({ deviceId: { exact: 'back-id' } });
    expect(component.usingFrontCamera).toBeFalse();

    opened = { label: 'Front Camera', settings: { deviceId: 'front-id', facingMode: 'user' } };
    await component.toggleCamera();
    constraints = decodeSpy.calls.mostRecent().args[0] as MediaStreamConstraints;
    expect(constraints.video).toEqual({ deviceId: { exact: 'front-id' } });
    expect(component.usingFrontCamera).toBeTrue();
  });

  it('does nothing on toggle when only one camera has an id', async () => {
    listSpy.and.resolveTo([device('front-id', 'Front Camera'), device('', '')]);
    await component.startScan();
    decodeSpy.calls.reset();

    await component.toggleCamera();

    expect(decodeSpy).not.toHaveBeenCalled();
  });

  it('closes a camera that finished opening after the scanner was stopped', async () => {
    let finishOpening!: () => void;
    decodeSpy.and.callFake(
      (_constraints, videoEl) =>
        new Promise<void>(resolve => {
          finishOpening = () => {
            attachTrack(videoEl as HTMLVideoElement, opened);
            resolve();
          };
        }),
    );

    const starting = component.startScan();
    component.pauseScan();
    const resetCalls = (component.codeReader.reset as jasmine.Spy).calls.count();
    finishOpening();
    await starting;

    expect(component.codeReader.reset).toHaveBeenCalledTimes(resetCalls + 1);
    expect(component.scanning).toBeFalse();
  });

  it('logs an error and stays stopped when the camera cannot be opened', async () => {
    decodeSpy.and.rejectWith(new DOMException('denied', 'NotAllowedError'));
    spyOn(console, 'error');

    await component.startScan();

    expect(console.error).toHaveBeenCalled();
    expect(component.scanning).toBeFalse();
  });
});
