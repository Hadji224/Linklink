import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useApp } from '../data';
import { formatShortDate } from '../format';
import { go } from '../route';
import { FN_LABEL, ROLE_LABEL, type Role } from '../types';
import { Avatar, ErrorNote, Icon, PageHeader, RoleChip, useConfirm, useToast } from '../ui';

function CodeBox({ label, code, onRegenerate, help, expiresAt }: { label: string; code: string; onRegenerate?: () => void; help: string; expiresAt?: string }) {
  const days = expiresAt ? Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86_400_000) : null;
  const toast = useToast();
  return (
    <div className="card p-4">
      <h3 className="font-bold">{label}</h3>
      <p className="mt-0.5 text-sm text-slate">{help}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="rounded-xl bg-mist px-4 py-2 text-xl font-bold tracking-widest" aria-label={`Code ${code.split('').join(' ')}`}>{code}</code>
        <button className="btn btn-ghost btn-sm" onClick={async () => {
          try { await navigator.clipboard.writeText(code); toast.success('Code copié'); } catch { toast.error('Copie impossible : sélectionnez le code à la main.'); }
        }}>Copier</button>
        {onRegenerate && <button className="btn btn-ghost btn-sm" onClick={onRegenerate}>Régénérer</button>}
      </div>
      {days !== null && (
        <p className={`mt-2 text-xs ${days <= 0 ? 'font-semibold text-red-700' : 'text-slate'}`}>
          {days <= 0 ? 'Code expiré : régénérez-le pour inviter quelqu\'un.' : `Expire dans ${days} jour${days > 1 ? 's' : ''}.`}
        </p>
      )}
    </div>
  );
}

