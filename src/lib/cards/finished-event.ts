/** Fired when Search finishes a card, so the board showing drops its petals as for a drag. */
export const CARD_FINISHED_EVENT = "commonboard:card-finished";

export type CardFinished = { cardId: string; columnId: string };
