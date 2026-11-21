import { Loading, SkeletonCards, SkeletonTable, SkeletonTitle } from '@/features/site/Skeleton'

// Every staff page shows its shape at once while the data loads (a title, a table, a few cards).
export default function StaffLoading() {
  return (<Loading label="Loading the page"><SkeletonTitle /><div className="grid gap-5 lg:grid-cols-[2fr_1fr]"><SkeletonTable /><SkeletonCards n={3} /></div></Loading>)
}
