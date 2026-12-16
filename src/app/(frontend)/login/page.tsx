'use client'

import dynamic from 'next/dynamic'

// Client-only so browser autofill extensions can't mutate server-rendered inputs
// before hydration (same approach as the home page).
const LoginLanding = dynamic(() => import('./login-landing'), {
  ssr: false,
  loading: () => (
    <main aria-busy="true" aria-label="Loading sign in" className="flex min-h-screen items-center justify-center bg-[#f8f9f6] dark:bg-[#181615] font-sans text-[#30362f] dark:text-[#F5F2EE]">
      <span className="h-10 w-10 rounded-full border-[8px] border-[#e9826b] dark:border-[#7C4539]" />
    </main>
  ),
})

export default function LoginPage() {
  return <LoginLanding />
}
