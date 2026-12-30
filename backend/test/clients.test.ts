import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, startServer, type Srv } from './helpers.js';

describe('Portail client (V2) : accès et invitations', () => {
  let srv: Srv, admin: Client, guest: Client;
  beforeAll(async () => {
    srv = await startServer();
    admin = await new Client(srv.url).register('Admin', 'a@t.test');
    guest = await new Client(srv.url).register('Invité', 'g@t.test', srv.codes.guest);
  }, 60_000);
  afterAll(async () => { await srv?.stop(); });

  it("la gestion des organisations clientes est réservée au personnel, sans bloquer les invités ailleurs", async () => {
    expect((await guest.get('/client-organizations')).status).toBe(403);
    expect((await admin.get('/client-organizations')).status).toBe(200);
    // régression : les routes montées après ce routeur (notifications…) restent accessibles aux invités
    expect((await guest.get('/notifications')).status).toBe(200);
  });

  it("invitation client : jeton à usage unique, accès limité aux projets de l'organisation", async () => {
    const org = (await admin.post('/client-organizations', { name: 'Société Cliente', contactEmail: 'contact@client.test' })).data.organization;
    const project = (await admin.post('/projects', { name: 'Projet client', description: 'x' })).data.project;
    const other = (await admin.post('/projects', { name: 'Projet interne', description: 'y' })).data.project;
    expect((await admin.post(`/client-organizations/${org.id}/projects`, { projectId: project.id })).status).toBe(201);
    const inv = (await admin.post(`/client-organizations/${org.id}/invitations`, { email: 'Pierre@Client.test', role: 'member' })).data.invitation;
    expect(inv.token).toHaveLength(64);

    const anon = () => new Client(srv.url);
    const body = { token: inv.token, name: 'Pierre', password: 'motdepasse123', consent: true };
    expect((await anon().post('/auth/client-accept', { ...body, token: 'x'.repeat(64) })).status).toBe(403);
    const ok = await anon().post('/auth/client-accept', body);
    expect(ok.status).toBe(201);
    expect(ok.data.user.role).toBe('guest');
    expect((await anon().post('/auth/client-accept', body)).status).toBe(403); // déjà utilisée

    const client = new Client(srv.url);
    client.token = ok.data.token;
    const visible = ((await client.get('/projects')).data.projects as any[]).map((p) => p.id);
    expect(visible).toContain(project.id);
    expect(visible).not.toContain(other.id);
    expect((await client.get(`/projects/${other.id}`)).status).toBe(404);
  });
});
