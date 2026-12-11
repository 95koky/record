import { createBrowserRouter, RouterProvider, type RouteObject } from 'react-router'

export default function AppRouter({ routes }: { routes: RouteObject[] }) {
  return <RouterProvider router={createBrowserRouter(routes)} />
}
