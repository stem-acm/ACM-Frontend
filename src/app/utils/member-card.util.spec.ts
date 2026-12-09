import { Member } from '@/app/interfaces/member';
import { daysSince, isProfileComplete, missingCardFields } from './member-card.util';

describe('member card util', () => {
  const complete: Partial<Member> = {
    firstName: 'Ada',
    lastName: 'Lovelace',
    title: 'Miss',
    profileImage: 'members/ada.png',
    address: 'Lot 1',
    joinDate: '2024-05-06',
    phoneNumber: '0341234567',
    birthDate: '2001-02-03',
    birthPlace: 'Mahajanga',
  };

  it('a profile with the nine card fields is complete', () => {
    expect(missingCardFields(complete)).toEqual([]);
    expect(isProfileComplete(complete)).toBeTrue();
    // Occupation and place are on the card, but the rule skips them.
    expect(
      isProfileComplete({ ...complete, studyOrWorkPlace: '', occupation: undefined }),
    ).toBeTrue();
  });

  it('each empty card field makes the profile incomplete: null, absent or blank', () => {
    expect(missingCardFields({ ...complete, firstName: ' ' })).toEqual(['firstName']);
    expect(missingCardFields({ ...complete, lastName: null })).toEqual(['lastName']);
    expect(missingCardFields({ ...complete, title: '' })).toEqual(['title']);
    expect(missingCardFields({ ...complete, profileImage: undefined })).toEqual(['photo']);
    expect(missingCardFields({ ...complete, address: '   ' })).toEqual(['address']);
    expect(missingCardFields({ ...complete, joinDate: undefined })).toEqual(['joinDate']);
    expect(missingCardFields({ ...complete, phoneNumber: ' ' })).toEqual(['phoneNumber']);
    expect(missingCardFields({ ...complete, birthDate: undefined })).toEqual(['birthDate']);
    expect(missingCardFields({ ...complete, birthPlace: '' })).toEqual(['birthPlace']);
    expect(missingCardFields({})).toEqual([
      'photo',
      'title',
      'firstName',
      'lastName',
      'joinDate',
      'phoneNumber',
      'birthDate',
      'birthPlace',
      'address',
    ]);
    expect(isProfileComplete({ ...complete, address: '' })).toBeFalse();
  });

  it('counts whole calendar days, not 24-hour periods', () => {
    const now = new Date(2026, 11, 9, 8, 0);
    expect(daysSince(new Date(2026, 11, 9, 0, 5), now)).toBe(0);
    expect(daysSince(new Date(2026, 11, 8, 23, 55), now)).toBe(1);
    expect(daysSince(new Date(2026, 8, 10, 12, 0), now)).toBe(90);
    expect(daysSince(new Date(2026, 8, 9, 12, 0), now)).toBe(91);
  });
});
