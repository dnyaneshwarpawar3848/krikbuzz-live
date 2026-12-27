
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { prisma } from "./lib/prisma";
import { createServer } from "http";
import { attachWebSocket, broadcastBall } from "./websocket/socket";
import { Prisma } from "@prisma/client";

import authRouter from "./routes/auth";
import predictionRouter from "./routes/predictions";
import chatRouter from "./routes/chat";
import askRouter from "./routes/ask";
import simulatorRouter from "./routes/simulator";

import {
  authenticateToken,
  requireRole,
} from "./middleware/authMiddleware";

import { scoreCompletedOver } from "./services/predictionScoring";

dotenv.config();

const app = express();

// CORS configuration
// Local development: CLIENT_URL=http://localhost:5173
// Production: CLIENT_URL=https://your-frontend-domain.com
// Multiple origins can be comma-separated.
const allowedOrigins = (
  process.env.CLIENT_URL || "http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header (e.g. server-to-server).
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Not allowed by CORS"));
    },
  })
);

app.use(express.json({ limit: "100kb" }));

// API Routes
app.use("/api/auth", authRouter);
app.use("/api/matches", predictionRouter);
app.use("/api/matches", chatRouter);
app.use("/api/matches", askRouter);
app.use("/api/matches", simulatorRouter);

// Health Check API
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// Database Connection Test API
app.get("/api/db-health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.json({
      status: "ok",
      database: "connected",
    });
  } catch (error) {
    console.error("Database connection failed:", error);

    res.status(500).json({
      status: "error",
      database: "disconnected",
    });
  }
});

// Get All Matches API
app.get("/api/matches", async (req, res) => {
  try {
    const matches = await prisma.match.findMany({
      orderBy: {
        createdAt: "desc",
      },
    });

    res.json({ matches });
  } catch (error) {
    console.error("Failed to fetch matches:", error);

    res.status(500).json({
      error: "Failed to fetch matches",
    });
  }
});

// Create Demo Match API (ADMIN only)
app.post(
  "/api/matches/demo",
  authenticateToken,
  requireRole("ADMIN"),
  async (req, res) => {
    try {
      const match = await prisma.match.upsert({
        where: {
          id: "demo",
        },
        update: {},
        create: {
          id: "demo",
          title: "India vs Australia - Live Demo",
          teamA: "India",
          teamB: "Australia",
          status: "LIVE",
          currentInnings: 1,
        },
      });

      res.status(201).json({
        message: "Demo match created successfully",
        match,
      });
    } catch (error) {
      console.error("Failed to create demo match:", error);

      res.status(500).json({
        error: "Failed to create demo match",
      });
    }
  }
);


// Get Match Balls API
app.get("/api/matches/:id/balls", async (req, res) => {
  try {
    const matchIdParam = req.params.id;

    if (typeof matchIdParam !== "string") {
      return res.status(400).json({
        error: "Invalid match ID",
      });
    }

    const matchId: string = matchIdParam;
    const since = Number(req.query.since ?? 0);

    if (!Number.isInteger(since) || since < 0) {
      return res.status(400).json({
        error: "Invalid sequence number",
      });
    }

    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      return res.status(404).json({
        error: "Match not found",
      });
    }

    const balls = await prisma.ball.findMany({
      where: {
        matchId,
        seq: { gt: since },
      },
      orderBy: { seq: "asc" },
    });

    res.json({
      matchId,
      balls,
    });
  } catch (error) {
    console.error("Failed to fetch match balls:", error);

    res.status(500).json({
      error: "Failed to fetch match balls",
    });
  }
});


