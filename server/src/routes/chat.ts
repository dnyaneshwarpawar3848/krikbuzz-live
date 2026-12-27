
import { Router, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import {
    authenticateToken,
    requireRole,
} from "../middleware/authMiddleware";
import { UserRole } from "@prisma/client";
import { broadcastChatMessage } from "../websocket/socket";
import { moderateChatMessage } from "../services/moderation";

const router = Router();

// In-memory rate limiter: maximum 5 messages per 10 seconds per user
const messageTimestamps = new Map<string, number[]>();

function checkRateLimit(userId: string): boolean {
    const now = Date.now();
    const windowMs = 10_000;

    const recentMessages = (
        messageTimestamps.get(userId) ?? []
    ).filter((time) => now - time < windowMs);

    if (recentMessages.length >= 5) {
        messageTimestamps.set(userId, recentMessages);
        return false;
    }

    recentMessages.push(now);
    messageTimestamps.set(userId, recentMessages);

    return true;
}

// Temporary basic moderation.
// Replace this with an AI moderation provider before submission.
function moderateMessage(text: string): boolean {
    const blockedPatterns = [
        /\b(idiot|stupid|moron)\b/i,
        /https?:\/\//i,
    ];

    return !blockedPatterns.some((pattern) => pattern.test(text));
}

// Send a chat message
router.post(
    "/:matchId/chat",
    authenticateToken,
    requireRole(UserRole.FAN),
    async (req: Request, res: Response): Promise<void> => {
        try {
            const matchId = req.params.matchId;

            if (typeof matchId !== "string" || !matchId.trim()) {
                res.status(400).json({ message: "Invalid match ID" });
                return;
            }

            const text =
                typeof req.body.text === "string"
                    ? req.body.text.trim()
                    : "";

            if (!text || text.length > 500) {
                res.status(400).json({
                    message: "Message must contain 1 to 500 characters",
                });
                return;
            }

            const match = await prisma.match.findUnique({
                where: { id: matchId },
                select: { id: true },
            });

            if (!match) {
                res.status(404).json({ message: "Match not found" });
                return;
            }

            let isAllowed: boolean;

            try {
                isAllowed = await moderateChatMessage(text);
            } catch (error) {
                console.error("AI moderation failed:", error);

                res.status(503).json({
                    message: "AI moderation is temporarily unavailable",
                });
                return;
            }

            if (!isAllowed) {
                res.status(422).json({
                    message: "Message rejected by AI moderation",
                });
                return;
            }

            if (!checkRateLimit(req.user!.id)) {
                res.status(429).json({
                    message: "Maximum 5 messages allowed in 10 seconds",
                });
                return;
            }

            const message = await prisma.chatMessage.create({
                data: {
                    userId: req.user!.id,
                    matchId,
                    text,
                },
                include: {
                    user: {
                        select: {
                            name: true,
                        },
                    },
                },
            });

            broadcastChatMessage(message);

            res.status(201).json({
                message: "Chat message sent successfully",
                data: message,
            });
        } catch (error) {
            console.error("Chat message error:", error);
            res.status(500).json({
                message: "Failed to send chat message",
            });
        }
    }
);

// Get chat messages
router.get(
    "/:matchId/chat",
    authenticateToken,
    async (req: Request, res: Response): Promise<void> => {
        try {
            const matchId = req.params.matchId;

            if (typeof matchId !== "string" || !matchId.trim()) {
                res.status(400).json({ message: "Invalid match ID" });
                return;
            }

            const messages = await prisma.chatMessage.findMany({
                where: { matchId },
                include: {
                    user: {
                        select: {
                            name: true,
                        },
                    },
                },
                orderBy: {
                    createdAt: "desc",
                },
                take: 50,
            });

            res.status(200).json({
                matchId,
                messages: messages.reverse(),
            });
        } catch (error) {
            console.error("Chat fetch error:", error);
            res.status(500).json({
                message: "Failed to fetch chat messages",
            });
        }
    }
);

export default router;
