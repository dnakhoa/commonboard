// The tool that joins the conversation on a card. A comment is read by everyone on the board under
// the person's own name, so it asks for care the other tools don't.

import { z } from "zod";
import { addComment, listCardComments, MAX_COMMENT_LENGTH } from "@/server/comments";
import { listBoardPeople } from "@/server/sharing";
import { describeComments } from "./comments";
import { refuse } from "./context";
import { matchPerson } from "./people";
import { CARD } from "./read-tools";
import { tool } from "./tool";

export const commentOnCard = tool({
  name: "comment_on_card",
  title: "Comment on a card",
  description:
    "Posts a comment on a card in the person's name. Everyone on the board can read it and the people it mentions are told, so post only when the person asked for it, and only what they want said. Your own notes belong in the card's notes or in your answer.",
  input: z.object({
    card: CARD,
    text: z.string().min(1).max(MAX_COMMENT_LENGTH).describe("Plain text."),
    mention: z
      .array(z.string().min(1).max(320))
      .max(20)
      .optional()
      .describe("People on the board to tell about it, by name or email. read_board lists them."),
    reply_to: z.uuid().optional().describe("The id of the comment it answers, from read_card."),
  }),
  async run(context, { card: ref, text, mention = [], reply_to }) {
    const { db } = context;
    const card = await context.findCard(ref);
    if (card.archived) throw refuse(`"${card.title}" is archived. Restore it first with archive_card.`);
    // Everyone named is found before anything is posted: a comment can't be taken back quietly.
    const people = mention.length > 0 ? (await listBoardPeople(db, card.board.id)).people : [];
    const mentions = mention.map((name) => matchPerson(people, name).id);

    await addComment(db, card.id, text, { replyTo: reply_to, mentions });
    const [threads, { timeZone }] = await Promise.all([listCardComments(db, card.id), context.workspace()]);
    return { card: card.ref, title: card.title, ...describeComments(threads, timeZone) };
  },
});

export const COMMENT_TOOLS = [commentOnCard];