// Add Ball API (ADMIN only)
app.post(
  "/api/matches/:id/balls",
  authenticateToken,
  requireRole("ADMIN"),
  async (req, res) => {
    try {
      const matchIdParam = req.params.id;

if (typeof matchIdParam !== "string") {
  return res.status(400).json({
    error: "Invalid match ID",
  });
}

const matchId: string = matchIdParam;

      const {
        innings,
        overNumber,
        ballInOver,
        batsmanRuns,
        extras,
        wickets,
        extraType,
        legalDelivery,
      } = req.body;

      // Validate input
      if (
        !Number.isInteger(innings) || innings < 1 ||
        !Number.isInteger(overNumber) || overNumber < 1 ||
        !Number.isInteger(ballInOver) || ballInOver < 1 ||
        !Number.isInteger(batsmanRuns) || batsmanRuns < 0 ||
        !Number.isInteger(extras) || extras < 0 ||
        !Number.isInteger(wickets) || wickets < 0 ||
        (legalDelivery !== undefined &&
          typeof legalDelivery !== "boolean")
      ) {
        return res.status(400).json({
          error: "Invalid ball data",
        });
      }

      const match = await prisma.match.findUnique({
        where: { id: matchId },
      });

      if (!match) {
        return res.status(404).json({
          error: "Match not found",
        });
      }

      const totalRuns = batsmanRuns + extras;

      const ball = await (async () => {
        for (let attempt = 1; attempt <= 5; attempt++) {
          try {
            return await prisma.$transaction(
              async (tx) => {
                const lastBall = await tx.ball.findFirst({
                  where: { matchId },
                  orderBy: { seq: "desc" },
                  select: { seq: true },
                });

                const nextSeq = (lastBall?.seq ?? 0) + 1;

                return tx.ball.create({
                  data: {
                    matchId,
                    seq: nextSeq,
                    innings,
                    overNumber,
                    ballInOver,
                    batsmanRuns,
                    extras,
                    totalRuns,
                    wickets,
                    extraType: extraType ?? null,
                    legalDelivery: legalDelivery ?? true,
                  },
                });
              },
              {
                isolationLevel:
                  Prisma.TransactionIsolationLevel.Serializable,
              }
            );
          } catch (error) {
            const isRetryable =
              error instanceof Prisma.PrismaClientKnownRequestError &&
              error.code === "P2034";

            if (!isRetryable || attempt === 5) {
              throw error;
            }

            console.log(
              `Retrying ball creation: attempt ${attempt + 1}`
            );
          }
        }

        throw new Error("Failed to create ball after 5 attempts");
      })();

      // Broadcast ball to connected WebSocket clients
      broadcastBall(ball);

      // Score predictions in the background
      if (ball.legalDelivery) {
        void scoreCompletedOver(
          ball.matchId,
          ball.innings,
          ball.overNumber
        )
          .then((result) => {
            if (result.scored) {
              console.log(
                "Prediction scoring completed:",
                result
              );
            }
          })
          .catch((error) => {
            console.error(
              "Prediction scoring failed:",
              error
            );
          });
      }

      res.status(201).json({
        message: "Ball added successfully",
        ball,
      });
    } catch (error) {
      console.error("Failed to add ball:", error);

      res.status(500).json({
        error: "Failed to add ball",
      });
    }
  }
);

// Get Live Score API
app.get("/api/matches/:id/score", async (req, res) => {
  try {
    const matchId = req.params.id;

    const match = await prisma.match.findUnique({
      where: {
        id: matchId,
      },
    });

    if (!match) {
      return res.status(404).json({
        error: "Match not found",
      });
    }

    const balls = await prisma.ball.findMany({
      where: {
        matchId,
        innings: match.currentInnings,
      },
      orderBy: {
        seq: "asc",
      },
    });

    const totalRuns = balls.reduce(
      (sum, ball) => sum + ball.totalRuns,
      0
    );

    const totalWickets = balls.reduce(
      (sum, ball) => sum + ball.wickets,
      0
    );

    const legalBalls = balls.filter(
      (ball) => ball.legalDelivery
    ).length;

    const completedOvers = Math.floor(legalBalls / 6);
    const remainingBalls = legalBalls % 6;

    const overs = `${completedOvers}.${remainingBalls}`;

    const runRate =
      legalBalls > 0
        ? Number((totalRuns / (legalBalls / 6)).toFixed(2))
        : 0;

    res.json({
      matchId,
      match: match.title,
      innings: match.currentInnings,
      score: `${totalRuns}/${totalWickets}`,
      totalRuns,
      totalWickets,
      overs,
      legalBalls,
      runRate,
    });
  } catch (error) {
    console.error("Failed to calculate live score:", error);

    res.status(500).json({
      error: "Failed to calculate live score",
    });
  }
});

// Create HTTP Server
const server = createServer(app);

// Attach WebSocket Server
attachWebSocket(server);

// Start Server
const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`Krikbuzz API running on port ${PORT}`);
  console.log(`WebSocket Server ready on port ${PORT}`);
});
