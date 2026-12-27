
import { Router, Request, Response } from "express";
import { Prisma, PredictionBucket, UserRole } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { authenticateToken, requireRole } from "../middleware/authMiddleware";

const router = Router();

// Create a prediction
router.post(
    "/:matchId/predictions",
    authenticateToken,
    requireRole(UserRole.FAN),
    async (req: Request, res: Response): Promise<void> => {
        try {
            const matchIdParam = req.params.matchId;

            if (typeof matchIdParam !== "string" || !matchIdParam.trim()) {
                res.status(400).json({ message: "Invalid match ID" });
                return;
            }

            const matchId: string = matchIdParam;
            const { innings, over, bucket } = req.body;

            if (!matchId || !Number.isInteger(innings) || innings < 1 ||
                !Number.isInteger(over) || over < 0 ||
                !Object.values(PredictionBucket).includes(bucket)) {
                res.status(400).json({ message: "Invalid prediction data" });
                return;
            }

            const match = await prisma.match.findUnique({
                where: { id: matchId },
            });

            if (!match || match.status !== "LIVE") {
                res.status(404).json({ message: "Live match not found" });
                return;
            }

            const existing = await prisma.prediction.findUnique({
                where: {
                    userId_matchId_innings_over: {
                        userId: req.user!.id,
                        matchId,
                        innings,
                        over,
                    },
                },
            });

            if (existing) {
                res.status(409).json({
                    message: "Prediction already submitted for this over",
                });
                return;
            }

            const latestBall = await prisma.ball.findFirst({
                where: { matchId, innings },
                orderBy: { seq: "desc" },
            });

            const currentOver = latestBall?.overNumber ?? 0;

            if (over <= currentOver) {
                res.status(409).json({
                    message: "Prediction is locked because the over has started",
                });
                return;
            }

            const prediction = await prisma.prediction.create({
                data: {
                    userId: req.user!.id,
                    matchId,
                    innings,
                    over,
                    bucket,
                },
            });

            res.status(201).json({
                message: "Prediction submitted successfully",
                prediction,
            });
        } catch (error) {
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === "P2002"
            ) {
                res.status(409).json({ message: "Prediction already submitted" });
                return;
            }

            console.error("Prediction error:", error);
            res.status(500).json({ message: "Failed to submit prediction" });
        }
    }
);


// Get Match Leaderboard
router.get(
    "/:matchId/leaderboard",
    async (req: Request, res: Response): Promise<void> => {
        try {
            const matchIdParam = req.params.matchId;

            if (typeof matchIdParam !== "string" || !matchIdParam.trim()) {
                res.status(400).json({ message: "Invalid match ID" });
                return;
            }

            const matchId = matchIdParam;

            const match = await prisma.match.findUnique({
                where: { id: matchId },
                select: { id: true },
            });

            if (!match) {
                res.status(404).json({ message: "Match not found" });
                return;
            }

            const predictions = await prisma.prediction.findMany({
                where: { matchId },
                select: {
                    userId: true,
                    points: true,
                    scoredAt: true,
                    user: {
                        select: {
                            name: true,
                        },
                    },
                },
            });

            const playerStats = new Map<
                string,
                {
                    userId: string;
                    name: string;
                    totalPoints: number;
                    correctPredictions: number;
                    totalPredictions: number;
                }
            >();

            for (const prediction of predictions) {
                const existing = playerStats.get(prediction.userId);

                if (existing) {
                    existing.totalPoints += prediction.points;
                    existing.totalPredictions += 1;

                    if (prediction.scoredAt && prediction.points === 10) {
                        existing.correctPredictions += 1;
                    }
                } else {
                    playerStats.set(prediction.userId, {
                        userId: prediction.userId,
                        name: prediction.user.name,
                        totalPoints: prediction.points,
                        correctPredictions:
                            prediction.scoredAt && prediction.points === 10 ? 1 : 0,
                        totalPredictions: 1,
                    });
                }
            }

            const sortedPlayers = Array.from(playerStats.values()).sort(
                (a, b) =>
                    b.totalPoints - a.totalPoints ||
                    b.correctPredictions - a.correctPredictions ||
                    a.name.localeCompare(b.name)
            );

            let currentRank = 0;
            let previousPoints: number | null = null;
            let previousCorrect: number | null = null;

            const leaderboard = sortedPlayers.map((player, index) => {
                if (
                    player.totalPoints !== previousPoints ||
                    player.correctPredictions !== previousCorrect
                ) {
                    currentRank = index + 1;
                }

                previousPoints = player.totalPoints;
                previousCorrect = player.correctPredictions;

                return {
                    rank: currentRank,
                    name: player.name,
                    totalPoints: player.totalPoints,
                    correctPredictions: player.correctPredictions,
                    totalPredictions: player.totalPredictions,
                };
            });

            res.status(200).json({
                matchId,
                leaderboard,
            });
        } catch (error) {
            console.error("Leaderboard error:", error);
            res.status(500).json({
                message: "Failed to fetch leaderboard",
            });
        }
    }
);


export default router;
