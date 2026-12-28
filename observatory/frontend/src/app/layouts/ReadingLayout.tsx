import { Outlet } from 'react-router-dom';

/** Narrow, comfortable column for long text (concept pages, stories). */
export function ReadingLayout() {
  return (
    <article className="mx-auto max-w-prose px-4 py-10">
      <Outlet />
    </article>
  );
}