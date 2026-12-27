
import { Router } from "express";
import { UserRole } from "@prisma/client";
import { prisma } from "../lib/prisma";
import {
    authenticateToken,
    requireRole,
} from "../middleware/authMiddleware";
import { broadcastBall } from "../websocket/socket";
import { scoreCompletedOver } from "../services/predictionScoring";
import { generateBallCommentary } from "../services/commentary";

const router = Router();

const simulators = new Map<string, NodeJS.Timeout>();

async function generateNextBall(matchId: string) {
    const match = await prisma.match.findUnique({
        where: { id: matchId },
    });

    if (!match || match.status !== "LIVE") {
        return null;
    }

    const ball = await prisma.$transaction(async (tx) => {
        const legalBallCount = await tx.ball.count({
            where: {
                matchId,
                innings: match.currentInnings,
                legalDelivery: true,
            },
        });

        const lastBall = await tx.ball.findFirst({
            where: { matchId },
            orderBy: { seq: "desc" },
            select: { seq: true },
        });

        const wicketResult = await tx.ball.aggregate({
            where: {
                matchId,
                innings: match.currentInnings,
            },
            _sum: { wickets: true },
        });

        const currentWickets = wicketResult._sum.wickets ?? 0;

        const runOptions = [0, 1, 1, 2, 3, 4, 4, 6];
        const batsmanRuns =
            runOptions[Math.floor(Math.random() * runOptions.length)] ?? 0;

        const wickets =
            currentWickets < 10 && Math.random() < 0.05 ? 1 : 0;

        return tx.ball.create({
            data: {
                matchId,
                seq: (lastBall?.seq ?? 0) + 1,
                innings: match.currentInnings,
                overNumber: Math.floor(legalBallCount / 6) + 1,
                ballInOver: (legalBallCount % 6) + 1,
                batsmanRuns,
                extras: 0,
                totalRuns: batsmanRuns,
                wickets,
                extraType: null,
                legalDelivery: true,
            },
        });
    });


    broadcastBall(ball);

    // Generate AI commentary only for important match events.
    // This helps reduce Gemini API quota consumption.
    const isBoundary = ball.batsmanRuns === 4 || ball.batsmanRuns === 6;
    const isWicket = ball.wickets > 0;
    const isOverComplete =
        ball.legalDelivery && ball.ballInOver === 6;

    if (isBoundary || isWicket || isOverComplete) {
        void generateBallCommentary(ball.id).catch((error) => {
            console.error("AI Commentary failed:", error);
        });
    }

    void scoreCompletedOver(
        ball.matchId,
        ball.innings,
        ball.overNumber
    )
        .then((result) => {
            if (result.scored) {
                console.log("Simulator prediction scoring:", result);
            }
        })
        .catch((error) => {
            console.error("Simulator scoring failed:", error);
        });

    console.log(
        `Simulator: Ball ${ball.seq}, Runs ${ball.totalRuns}, Wickets ${ball.wickets}`
    );

    return ball;
}

router.post(
    "/:matchId/simulate",
    authenticateToken,
    requireRole(UserRole.ADMIN),
    async (req, res): Promise<void> => {
        const matchId = req.params.matchId;

        if (typeof matchId !== "string" || !matchId.trim()) {
            res.status(400).json({ message: "Invalid match ID" });
            return;
        }

        try {
            const match = await prisma.match.findUnique({
                where: { id: matchId },
            });

            if (!match) {
                res.status(404).json({ message: "Match not found" });
                return;
            }

            if (match.status !== "LIVE") {
                res.status(400).json({
                    message: "Simulator requires a LIVE match",
                });
                return;
            }

            if (simulators.has(matchId)) {
                res.status(200).json({
                    message: "Simulator is already running",
                    matchId,
                });
                return;
            }

            let isGenerating = false;
            let timer: NodeJS.Timeout;

            timer = setInterval(() => {
                if (isGenerating) return;

                isGenerating = true;

                void generateNextBall(matchId)
                    .then((ball) => {
                        if (!ball) {
                            clearInterval(timer);
                            simulators.delete(matchId);
                            console.log(`Simulator stopped for ${matchId}`);
                        }
                    })
                    .catch((error) => {
                        console.error("Simulator ball generation failed:", error);
                    })
                    .finally(() => {
                        isGenerating = false;
                    });
            }, 3000);

            simulators.set(matchId, timer);

            res.status(200).json({
                message: "Automatic ball simulator started",
                matchId,
                interval: "3 seconds",
            });
        } catch (error) {
            console.error("Failed to start simulator:", error);

            res.status(500).json({
                message: "Failed to start simulator",
            });
        }
    }
);

export default router;
