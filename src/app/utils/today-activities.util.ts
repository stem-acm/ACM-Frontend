import { TodayActivity } from '@/app/interfaces/statistics';

/** The two groups of the home page: the ended activities and the later ones. */
export type ActivityGroup = 'ended' | 'later';

/** One line of the activity block: one activity. */
export interface ActivityLine {
  kind: 'activity';
  activity: TodayActivity;
}

/** One line of the activity block: a group of activities, folded or not. */
export interface ActivityGroupLine {
  kind: 'group';
  group: ActivityGroup;
  count: number;
  /** `HH:mm` start of the first activity and end of the last one. */
  start: string;
  end: string;
  checkins: number;
  expanded: boolean;
}

export type TodayActivityLine = ActivityLine | ActivityGroupLine;

/** `HH:mm` of a `HH:mm:ss` time. */
export function shortTime(time: string): string {
  return time.slice(0, 5);
}

/**
 * The activities of a group: the ended ones (status `ended`) or the later ones (`later`).
 * The activities in progress and the next one are never in a group.
 */
export function activitiesOf(activities: TodayActivity[], group: ActivityGroup): TodayActivity[] {
  return activities.filter(activity => activity.status === group);
}

/** A group needs a line of its own only with two activities or more. */
export function isGroupNeeded(activities: TodayActivity[], group: ActivityGroup): boolean {
  return activitiesOf(activities, group).length > 1;
}

function groupLines(
  items: TodayActivity[],
  group: ActivityGroup,
  expanded: ReadonlySet<ActivityGroup>,
): TodayActivityLine[] {
  const lines: TodayActivityLine[] = [];
  if (items.length > 1) {
    const starts = items.map(item => item.startTime).sort();
    const ends = items.map(item => item.endTime).sort();
    lines.push({
      kind: 'group',
      group,
      count: items.length,
      start: shortTime(starts[0]),
      end: shortTime(ends[ends.length - 1]),
      checkins: items.reduce((sum, item) => sum + item.checkinCount, 0),
      expanded: expanded.has(group),
    });
    if (!expanded.has(group)) return lines;
  }
  for (const activity of items) lines.push({ kind: 'activity', activity });
  return lines;
}

/**
 * The lines of the activity block, top to bottom: the ended activities in one line, each
 * activity in progress and the next one on its own line, then the later activities in one
 * line. A group with one activity shows that activity. An expanded group keeps its line (with
 * "Hide") and shows one line per activity under it.
 */
export function todayActivityLines(
  activities: TodayActivity[],
  expanded: ReadonlySet<ActivityGroup>,
): TodayActivityLine[] {
  const current = activities.filter(
    activity => activity.status === 'now' || activity.status === 'next',
  );
  return [
    ...groupLines(activitiesOf(activities, 'ended'), 'ended', expanded),
    ...current.map(activity => ({ kind: 'activity' as const, activity })),
    ...groupLines(activitiesOf(activities, 'later'), 'later', expanded),
  ];
}
