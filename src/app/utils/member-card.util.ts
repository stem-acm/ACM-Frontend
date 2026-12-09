import dayjs from 'dayjs';
import { Member } from '@/app/interfaces/member';

/**
 * The nine card fields of the rule "to complete" (member-badge-recto prints them). Occupation and
 * place of work / study are on the card too, but the rule skips them.
 */
export const CARD_FIELDS = [
  'photo',
  'title',
  'firstName',
  'lastName',
  'joinDate',
  'phoneNumber',
  'birthDate',
  'birthPlace',
  'address',
] as const;
export type CardField = (typeof CARD_FIELDS)[number];

function isBlank(value: unknown): boolean {
  return value == null || String(value).trim() === '';
}

/**
 * The card fields that are empty for this member. A profile with one empty card field is
 * incomplete: the members page does not print its card. Same rule as `tab=complete` in the API.
 */
export function missingCardFields(member: Partial<Member>): CardField[] {
  const value: Record<CardField, unknown> = {
    photo: member.profileImage,
    title: member.title,
    firstName: member.firstName,
    lastName: member.lastName,
    joinDate: member.joinDate,
    phoneNumber: member.phoneNumber,
    birthDate: member.birthDate,
    birthPlace: member.birthPlace,
    address: member.address,
  };
  return CARD_FIELDS.filter(field => isBlank(value[field]));
}

export function isProfileComplete(member: Partial<Member>): boolean {
  return missingCardFields(member).length === 0;
}

/** Whole calendar days from the day of `date` to the day of `now`. */
export function daysSince(date: Date | string, now: Date = new Date()): number {
  return dayjs(now).startOf('day').diff(dayjs(date).startOf('day'), 'day');
}

/** A last visit older than this number of days shows as a warning. */
export const INACTIVE_AFTER_DAYS = 90;
