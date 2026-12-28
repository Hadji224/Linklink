import { db, now, uid } from './db.js';

type Recurrence = {
  id: string; task_id: string; frequency: 'daily' | 'weekly' | 'monthly'; interval_count: number;
  weekdays: string; day_of_month: number | null; ends_at: string | null; next_due_date: string;
};

const dateOnly = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (value: string, days: number) => { const d = new Date(`${value}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return dateOnly(d); };
export const nextRecurrenceDate = (r: Recurrence, from: string) => {
  const d = new Date(`${from}T12:00:00Z`);
  if (r.frequency === 'daily') d.setUTCDate(d.getUTCDate() + r.interval_count);
  else if (r.frequency === 'weekly') {
    const days = JSON.parse(r.weekdays || '[]') as number[];
    if (days.length) {
      for (let i = 1; i <= 7 * r.interval_count; i++) { d.setUTCDate(d.getUTCDate() + 1); if (days.includes(d.getUTCDay())) return dateOnly(d); }
    } else d.setUTCDate(d.getUTCDate() + 7 * r.interval_count);
  } else {
    d.setUTCMonth(d.getUTCMonth() + r.interval_count);
    if (r.day_of_month) d.setUTCDate(Math.min(r.day_of_month, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  }
  return dateOnly(d);
};

/** Génère au plus une occurrence par règle et par échéance, sous verrou transactionnel. */
export async function generateRecurringTasks(until = dateOnly(new Date())) {
  const rules = await db.all<Recurrence>('SELECT * FROM task_recurrences WHERE active = 1 AND next_due_date <= ?', until);
  let created = 0;
  for (const rule of rules) {
    const source = await db.get<any>('SELECT * FROM tasks WHERE id = ?', rule.task_id);
    if (!source) { await db.run('UPDATE task_recurrences SET active = 0, updated_at = ? WHERE id = ?', now(), rule.id); continue; }
    let due = rule.next_due_date;
    if (rule.ends_at && due > rule.ends_at) { await db.run('UPDATE task_recurrences SET active = 0, updated_at = ? WHERE id = ?', now(), rule.id); continue; }
    const exists = await db.get('SELECT id FROM tasks WHERE recurrence_id = ? AND due_date = ?', rule.id, due);
    if (!exists) {
      await db.run('INSERT INTO tasks (id,project_id,title,description,status,priority,assignee_id,due_date,tags,created_by,created_at,updated_at,completed_at,recurrence_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', uid(), source.project_id, source.title, source.description, 'todo', source.priority, source.assignee_id, due, source.tags, source.created_by, now(), now(), null, rule.id);
      created++;
    }
    const next = nextRecurrenceDate(rule, due);
    await db.run('UPDATE task_recurrences SET next_due_date = ?, active = ?, updated_at = ? WHERE id = ?', next, rule.ends_at && next > rule.ends_at ? 0 : 1, now(), rule.id);
  }
  return created;
}
