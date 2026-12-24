import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ApiError, onSessionEnd } from './lib/api.ts'
import { followOtherWindows, signedOut } from './lib/session.ts'
import { createAppRouter } from './router.tsx'
import './tokens.css'
import { ToastProvider } from './ui/toast.tsx'

const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: (failures, error) => failures < 2 && error instanceof ApiError && error.code === 'offline' } },
})
const router = createAppRouter(client)
// The session can end on any screen.
onSessionEnd(signedOut)
followOtherWindows()

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
)
