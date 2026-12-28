import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { isSignedIn, useAuthStore } from '@/state/authStore';

/** Routes below this never render (or fire requests) without a valid session. */
export function AuthGuard() {
  const signedIn = useAuthStore((s) => isSignedIn(s));
  const { pathname } = useLocation();
  if (!signedIn) return <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />;
  return <Outlet />;
}