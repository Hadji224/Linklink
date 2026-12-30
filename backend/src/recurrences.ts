import { db, now, uid } from './db.js';

import { dateOnly, nextRecurrenceDate, type Recurrence } from './recurrence-dates.js';
export { nextRecurrenceDate };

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
