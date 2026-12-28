import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth';
import { ErrorNote, Logo } from '../ui';

export function ClientInvite({ token }: { token: string }) {
  const { acceptClientInvite } = useAuth();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { await acceptClientInvite({ token, name, password, consent }); }
    catch (err) { setError(err instanceof Error ? err.message : 'Invitation invalide.'); }
    finally { setBusy(false); }
  }
  return <main className="flex min-h-full items-center justify-center bg-navy px-4 py-10"><form onSubmit={submit} className="card w-full max-w-sm space-y-3 p-5 shadow-xl">
    <Logo className="mx-auto h-24" /><h1 className="text-lg font-bold">Rejoindre LinkLink</h1>
    <label className="block"><span className="label">Nom complet</span><input className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} required /></label>
    <label className="block"><span className="label">Mot de passe</span><input className="field mt-1" type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-5 w-5" checked={consent} onChange={(e) => setConsent(e.target.checked)} required /><span>J’accepte les conditions d’utilisation et la politique de confidentialité.</span></label>
    <ErrorNote>{error}</ErrorNote><button className="btn btn-primary w-full" disabled={busy || !consent}>{busy ? 'Création…' : 'Créer mon compte client'}</button>
  </form></main>;
}
