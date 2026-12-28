import { Link, Outlet } from 'react-router-dom';

/** Full-screen layout for the 3D sky (Section 8): almost no chrome. */
export function ImmersiveLayout() {
  return (
    <div className="fixed inset-0 bg-bg">
      <Outlet />
      <Link
        to="/"
        className="absolute left-4 top-[max(1rem,env(safe-area-inset-top))] rounded-xl border border-line/60 bg-surface/60 px-3 py-2 text-sm backdrop-blur-md"
      >
        ← Back
      </Link>
    </div>
  );
}