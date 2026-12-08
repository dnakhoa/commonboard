// Shown while a board loads: the shape of a board, with nothing in it that could be mistaken for
// an empty one.
export default function BoardLoading() {
  return (
    <div role="status" aria-label="Loading the board" className="flex flex-col gap-6 px-4 pt-4 md:px-8 md:pt-7">
      <div className="flex items-center gap-[14px]">
        <span className="hidden size-14 rounded-[18px] bg-lane md:block" />
        <span className="h-9 w-56 rounded-xl bg-lane" />
      </div>
      <div className="flex gap-4">
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="h-[300px] min-w-[220px] flex-[1_1_240px] animate-pulse rounded-lane bg-lane shadow-[inset_0_0_0_1px_var(--color-lane-line)] motion-reduce:animate-none max-md:[&:not(:first-child)]:hidden"
          />
        ))}
      </div>
    </div>
  );
}
