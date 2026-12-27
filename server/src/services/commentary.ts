
import { prisma } from "../lib/prisma";
import { askGemini } from "./gemini";
import { broadcastCommentary } from "../websocket/socket";

export async function generateBallCommentary(ballId: string) {
  try {
    const ball = await prisma.ball.findUnique({
      where: { id: ballId },
      include: {
        match: true,
      },
    });

    if (!ball) {
      console.error("Commentary: Ball not found", ballId);
      return;
    }

    // Prepare facts only from actual database data.
    const facts = {
      teams: `${ball.match.teamA} vs ${ball.match.teamB}`,
      innings: ball.innings,
      over: ball.overNumber,
      ball: ball.ballInOver,
      batsmanRuns: ball.batsmanRuns,
      extras: ball.extras,
      totalRuns: ball.totalRuns,
      wickets: ball.wickets,
      legalDelivery: ball.legalDelivery,
    };

    const prompt = `
You are a professional cricket commentator.

Generate one short, exciting cricket commentary sentence.

Use ONLY these actual ball facts:
${JSON.stringify(facts)}

Rules:
- Never invent player names or match statistics.
- Mention runs and wickets accurately.
- If it is an extra delivery, mention that appropriately.
- Keep commentary under 30 words.
- Return only the commentary sentence.
`;

    const commentaryText = await askGemini(prompt);

    // Avoid creating duplicate commentary for the same ball.
    const commentary = await prisma.aICommentary.upsert({
      where: {
        ballId: ball.id,
      },
      update: {
        text: commentaryText,
      },
      create: {
        matchId: ball.matchId,
        ballId: ball.id,
        text: commentaryText,
      },
    });

    broadcastCommentary(commentary);

    console.log(
      `AI Commentary generated for ball ${ball.seq}: ${commentaryText}`
    );

    return commentary;
  } catch (error) {
    console.error(
      "AI Commentary generation failed:",
      error
    );
  }
}
