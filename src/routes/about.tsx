import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { z } from 'zod';

export const Route = createFileRoute('/about')({
  validateSearch: z.object({ lang: z.string().optional() }),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: '/',
      search: search.lang ? { lang: search.lang } : {},
      hash: 'about',
    });
  },
  component: AboutRedirect,
});

function AboutRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({ to: '/', hash: 'about', replace: true });
  }, [navigate]);
  return null;
}
