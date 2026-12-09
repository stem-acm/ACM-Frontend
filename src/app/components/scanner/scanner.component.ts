import { ZardButtonComponent } from '@/shared/components/button';
import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  Input,
  Output,
  EventEmitter,
} from '@angular/core';
import { BrowserMultiFormatReader, Result } from '@zxing/library';

type Facing = 'user' | 'environment';

const FRONT_LABEL = /front|user|face/i;
const BACK_LABEL = /back|rear|environment|world/i;

/** The kiosk scans badges with the front camera: it is the one opened by default. */
export const DEFAULT_FACING: Facing = 'user';

@Component({
  selector: 'app-scanner',
  templateUrl: './scanner.component.html',
  styleUrls: ['./scanner.component.css'],
  imports: [ZardButtonComponent, CommonModule],
  standalone: true,
})
export class ScannerComponent implements OnInit, OnDestroy {
  @ViewChild('video', { static: true }) videoElement!: ElementRef<HTMLVideoElement>;

  @Input() scanZoneWidth = '500px';
  @Input() scanZoneHeight = '500px';
  @Input() borderColor = '#FF0000';
  @Output() scanComplete = new EventEmitter<string>();

  codeReader = new BrowserMultiFormatReader();
  scanning = false;
  result: string | null = null;
  currentDeviceId: string | null = null;
  availableDevices: MediaDeviceInfo[] = [];
  usingFrontCamera = true;

  /** Increased on every open or stop, so that a camera opened too late is closed again. */
  private openRequest = 0;
  private destroyed = false;

  async ngOnInit() {
    await this.startScan();
  }

  /**
   * Opens the front camera by its role (facingMode), not by its label or its place in
   * the device list: before the camera permission is granted, browsers hide labels and
   * device ids, and an empty id makes ZXing fall back to the back camera (issue #208).
   */
  async startScan() {
    await this.openCamera({ facingMode: DEFAULT_FACING }, DEFAULT_FACING);
  }

  async toggleCamera() {
    // Labels and ids are only known once a camera has been opened with permission.
    await this.refreshDevices();
    if (this.availableDevices.length < 2) {
      console.log('Only one camera available');
      return;
    }

    const wanted: Facing = this.usingFrontCamera ? 'environment' : 'user';
    const target = this.findDevice(wanted);
    if (!target) return;
    await this.openCamera({ deviceId: { exact: target.deviceId } }, wanted);
  }

  pauseScan() {
    this.openRequest++;
    this.codeReader.reset();
    this.scanning = false;
  }

  async resumeScan() {
    if (this.currentDeviceId) {
      const facing: Facing = this.usingFrontCamera ? 'user' : 'environment';
      await this.openCamera({ deviceId: { exact: this.currentDeviceId } }, facing);
    } else {
      await this.startScan();
    }
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.pauseScan();
  }

  /**
   * Starts decoding from the camera matching the constraints. `requested` is the side
   * asked for: it is used when the browser does not report the side of the camera.
   */
  private async openCamera(video: MediaTrackConstraints, requested: Facing) {
    this.pauseScan();
    const request = this.openRequest;
    this.result = null;
    (this.codeReader as unknown as { timeBetweenScansMillis: number }).timeBetweenScansMillis = 0;

    try {
      await this.codeReader.decodeFromConstraints(
        { video, audio: false },
        this.videoElement.nativeElement,
        (res: Result | undefined) => {
          if (res && request === this.openRequest) {
            this.result = res.getText();
            this.scanComplete.emit(this.result);
            this.pauseScan();
          }
        },
      );
    } catch (err) {
      if (request === this.openRequest) console.error('Error initializing camera:', err);
      return;
    }

    // Stopped or reopened while the camera was starting: close this stream.
    if (request !== this.openRequest || this.destroyed) {
      this.codeReader.reset();
      return;
    }

    this.scanning = true;
    this.applyOpenedCamera(requested);
    await this.refreshDevices();
  }

  /** Mirrors the preview and records the side from the camera that actually opened. */
  private applyOpenedCamera(requested: Facing) {
    const video = this.videoElement.nativeElement;
    const track = (video.srcObject as MediaStream | null)?.getVideoTracks?.()[0];
    const settings = track?.getSettings?.() ?? {};
    this.currentDeviceId = settings.deviceId || null;

    const label = track?.label ?? '';
    let facing: Facing = requested;
    if (settings.facingMode === 'user' || settings.facingMode === 'environment') {
      facing = settings.facingMode;
    } else if (BACK_LABEL.test(label)) {
      facing = 'environment';
    } else if (FRONT_LABEL.test(label)) {
      facing = 'user';
    }

    this.usingFrontCamera = facing === 'user';
    video.style.transform = this.usingFrontCamera ? 'scaleX(-1)' : 'scaleX(1)';
  }

  /** Lists the cameras that have an id: without permission, browsers give empty ids. */
  private async refreshDevices() {
    try {
      const devices = await this.codeReader.listVideoInputDevices();
      this.availableDevices = devices.filter(d => !!d.deviceId);
    } catch {
      this.availableDevices = [];
    }
  }

  /** The camera of the wanted side, else any camera other than the current one. */
  private findDevice(wanted: Facing): MediaDeviceInfo | undefined {
    const others = this.availableDevices.filter(d => d.deviceId !== this.currentDeviceId);
    const pattern = wanted === 'user' ? FRONT_LABEL : BACK_LABEL;
    return others.find(d => pattern.test(d.label)) ?? others[0];
  }
}
