// Shown while a board loads: the shape of a board, with nothing in it that could be mistaken for
// an empty one.
export default function BoardLoading() {
  return (
    <div role="status" aria-label="Loading the board" className="flex flex-col gap-4 px-4 pt-5 md:px-8 md:pt-7">
      <div className="flex flex-col gap-2">
        <span className="h-4 w-40 rounded bg-column" />
        <span className="h-8 w-64 rounded-lg bg-column" />
      </div>
      <div className="flex gap-[14px]">
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="h-[300px] min-w-[220px] flex-[1_1_250px] animate-pulse rounded-2xl bg-column motion-reduce:animate-none"
          />
        ))}
      </div>
    </div>
  );
}
