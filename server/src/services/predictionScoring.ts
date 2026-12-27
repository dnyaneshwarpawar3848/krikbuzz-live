
import { PredictionBucket } from "@prisma/client";
import { prisma } from "../lib/prisma";

export async function scoreCompletedOver(
  matchId: string,
  innings: number,
  overNumber: number
) {
  return prisma.$transaction(async (tx) => {
    // Count only legal deliveries
    const legalBalls = await tx.ball.count({
      where: {
        matchId,
        innings,
        overNumber,
        legalDelivery: true,
      },
    });

    // Score only after exactly 6 legal deliveries
    if (legalBalls !== 6) {
      return {
        scored: false,
        reason: "Over is not complete",
      };
    }

    // Calculate total runs in this over
    const result = await tx.ball.aggregate({
      where: {
        matchId,
        innings,
        overNumber,
      },
      _sum: {
        totalRuns: true,
      },
    });

    const actualRuns = result._sum.totalRuns ?? 0;

    // Determine actual bucket
    let actualBucket: PredictionBucket;

    if (actualRuns <= 5) {
      actualBucket = PredictionBucket.ZERO_TO_FIVE;
    } else if (actualRuns <= 10) {
      actualBucket = PredictionBucket.SIX_TO_TEN;
    } else {
      actualBucket = PredictionBucket.ELEVEN_PLUS;
    }

    // Find predictions that have not been scored yet
    const predictions = await tx.prediction.findMany({
      where: {
        matchId,
        innings,
        over: overNumber,
        scoredAt: null,
      },
    });

    let scoredCount = 0;

    for (const prediction of predictions) {
      const buckets = [
        PredictionBucket.ZERO_TO_FIVE,
        PredictionBucket.SIX_TO_TEN,
        PredictionBucket.ELEVEN_PLUS,
      ];

      const predictedIndex = buckets.indexOf(prediction.bucket);
      const actualIndex = buckets.indexOf(actualBucket);

      const difference = Math.abs(predictedIndex - actualIndex);

      const points =
        difference === 0 ? 10 :
        difference === 1 ? 3 :
        0;

      // Conditional update prevents duplicate scoring
      const update = await tx.prediction.updateMany({
        where: {
          id: prediction.id,
          scoredAt: null,
        },
        data: {
          actualRuns,
          points,
          scoredAt: new Date(),
        },
      });

      scoredCount += update.count;
    }

    return {
      scored: true,
      actualRuns,
      actualBucket,
      scoredCount,
    };
  });
}
