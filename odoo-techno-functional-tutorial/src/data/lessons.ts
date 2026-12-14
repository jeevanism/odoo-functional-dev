import { Lesson } from '../types/curriculum';
import { PILLAR_1_LESSONS } from './lessonsPillar1';
import { PILLAR_3_LESSONS } from './lessonsPillar3';
import { PRODUCTION_LESSONS } from './lessonsProduction';
import { EXTRA_DOMAIN_LESSONS } from './lessonsDomainsExtra';
import { OCA_LESSONS } from './lessonsOca';

export const ALL_LESSONS: Lesson[] = [
  ...PILLAR_1_LESSONS,
  ...PILLAR_3_LESSONS,
  ...PRODUCTION_LESSONS,
  ...EXTRA_DOMAIN_LESSONS,
  ...OCA_LESSONS,
];

export function getLessonById(id: string): Lesson | undefined {
  return ALL_LESSONS.find((l) => l.id === id);
}
