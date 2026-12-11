/** Two soft rings that spread from a round tick when a card is done (.done-ripple in globals.css). */
export function DoneRipple() {
  return (
    <span className="done-ripple" aria-hidden="true">
      <i />
      <i />
    </span>
  );
}
