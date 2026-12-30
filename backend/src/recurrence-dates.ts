export type Recurrence = {
  id: string; task_id: string; frequency: 'daily' | 'weekly' | 'monthly'; interval_count: number;
  weekdays: string; day_of_month: number | null; ends_at: string | null; next_due_date: string;
};

export const dateOnly = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (value: string, days: number) => { const d = new Date(`${value}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return dateOnly(d); };
export const nextRecurrenceDate = (r: Recurrence, from: string) => {
  const d = new Date(`${from}T12:00:00Z`);
  if (r.frequency === 'daily') d.setUTCDate(d.getUTCDate() + r.interval_count);
  else if (r.frequency === 'weekly') {
    const days = JSON.parse(r.weekdays || '[]') as number[];
    if (days.length) {
      for (let i = 1; i <= 7 * r.interval_count; i++) { d.setUTCDate(d.getUTCDate() + 1); if (days.includes(d.getUTCDay())) return dateOnly(d); }
    } else d.setUTCDate(d.getUTCDate() + 7 * r.interval_count);
  } else {
    // On se place au 1er avant d'avancer de mois (31 janvier + 1 mois ne doit pas déborder sur mars), puis on borne au dernier jour.
    const wanted = r.day_of_month ?? d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + r.interval_count);
    d.setUTCDate(Math.min(wanted, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  }
  return dateOnly(d);
};

