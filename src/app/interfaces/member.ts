import { Occupation } from '@/app/types/occupation';

export interface Member {
  registrationNumber?: number | null;
  firstName: string;
  lastName: string | null;
  title: string;
  gender: string;
  birthDate: Date | string;
  birthPlace: string;
  address: string;
  occupation: Occupation;
  phoneNumber: string;
  studyOrWorkPlace: string;
  joinDate: Date | string;
  profileImage?: string;
  /** When the member card was last printed; null or absent: not printed. */
  cardPrintedAt?: string | null;
  /** Latest check-in of the member, from the members list; null: never came. */
  lastVisit?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}
