import { inject, Injectable, NgZone } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { environment } from '@/environments/environment';
import { Checkin } from '@/app/interfaces/checkin';
import { Activity } from '@/app/interfaces/activity';
import { AuthService } from '@/app/services/auth.service';

interface SSEMessage {
  type: string;
  data?: Checkin | Activity;
}

/** A stream of the API: each one keeps its own connection. */
type Stream = 'checkins' | 'activities' | 'schedule';

@Injectable({
  providedIn: 'root',
})
export class SseService {
  private eventSources = new Map<Stream, EventSource>();
  private checkinSubject = new Subject<Checkin>();
  private activitySubject = new Subject<Activity>();
  private scheduleSubject = new Subject<void>();
  private ngZone = inject(NgZone);
  private auth = inject(AuthService);

  /**
   * Connect to the SSE endpoint for real-time check-in updates
   */
  connectToCheckins(): Observable<Checkin> {
    this.connect('checkins', message => {
      if (message.type === 'new-checkin' && message.data) {
        this.checkinSubject.next(message.data as Checkin);
      }
    });
    return this.checkinSubject.asObservable();
  }

  /**
   * Connect to the SSE endpoint for real-time activity updates
   */
  connectToActivities(): Observable<Activity> {
    this.connect('activities', message => {
      if (message.type === 'new-activity' && message.data) {
        this.activitySubject.next(message.data as Activity);
      }
    });
    return this.activitySubject.asObservable();
  }

  /**
   * Connect to the SSE endpoint that tells the kiosk that the schedule changed in Settings.
   * The events carry no data: reading GET /api/checkins/schedule gives the schedule and the
   * time zone in one request.
   */
  connectToSchedule(): Observable<void> {
    this.connect('schedule', message => {
      if (message.type === 'schedule-updated') this.scheduleSubject.next();
    });
    return this.scheduleSubject.asObservable();
  }

  /**
   * Disconnect from one stream, or from every stream when none is given.
   */
  disconnect(stream?: Stream): void {
    if (stream) {
      this.eventSources.get(stream)?.close();
      this.eventSources.delete(stream);
      return;
    }
    for (const source of this.eventSources.values()) source.close();
    this.eventSources.clear();
  }

  private connect(stream: Stream, handle: (message: SSEMessage) => void): void {
    if (this.eventSources.has(stream)) return;

    const url = `${environment.API_URL}/sse/${stream}?auth=${encodeURIComponent(
      this.auth.getToken() || '',
    )}`;
    const source = new EventSource(url);
    this.eventSources.set(stream, source);

    source.onopen = () => {
      this.ngZone.run(() => {
        console.log(`[SSE] ${stream} connection opened successfully`);
      });
    };

    source.onmessage = event => {
      this.ngZone.run(() => {
        try {
          const message: SSEMessage = JSON.parse(event.data);
          if (message.type === 'connected') {
            console.log(`[SSE] ${stream} connection confirmed`);
            return;
          }
          handle(message);
        } catch (error) {
          console.error(`[SSE] Error parsing ${stream} message:`, error);
        }
      });
    };

    source.onerror = error => {
      this.ngZone.run(() => {
        console.error(`[SSE] ${stream} connection error:`, error);
        // The polling of the page keeps working while the stream is closed.
        this.disconnect(stream);
      });
    };
  }
}
