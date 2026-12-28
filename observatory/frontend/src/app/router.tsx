import type { ComponentType } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { ShellLayout } from '@/app/layouts/ShellLayout';
import { RouteError } from '@/app/RouteError';
import { AuthGuard } from '@/features/auth/AuthGuard';


// Each page is a separate download, fetched only when visited. Heavy stations
// (3D sky, graph, lab) will not slow down the home page.
const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({
  Component: (await load()).default,
});

export const router = createBrowserRouter([
  {
    element: <ShellLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, lazy: page(() => import('@/features/home/pages/HomePage')) },
      { path: 'tonight', lazy: page(() => import('@/features/tonight/pages/TonightPage')) },
      { path: 'settings', lazy: page(() => import('@/features/settings/pages/SettingsPage')) },
      { path: 'objects', lazy: page(() => import('@/features/objects/pages/CatalogBrowsePage')) },
      { path: 'objects/:slug', lazy: page(() => import('@/features/objects/pages/ObjectPage')) },
      { path: 'login', lazy: page(() => import('@/features/auth/pages/LoginPage')) },
      {
        element: <AuthGuard />,
        children: [
          { path: 'ask', lazy: page(() => import('@/features/ask-the-sky/pages/AskPage')) },
        ],
      },
      { path: 'solar-system', lazy: page(() => import('@/engine/solar-system/pages/SolarSystemPage')) },
      { path: 'rabbit-hole', lazy: page(() => import('@/features/rabbit-hole/pages/GraphExplorerPage')) },
      { path: 'rabbit-hole/paths/:slug', lazy: page(() => import('@/features/rabbit-hole/pages/LearningPathPage')) },
      { path: 'rabbit-hole/:slug', lazy: page(() => import('@/features/rabbit-hole/pages/ConceptPage')) },
      { path: 'scale', lazy: page(() => import('@/features/rabbit-hole/pages/ScaleToolPage')) },
      { path: 'wonder', lazy: page(() => import('@/features/daily-wonder/pages/WonderFeedPage')) },
      { path: 'wonder/:slug', lazy: page(() => import('@/features/daily-wonder/pages/StoryPage')) },
      { path: '*', lazy: page(() => import('@/app/NotFoundPage')) },
      { path: 'events', lazy: page(() => import('@/features/events/pages/EventsPage')) },
      { path: 'notebook', lazy: page(() => import('@/features/notebook/pages/NotebookPage')) },
      { path: 'notebook/new', lazy: page(() => import('@/features/notebook/pages/NewEntryPage')) },
      { path: 'notebook/profile', lazy: page(() => import('@/features/notebook/pages/LearningProfilePage')) },
      { path: 'notebook/:id', lazy: page(() => import('@/features/notebook/pages/EntryDetailPage')) },
    ],
  },
]);