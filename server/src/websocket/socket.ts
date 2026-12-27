
import { Server } from "http";
import {
  WebSocket,
  WebSocketServer,
} from "ws";
import { prisma } from "../lib/prisma";
import type { Ball, AICommentary } from "@prisma/client";

type ClientConnection = {
  ws: WebSocket;
  matchId: string;
  lastSentSeq: number;
  replaying: boolean;
  pendingBalls: Ball[];
};

const wss = new WebSocketServer({ noServer: true });

const clients = new Map<string, Set<ClientConnection>>();

function sendBall(client: ClientConnection, ball: Ball) {
  if (client.ws.readyState !== WebSocket.OPEN) {
    return;
  }

  if (ball.seq <= client.lastSentSeq) {
    return;
  }

  client.ws.send(
    JSON.stringify({
      type: "ball",
      data: ball,
    })
  );

  client.lastSentSeq = ball.seq;
}

async function handleConnection(
  ws: WebSocket,
  matchId: string,
  since: number
) {
  const client: ClientConnection = {
    ws,
    matchId,
    lastSentSeq: since,
    replaying: true,
    pendingBalls: [],
  };

  if (!clients.has(matchId)) {
    clients.set(matchId, new Set());
  }

  // Register client before replay to avoid missing new balls
  clients.get(matchId)!.add(client);

  ws.on("close", () => {
    clients.get(matchId)?.delete(client);

    if (clients.get(matchId)?.size === 0) {
      clients.delete(matchId);
    }
  });

  try {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      ws.close(1008, "Match not found");
      return;
    }

    // Replay missed balls from database
    const balls = await prisma.ball.findMany({
      where: {
        matchId,
        seq: {
          gt: since,
        },
      },
      orderBy: {
        seq: "asc",
      },
    });

    for (const ball of balls) {
      sendBall(client, ball);
    }

    // Send balls received while replay was running
    client.pendingBalls.sort((a, b) => a.seq - b.seq);

    for (const ball of client.pendingBalls) {
      sendBall(client, ball);
    }

    client.pendingBalls = [];
    client.replaying = false;

  } catch (error) {
    console.error("WebSocket replay failed:", error);
    ws.close(1011, "Replay failed");
  }
}

// Attach WebSocket to HTTP server
export function attachWebSocket(server: Server) {
  server.on("upgrade", (request, socket, head) => {
    try {
      const url = new URL(
        request.url ?? "/",
        `http://${request.headers.host}`
      );

      if (url.pathname !== "/ws") {
        socket.destroy();
        return;
      }

      const matchId = url.searchParams.get("matchId");
      const sinceValue = url.searchParams.get("since") ?? "0";
      const since = Number(sinceValue);

      if (
        !matchId ||
        !Number.isInteger(since) ||
        since < 0
      ) {
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        void handleConnection(ws, matchId, since);
      });

    } catch (error) {
      console.error("WebSocket upgrade failed:", error);
      socket.destroy();
    }
  });
}

// Broadcast a new ball to connected users
export function broadcastBall(ball: Ball) {
  const matchClients = clients.get(ball.matchId);

  if (!matchClients) {
    return;
  }

  for (const client of matchClients) {
    if (client.replaying) {
      client.pendingBalls.push(ball);
    } else {
      sendBall(client, ball);
    }
  }
}



export type ChatBroadcastMessage = {
  id: string;
  matchId: string;
  userId: string;
  text: string;
  createdAt: Date;
  user: {
    name: string;
  };
};

// Broadcast a chat message to all connected users of a match
export function broadcastChatMessage(message: ChatBroadcastMessage) {
  const matchClients = clients.get(message.matchId);

  if (!matchClients) {
    return;
  }

  const payload = JSON.stringify({
    type: "chat",
    data: message,
  });

  for (const client of matchClients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}



// Broadcast AI commentary to all connected users of a match
export function broadcastCommentary(commentary: AICommentary) {
  const matchClients = clients.get(commentary.matchId);

  if (!matchClients) {
    return;
  }

  const payload = JSON.stringify({
    type: "commentary",
    data: commentary,
  });

  for (const client of matchClients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}
