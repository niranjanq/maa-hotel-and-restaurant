import { createContext, useContext, type ReactNode } from 'react';

const SessionContext = createContext<{ session: unknown | null; ready: boolean }>({
  session: null,
  ready: true,
});

export const useRestaurantSession = () => useContext(SessionContext);

export function RestaurantSession({ children }: { children: ReactNode }) {
  return (
    <SessionContext.Provider value={{ session: null, ready: true }}>
      {children}
    </SessionContext.Provider>
  );
}
