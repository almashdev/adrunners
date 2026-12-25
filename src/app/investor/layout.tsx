// Every investor page, signed in or not, carries the AdRunners name at the top.
export default function InvestorFrame({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-black/10 bg-white">
        <div className="mx-auto w-full max-w-5xl px-4 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="AdRunners" className="h-7 w-auto" />
        </div>
      </header>
      {children}
    </>
  )
}
