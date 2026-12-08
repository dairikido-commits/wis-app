"use client";

import { useEffect, useState } from "react";
import { createClient } from "../../lib/supabase/client";

export type ProductionGenre = {
  id: string;
  show_name: string;
  genre_name: string;
};
type Access = {
  state: "loading" | "signed-out" | "loaded" | "error";
  genres: ProductionGenre[];
};

export function useProductionGenres(enabled = true): Access {
  const [access, setAccess] = useState<Access>({
    state: "loading",
    genres: [],
  });

  useEffect(() => {
    if (!enabled) return;
    const db = createClient();
    let active = true;
    let version = 0;
    let userId: string | undefined;
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event, session) => {
      const nextId = session?.user.id;
      if (event !== "INITIAL_SESSION" && nextId === userId) return;
      userId = nextId;
      const request = ++version;
      if (!nextId) {
        setAccess({ state: "signed-out", genres: [] });
        return;
      }
      setAccess({ state: "loading", genres: [] });
      window.setTimeout(async () => {
        if (!active || request !== version) return;
        try {
          const { data, error } = await db.rpc("wis_production_genres");
          if (error || !Array.isArray(data)) throw error;
          if (active && request === version)
            setAccess({ state: "loaded", genres: data });
        } catch {
          if (active && request === version)
            setAccess({ state: "error", genres: [] });
        }
      }, 0);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [enabled]);

  return access;
}
