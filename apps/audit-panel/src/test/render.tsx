import { render } from '@testing-library/react';
import { createMemoryRouter, matchRoutes, RouterProvider } from 'react-router';
import { routes } from '../router';

/** Renders the real route tree at `path`; returns the router to inspect navigation. */
export function renderRoute(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

/**
 * Imports the lazy modules of the routes that match `path` (the signed-in frame
 * and the page), so that a spec's first test does not pay for them: under
 * coverage, on a machine busy with other suites, that first import can take
 * seconds of the test's own time. Call it in a beforeAll; the render that
 * follows finds them loaded.
 */
export async function loadRoute(path: string) {
  for (const { route } of matchRoutes(routes, path) ?? []) {
    if (typeof route.lazy === 'function') await route.lazy();
  }
}
