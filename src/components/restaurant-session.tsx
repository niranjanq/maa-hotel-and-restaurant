import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
const SessionContext = createContext<{ session: Session | null; ready: boolean }>({ session: null, ready: false });
export const useRestaurantSession = () => useContext(SessionContext);
export function RestaurantSession({ children }: { children: ReactNode }) {
 const [session, setSession] = useState<Session | null>(null); const [ready, setReady] = useState(false); const router = useRouter(); const queryClient = useQueryClient();
 useEffect(() => {
  const { data: { subscription } } = supabase.auth.onAuthStateChange((event, current) => {
   setSession(current); setReady(true);
   if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT' && event !== 'USER_UPDATED') return;
   void router.invalidate(); if (event !== 'SIGNED_OUT') void queryClient.invalidateQueries();
  });
  return () => subscription.unsubscribe();
 }, [router, queryClient]);
 return <SessionContext.Provider value={{ session, ready }}>{children}</SessionContext.Provider>;
}
