// Every page but Home has nothing on the sky above its window. Matching them here (rather than
// leaving it to default.tsx) clears Home's head when someone moves on from Home in the app.
export default function NoHead() {
  return null;
}
