import { computed } from '@preact/signals';
import { day } from '../device/clock.ts';
import { safeToSpend } from '../money/index.ts';
import { book } from './store.ts';

/** The daily number, worked out once for every change and at midnight. */
export const safe = computed(() => safeToSpend(book.value, day.value));
