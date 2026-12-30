import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, getToken, setToken, setUnauthorizedHandler } from './api';
import { clearLocalFiles } from './fileCache';
import type { User } from './types';

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { name: string; email: string; password: string; inviteCode: string; consent: boolean; bootstrapSecret?: string }) => Promise<void>;
  acceptClientInvite: (input: { token: string; name: string; password: string; consent: boolean }) => Promise<void>;
  setUser: (u: User) => void;
  /** Recharge le profil, les fonctions et les capacités (après un changement de fonction, de mandat ou de rôle). */
  refreshMe: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(() => getToken() !== null);

  // Session expirée : on garde les copies locales des fichiers (comme WhatsApp, elles restent sur l'appareil).
  const expire = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);
  // Déconnexion volontaire : on efface aussi les fichiers de l'équipe gardés sur cet appareil (ordinateur partagé).
  const logout = useCallback(() => {
    void clearLocalFiles();
    expire();
  }, [expire]);

  useEffect(() => {
    setUnauthorizedHandler(expire);
    return () => setUnauthorizedHandler(null);
  }, [expire]);

  const refreshMe = useCallback(async () => {
    const r = await api<{ user: User; can?: User['can'] }>('/me');
    setUser({ ...r.user, can: r.can });
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    let stopped = false;
    // Au réveil du serveur (offre gratuite) ou de la base, /me peut échouer un instant : on réessaie au lieu de renvoyer à la connexion.
    // Seul un 401 (session réellement invalide) déconnecte ; il est traité par le gestionnaire.
    (async () => {
      for (let attempt = 0; attempt < 8 && !stopped; attempt++) {
        try {
          const r = await api<{ user: User; can?: User['can'] }>('/me');
          if (!stopped) setUser({ ...r.user, can: r.can });
          break;
        } catch (e) {
          const transient = e instanceof ApiError && (e.status === 0 || e.status >= 500);
          if (!transient) break;
          await new Promise((res) => setTimeout(res, 4000));
        }
      }
      if (!stopped) setLoading(false);
    })();
    return () => {
      stopped = true;
    };
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      logout,
      setUser,
      refreshMe,
      login: async (email, password) => {
        const r = await api<{ token: string; user: User }>('/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        setToken(r.token);
        setUser(r.user);
        void api<{ user: User; can?: User['can'] }>('/me').then((m) => setUser({ ...m.user, can: m.can })).catch(() => {});
      },
      register: async (input) => {
        const r = await api<{ token: string; user: User }>('/auth/register', {
          method: 'POST',
          body: input,
        });
        setToken(r.token);
        setUser(r.user);
        void api<{ user: User; can?: User['can'] }>('/me').then((m) => setUser({ ...m.user, can: m.can })).catch(() => {});
      },
      acceptClientInvite: async (input) => {
        const r = await api<{ token: string; user: User }>('/auth/client-accept', { method: 'POST', body: input });
        setToken(r.token);
        setUser(r.user);
      },
    }),
    [user, loading, logout, refreshMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>');
  return ctx;
}
