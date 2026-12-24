import { Loading, SkeletonCards, SkeletonTable, SkeletonTitle } from '@/features/site/Skeleton'

// Every staff page shows its shape at once while the data loads (a title, a table, a few cards).
export default function StaffLoading() {
  return (<Loading label="Loading the page"><SkeletonTitle /><div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"><SkeletonTable /><SkeletonCards n={3} /></div></Loading>)
}