export function Team() {
  const { user } = useAuth();
  const { members, refreshMembers } = useApp();
  const confirm = useConfirm();
  const toast = useToast();
  const [codes, setCodes] = useState<{ code?: string; guestCode?: string; expiresAt?: string; guestExpiresAt?: string }>({});
  const [error, setError] = useState('');
  const [organizations, setOrganizations] = useState<{ id: string; name: string; contactEmail: string; memberCount: number; projectCount: number }[]>([]);
  const [orgName, setOrgName] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const { logout } = useAuth();
  const isAdmin = user?.role === 'admin';
  const canInvite = user?.role !== 'guest';

  useEffect(() => {
    if (canInvite) api<{ code: string; guestCode?: string; expiresAt?: string; guestExpiresAt?: string }>('/invite').then(setCodes).catch(() => {});
    if (isAdmin) api<{ organizations: typeof organizations }>('/client-organizations').then((r) => setOrganizations(r.organizations)).catch(() => {});
  }, [canInvite, isAdmin]);

  async function createOrganization() {
    try {
      await api('/client-organizations', { method: 'POST', body: { name: orgName, contactEmail: orgEmail } });
      setOrganizations((await api<{ organizations: typeof organizations }>('/client-organizations')).organizations); setOrgName(''); setOrgEmail(''); toast.success('Organisation créée');
    } catch (e) { setError(e instanceof Error ? e.message : 'Création impossible.'); }
  }

  async function inviteClient(id: string) {
    try {
      const r = await api<{ invitation: { token: string; expiresAt: string } }>(`/client-organizations/${id}/invitations`, { method: 'POST', body: { email: inviteEmail, role: 'member', days: 7 } });
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}#client-invite/${r.invitation.token}`); setInviteEmail(''); toast.success('Lien d’invitation copié');
    } catch (e) { setError(e instanceof Error ? e.message : 'Invitation impossible.'); }
  }

  async function regenerate(kind: 'member' | 'guest') {
    if (!(await confirm({ title: "Régénérer le code d'invitation ?", message: "L'ancien code ne fonctionnera plus.", confirmLabel: 'Régénérer' }))) return;
    try {
      await api('/invite/regenerate', { method: 'POST', body: { kind } });
      setCodes(await api('/invite'));
      toast.success('Nouveau code créé');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action impossible.');
    }
  }

  async function setRole(id: string, role: Role) {
    setError('');
    try {
      await api(`/members/${id}/role`, { method: 'PATCH', body: { role } });
      await refreshMembers();
      toast.success('Rôle modifié');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action impossible.');
    }
  }

  async function remove(id: string, name: string) {
    if (!(await confirm({ title: `Retirer ${name} ?`, message: 'Son compte et ses messages, fichiers et commentaires seront supprimés.', confirmLabel: 'Retirer', danger: true }))) return;
    try {
      await api(`/members/${id}`, { method: 'DELETE' });
      await refreshMembers();
      toast.success(`${name} a été retiré`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action impossible.');
    }
  }

  const online = members.filter((m) => m.online).length;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader title="Équipe">
        <span className="text-sm text-slate">{members.length} membre{members.length > 1 ? 's' : ''} · {online} en ligne</span>
      </PageHeader>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 md:px-[max(0.75rem,calc((100%_-_48rem)/2))]">
        <ErrorNote>{error}</ErrorNote>
        {canInvite && <p className="text-sm text-slate">Les fonctions (PDG, Caissier…) et les mandats se gèrent dans <a className="font-semibold text-electric" href="#gouvernance/fonctions">Gouvernance</a>. L'administration technique ne se transmet que par la procédure de <a className="font-semibold text-electric" href="#gouvernance/securite">transfert</a>.</p>}
        <ul className="space-y-2" aria-label="Membres">
          {members.map((m) => (
            <li key={m.id} className="card flex flex-wrap items-center gap-3 p-3">
              <Avatar name={m.name} size={44} online={m.online} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{m.name} {m.id === user?.id && <span className="text-sm font-normal text-electric">(vous)</span>}</p>
                {m.email && (m.role !== 'guest' || isAdmin) ? <p className="truncate text-sm text-slate">{m.email}</p> : null}
                {(m.functions?.length || m.suspended) ? (
                  <p className="mt-0.5 flex flex-wrap gap-1">
                    {m.functions?.map((f) => <span key={f} className="badge bd-electric">{FN_LABEL[f]}</span>)}
                    {m.suspended && <span className="badge bd-danger">Compte suspendu</span>}
                  </p>
                ) : null}
                {m.createdAt && <p className="text-xs text-slate">Arrivé le {formatShortDate(m.createdAt)}</p>}
              </div>
              {isAdmin && m.id !== user?.id && m.role !== 'admin' ? (
                <select aria-label={`Rôle de ${m.name}`} className="field !w-auto" value={m.role} onChange={(e) => void setRole(m.id, e.target.value as Role)}>
                  {(['member', 'guest'] as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                </select>
              ) : <RoleChip role={m.role} />}
              {m.id !== user?.id && (
                <button className="btn btn-ghost btn-sm" onClick={() => go(`messages/dm/${m.id}`)} aria-label={`Écrire à ${m.name}`}><Icon name="chat" className="h-4 w-4" /> Écrire</button>
              )}
              {isAdmin && m.id !== user?.id && (
                <button className="rounded-lg p-2 text-slate hover:bg-red-50 hover:text-red-700" aria-label={`Retirer ${m.name}`} onClick={() => void remove(m.id, m.name)}><Icon name="trash" className="h-5 w-5" /></button>
              )}
            </li>
          ))}
        </ul>

        {canInvite && codes.code && (
          <CodeBox label="Code d'invitation — Fondateurs" code={codes.code} help="À donner à un nouveau fondateur : il pourra créer son compte avec ce code." expiresAt={codes.expiresAt} onRegenerate={isAdmin ? () => void regenerate('member') : undefined} />
        )}
        {isAdmin && codes.guestCode && (
          <CodeBox label="Code d'invitation — Invités internes" code={codes.guestCode} help="Pour un prestataire temporaire : accès limité aux projets où vous l'ajoutez." expiresAt={codes.guestExpiresAt} onRegenerate={() => void regenerate('guest')} />
        )}
        {isAdmin && <section className="card space-y-3 p-4" aria-labelledby="clients-h">
          <h2 id="clients-h" className="t-h4">Organisations clientes</h2>
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void createOrganization(); }}>
            <input className="field min-w-40 flex-1" placeholder="Nom de l'organisation" value={orgName} onChange={(e) => setOrgName(e.target.value)} required />
            <input className="field min-w-40 flex-1" type="email" placeholder="E-mail de contact" value={orgEmail} onChange={(e) => setOrgEmail(e.target.value)} required />
            <button className="btn btn-primary">Créer</button>
          </form>
          {organizations.map((o) => <div key={o.id} className="rounded-xl bg-mist p-3"><p className="font-bold">{o.name}</p><p className="text-sm text-slate">{o.contactEmail} · {o.memberCount} membre(s) · {o.projectCount} projet(s)</p><form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void inviteClient(o.id); }}><input className="field flex-1" type="email" placeholder="E-mail du client" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} required /><button className="btn btn-ghost btn-sm">Inviter</button></form></div>)}
        </section>}
        <button className="btn btn-ghost w-full md:w-auto" onClick={async () => { if (await confirm({ title: 'Se déconnecter ?', confirmLabel: 'Se déconnecter' })) logout(); }}>
          <Icon name="logout" className="h-4 w-4" /> Se déconnecter
        </button>
      </div>
    </div>
  );
}
