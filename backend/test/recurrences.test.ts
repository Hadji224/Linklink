import { describe, expect, it } from 'vitest';
import { nextRecurrenceDate } from '../src/recurrence-dates.js';

const base = (frequency: 'daily' | 'weekly' | 'monthly', extra: Partial<any> = {}) => ({
  id: 'r', task_id: 't', frequency, interval_count: 1, weekdays: '[]', day_of_month: null,
  ends_at: null, next_due_date: '2026-01-01', ...extra,
});

describe('tâches récurrentes : calcul des échéances', () => {
  it('avance quotidiennement selon l’intervalle', () => {
    expect(nextRecurrenceDate(base('daily', { interval_count: 2 }), '2026-01-01')).toBe('2026-01-03');
  });
  it('sélectionne le prochain jour hebdomadaire', () => {
    expect(nextRecurrenceDate(base('weekly', { weekdays: '[1,3]' }), '2026-01-05')).toBe('2026-01-07');
  });
  it('sans jour imposé, un 31 janvier devient le 28 février (pas le 3 mars)', () => {
    expect(nextRecurrenceDate(base('monthly'), '2026-01-31')).toBe('2026-02-28');
  });
  it('respecte le dernier jour des mois courts', () => {
    expect(nextRecurrenceDate(base('monthly', { day_of_month: 31 }), '2026-01-31')).toBe('2026-02-28');
  });
});
