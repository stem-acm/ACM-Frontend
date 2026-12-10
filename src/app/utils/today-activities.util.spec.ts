import { TodayActivity, TodayActivityStatus } from '@/app/interfaces/statistics';
import {
  ActivityGroup,
  ActivityGroupLine,
  isGroupNeeded,
  shortTime,
  todayActivityLines,
} from './today-activities.util';

let nextId = 1;
function activity(
  status: TodayActivityStatus,
  startTime: string,
  endTime: string,
  checkinCount = 0,
): TodayActivity {
  const id = nextId++;
  return { id, name: `A${id}`, emoji: null, startTime, endTime, checkinCount, status };
}

function describeLines(activities: TodayActivity[], expanded: ActivityGroup[] = []): string[] {
  return todayActivityLines(activities, new Set(expanded)).map(line =>
    line.kind === 'group'
      ? `group:${line.group}:${line.count}:${line.start}-${line.end}:${line.checkins}:${line.expanded}`
      : `${line.activity.status}:${line.activity.name}`,
  );
}

describe('today-activities.util', () => {
  beforeEach(() => (nextId = 1));

  it('shortTime keeps the hours and minutes', () => {
    expect(shortTime('08:05:00')).toBe('08:05');
  });

  it('folds the ended and the later activities, and keeps now and next on their own line', () => {
    const list = [
      activity('ended', '08:00:00', '09:00:00', 10),
      activity('ended', '09:00:00', '13:30:00', 5),
      activity('now', '14:00:00', '16:00:00', 11),
      activity('now', '14:30:00', '16:00:00', 6),
      activity('next', '16:30:00', '18:00:00'),
      activity('later', '17:00:00', '18:00:00'),
      activity('later', '17:30:00', '19:00:00'),
    ];
    expect(describeLines(list)).toEqual([
      'group:ended:2:08:00-13:30:15:false',
      'now:A3',
      'now:A4',
      'next:A5',
      'group:later:2:17:00-19:00:0:false',
    ]);
  });

  it('expands a group in place under its line', () => {
    const list = [
      activity('ended', '08:00:00', '09:00:00'),
      activity('ended', '09:00:00', '10:00:00'),
      activity('next', '16:30:00', '18:00:00'),
      activity('later', '17:00:00', '18:00:00'),
      activity('later', '17:30:00', '19:00:00'),
    ];
    expect(describeLines(list, ['ended'])).toEqual([
      'group:ended:2:08:00-10:00:0:true',
      'ended:A1',
      'ended:A2',
      'next:A3',
      'group:later:2:17:00-19:00:0:false',
    ]);
    expect(describeLines(list, ['ended', 'later']).length).toBe(7);
  });

  it('shows a group of one activity as that activity, with no group line', () => {
    const list = [
      activity('ended', '08:00:00', '09:00:00'),
      activity('now', '14:00:00', '16:00:00'),
      activity('later', '17:00:00', '18:00:00'),
    ];
    expect(describeLines(list)).toEqual(['ended:A1', 'now:A2', 'later:A3']);
    expect(isGroupNeeded(list, 'ended')).toBeFalse();
    expect(isGroupNeeded(list, 'later')).toBeFalse();
  });

  it('gives no line with no activity', () => {
    expect(todayActivityLines([], new Set())).toEqual([]);
  });

  it('takes the latest end time of a group, not the end of its last activity', () => {
    const list = [
      activity('ended', '08:00:00', '12:00:00'),
      activity('ended', '09:00:00', '10:00:00'),
    ];
    const [line] = todayActivityLines(list, new Set()) as ActivityGroupLine[];
    expect(line.end).toBe('12:00');
  });
});
