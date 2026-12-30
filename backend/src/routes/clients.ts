import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { requireStaff } from '../auth.js';
import { db, now, uid } from '../db.js';
import { HttpError, me, parse } from '../http.js';

export const clientsApi = Router();
// Réservé au personnel, mais uniquement pour ces routes : un middleware global bloquerait aussi les routes montées après ce routeur.
clientsApi.use('/client-organizations', requireStaff);

const orgSchema = z.object({ name: z.string().trim().min(2).max(160), contactEmail: z.string().email().max(240) });
const memberSchema = z.object({ userId: z.string(), role: z.enum(['owner', 'member', 'viewer']).optional().default('member') });
const accessSchema = z.object({ projectId: z.string() });
const inviteSchema = z.object({ email: z.string().email().max(240), role: z.enum(['owner', 'member', 'viewer']).optional().default('member'), days: z.number().int().min(1).max(30).optional().default(7) });

clientsApi.get('/client-organizations', async (_req, res) => {
  const organizations = await db.all(`SELECT o.id, o.name, o.contact_email AS "contactEmail", o.created_at AS "createdAt", o.archived_at AS "archivedAt", COUNT(DISTINCT m.user_id) AS "memberCount", COUNT(DISTINCT a.project_id) AS "projectCount" FROM client_organizations o LEFT JOIN client_memberships m ON m.organization_id=o.id LEFT JOIN client_project_access a ON a.organization_id=o.id GROUP BY o.id ORDER BY o.created_at DESC`);
  res.json({ organizations });
});

clientsApi.post('/client-organizations', async (req, res) => {
  const input = parse(orgSchema, req.body);
  const id = uid();
  await db.run('INSERT INTO client_organizations (id,name,contact_email,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?)', id, input.name, input.contactEmail, me(req).id, now(), now());
  res.status(201).json({ organization: await db.get('SELECT id, name, contact_email AS "contactEmail", created_at AS "createdAt" FROM client_organizations WHERE id = ?', id) });
});

clientsApi.get('/client-organizations/:id', async (req, res) => {
  const o = await db.get('SELECT id, name, contact_email AS "contactEmail", created_at AS "createdAt", archived_at AS "archivedAt" FROM client_organizations WHERE id = ?', req.params.id);
  if (!o) throw new HttpError(404, 'Organisation cliente introuvable.');
  const members = await db.all('SELECT m.user_id AS "userId", u.name, u.email, m.role, m.created_at AS "createdAt" FROM client_memberships m JOIN users u ON u.id=m.user_id WHERE m.organization_id=? ORDER BY u.name', req.params.id);
  const projects = await db.all('SELECT p.id, p.name, p.status, a.created_at AS "grantedAt" FROM client_project_access a JOIN projects p ON p.id=a.project_id WHERE a.organization_id=? ORDER BY p.name', req.params.id);
  res.json({ organization: o, members, projects });
});

clientsApi.post('/client-organizations/:id/members', async (req, res) => {
  const input = parse(memberSchema, req.body);
  const org = await db.get<{ id: string; archived_at: string | null }>('SELECT id, archived_at FROM client_organizations WHERE id=?', req.params.id);
  if (!org) throw new HttpError(404, 'Organisation cliente introuvable.');
  if (org.archived_at) throw new HttpError(409, 'Cette organisation cliente est archivée.');
  if (!(await db.get('SELECT id FROM users WHERE id=?', input.userId))) throw new HttpError(404, 'Utilisateur introuvable.');
  await db.run('INSERT INTO client_memberships (organization_id,user_id,role,invited_by,created_at) VALUES (?,?,?,?,?) ON CONFLICT (organization_id,user_id) DO UPDATE SET role=excluded.role', req.params.id, input.userId, input.role, me(req).id, now());
  res.status(201).json({ ok: true });
});

clientsApi.post('/client-organizations/:id/invitations', async (req, res) => {
  const input = parse(inviteSchema, req.body);
  const org = await db.get<{ id: string; archived_at: string | null }>('SELECT id, archived_at FROM client_organizations WHERE id=?', req.params.id);
  if (!org) throw new HttpError(404, 'Organisation cliente introuvable.');
  if (org.archived_at) throw new HttpError(409, 'Cette organisation cliente est archivée.');
  const token = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const expires = new Date(Date.now() + input.days * 86_400_000).toISOString();
  await db.run('INSERT INTO client_invitations (id,organization_id,email,role,token_hash,expires_at,invited_by,created_at) VALUES (?,?,?,?,?,?,?,?)', uid(), org.id, input.email.toLowerCase(), input.role, hash, expires, me(req).id, now());
  res.status(201).json({ invitation: { email: input.email.toLowerCase(), role: input.role, expiresAt: expires, token } });
});

clientsApi.get('/client-organizations/:id/invitations', async (req, res) => {
  if (!(await db.get('SELECT id FROM client_organizations WHERE id=?', req.params.id))) throw new HttpError(404, 'Organisation cliente introuvable.');
  const invitations = await db.all<any>('SELECT id, email, role, expires_at AS "expiresAt", accepted_at AS "acceptedAt", created_at AS "createdAt" FROM client_invitations WHERE organization_id=? ORDER BY created_at DESC', req.params.id);
  res.json({ invitations: invitations.map((i) => ({ ...i, expired: !i.acceptedAt && Date.parse(i.expiresAt) <= Date.now() })) });
});

clientsApi.post('/client-organizations/:id/projects', async (req, res) => {
  const input = parse(accessSchema, req.body);
  const org = await db.get<{ id: string; archived_at: string | null }>('SELECT id, archived_at FROM client_organizations WHERE id=?', req.params.id);
  if (!org) throw new HttpError(404, 'Organisation cliente introuvable.');
  if (org.archived_at) throw new HttpError(409, 'Cette organisation cliente est archivée.');
  if (!(await db.get('SELECT id FROM projects WHERE id=?', input.projectId))) throw new HttpError(404, 'Projet introuvable.');
  await db.run('INSERT INTO client_project_access (organization_id,project_id,granted_by,created_at) VALUES (?,?,?,?) ON CONFLICT DO NOTHING', req.params.id, input.projectId, me(req).id, now());
  res.status(201).json({ ok: true });
});

clientsApi.delete('/client-organizations/:id/members/:userId', async (req, res) => {
  const result = await db.run('DELETE FROM client_memberships WHERE organization_id=? AND user_id=?', req.params.id, req.params.userId);
  if (!result.changes) throw new HttpError(404, 'Membre client introuvable.');
  res.json({ ok: true });
});

clientsApi.delete('/client-organizations/:id/projects/:projectId', async (req, res) => {
  const result = await db.run('DELETE FROM client_project_access WHERE organization_id=? AND project_id=?', req.params.id, req.params.projectId);
  if (!result.changes) throw new HttpError(404, 'Accès au projet introuvable.');
  res.json({ ok: true });
});

clientsApi.post('/client-organizations/:id/archive', async (req, res) => {
  const result = await db.run('UPDATE client_organizations SET archived_at=?, updated_at=? WHERE id=? AND archived_at IS NULL', now(), now(), req.params.id);
  if (!result.changes) throw new HttpError(404, 'Organisation cliente introuvable ou déjà archivée.');
  res.json({ ok: true });
});
