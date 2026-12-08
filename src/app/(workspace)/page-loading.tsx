// Shown while a workspace page reads its data: the page's frame with its heading's space kept.
// Each page that reads data has its own boundary, so moving between pages shows this at once.
export function PageLoading() {
  return (
    <div aria-busy="true" className="flex w-full max-w-[1080px] flex-col gap-6 px-4 pt-5 md:px-12 md:pt-10">
      <span className="sr-only">Loading…</span>
      <div className="h-[30px] w-48 rounded-lg bg-column md:h-9" />
      <div className="h-[54px] rounded-[14px] bg-column" />
    </div>
  );
}
