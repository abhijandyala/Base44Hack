import { createClient } from '@base44/sdk'

// Base44 convention: one shared client for the app.
// In the Base44-hosted app this file already exists; keep that one and delete this copy.
export const base44 = createClient({
  appId: import.meta.env.VITE_BASE44_APP_ID,
  requiresAuth: false,
})
