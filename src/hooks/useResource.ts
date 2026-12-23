import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../lib/api";

type Resource<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
};

export function useResource<T>(url: string): Resource<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api<T>(url)
      .then((result) => { if (active) setData(result); })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Impossible de charger ces informations.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [url, revision]);

  return { data, loading, error, refresh };
}

export function getApiErrorMessage(error: unknown) {
  if (error instanceof ApiError || error instanceof Error) return error.message;
  return "La demande n’a pas abouti. Veuillez réessayer.";
}
