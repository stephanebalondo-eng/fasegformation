import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { ApiError, api, type ApiUser } from "../lib/api";

type AuthState = {
  user: ApiUser | null;
  loading: boolean;
  startupError: string | null;
  refresh: () => Promise<ApiUser | null>;
  signOut: () => Promise<void>;
  setUser: (user: ApiUser | null) => void;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const isPublicRoute =
    pathname === "/"
    || pathname === "/inscription"
    || pathname === "/equipe-dirigeante"
    || pathname === "/appels"
    || pathname.startsWith("/appels/")
    || pathname === "/actualites"
    || pathname.startsWith("/actualites/")
    || pathname === "/documents"
    || pathname.startsWith("/documents/")
    || pathname === "/services"
    || pathname.startsWith("/services/")
    || pathname === "/communauté"
    || pathname === "/communaut%C3%A9";
  const [user, setUser] = useState<ApiUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [startupError, setStartupError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const result = await api<{ user: ApiUser }>("/api/auth/me");
      setUser(result.user);
      setStartupError(null);
      return result.user;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setUser(null);
        setStartupError(null);
        return null;
      }
      throw error;
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (isPublicRoute) {
      setUser(null);
      setStartupError(null);
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    api<{ csrfToken: string }>("/api/auth/csrf")
      .then(() => active ? refresh() : null)
      .catch((error: unknown) => {
        if (active) setStartupError(error instanceof Error ? error.message : "Le service d’authentification est indisponible.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isPublicRoute, refresh]);

  const signOut = useCallback(async () => {
    await api("/api/auth/logout", { method: "POST" });
    setUser(null);
  }, []);

  const updateUser = useCallback((nextUser: ApiUser | null) => {
    setUser(nextUser);
    setStartupError(null);
  }, []);

  const value = useMemo(() => ({ user, loading, startupError, refresh, signOut, setUser: updateUser }), [user, loading, startupError, refresh, signOut, updateUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}

export function ProtectedLayout() {
  const { user, loading } = useAuth();
  if (loading) return <div className="route-loading" role="status">Vérification de la session…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

export function GuestLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="route-loading" role="status">Vérification de la session…</div>;
  if (user) return <Navigate to="/dashboard" replace />;
  return children;
}

export function RequireRole({ roles, children }: { roles: string[]; children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}
