// The database refuses what a person can't do with an error written for them: 22023 for a value
// it won't take, P0002 for something out of reach, 55000 for a change that can't happen now.
// Actions show those words; every other failure is logged and gets a plain "Try again".

const REFUSALS = new Set(["22023", "P0002", "55000"]);

/** Whether `error` is one of the database's refusals, with words for the person in `message`. */
export function isRefusal(error: unknown): error is { code: string; message: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    REFUSALS.has(error.code) &&
    "message" in error &&
    typeof error.message === "string"
  );
}
