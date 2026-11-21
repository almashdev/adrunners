import { Bar, Loading, SkeletonCards, SkeletonTitle } from '@/features/site/Skeleton'

// The page's shape while its data loads: a title, a summary card and the rows below it.
export default function RouteLoading() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <Loading label="Loading your page"><SkeletonTitle /><div className="mb-5 rounded-2xl border border-border bg-white p-6"><Bar w="w-1/3" h="h-5" /><div className="mt-4 space-y-3"><Bar /><Bar w="w-5/6" /><Bar w="w-2/3" /></div></div><SkeletonCards n={2} /></Loading>
    </main>
  )
}
