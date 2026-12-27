# Krikbuzz Live – System Architecture

## 1. Project Overview

Krikbuzz Live is a real-time cricket match centre with AI-powered features. It provides live scores, ball-by-ball updates, predictions, leaderboard, fan chat, and AI-based match question answering.

The application uses a React frontend, Node.js backend, PostgreSQL database, WebSockets, and Google Gemini AI.

## 2. Technology Stack

### Frontend
- React
- TypeScript
- Vite
- CSS
- WebSocket Client

### Backend
- Node.js
- Express.js
- TypeScript
- WebSocket (`ws`)
- JWT Authentication
- bcrypt Password Hashing

### Database
- PostgreSQL
- Prisma ORM

### AI Integration
- Google Gemini API
- AI-powered chat moderation
- AI match question answering
- AI ball commentary

## 3. High-Level Architecture

```text
              USERS
                |
                v
       REACT FRONTEND
         (Vite + TS)
                |
        HTTP REST APIs
                |
                v
       EXPRESS BACKEND
          (Node.js)
                |
      +---------+---------+
      |         |         |
      v         v         v
 Authentication Match    AI Services
   & RBAC       APIs     (Gemini)
      |         |         |
      +---------+---------+
                |
                v
          PRISMA ORM
                |
                v
          POSTGRESQL
                |
                v
          WebSocket Hub
                |
                v
        REAL-TIME CLIENTS
```

## 4. Main Backend Modules

### Authentication
- User signup and login.
- Password hashing using bcrypt.
- JWT-based authentication.
- FAN and ADMIN role-based access control.
- Protected API routes.

### Match Management
- Fetch available matches.
- Retrieve match score.
- Retrieve ball-by-ball data.
- Admin-only match and ball creation.

### WebSocket System
- Real-time ball updates.
- Reconnect support using sequence numbers.
- Replay missed balls after reconnection.
- Real-time fan chat and AI commentary broadcasting.

### Prediction System
- Users submit predictions for an over.
- One prediction per user per over.
- Predictions are locked once the over starts.
- Correct prediction: 10 points.
- Adjacent prediction: 3 points.
- Leaderboard based on total points.

### Fan Chat
- Authenticated fan messaging.
- AI-based content moderation.
- Rate limit of 5 messages per 10 seconds.
- Rejected messages are not stored or broadcast.

### AI Services
- Gemini-powered chat moderation.
- AI-generated ball commentary.
- Ask the Match feature.
- Match answers use database facts as context.

### Ball Simulator
- Generates demo match deliveries automatically.
- Runs at 3-second intervals.
- Stores generated balls in PostgreSQL.
- Broadcasts live ball updates.
- Triggers prediction scoring and selected ball commentary.

## 5. Database Design

The application uses PostgreSQL with Prisma ORM.

Main models:

| Model | Purpose |
|---|---|
| User | Stores user information and roles |
| Match | Stores cricket match details |
| Ball | Stores ball-by-ball match data |
| Prediction | Stores user predictions and points |
| ChatMessage | Stores fan chat messages |
| AICommentary | Stores AI-generated commentary |

## 6. API Structure

### Health APIs
- `GET /api/health`
- `GET /api/db-health`

### Authentication APIs
- `POST /api/auth/signup`
- `POST /api/auth/login`

### Match APIs
- `GET /api/matches`
- `GET /api/matches/:id/balls`
- `GET /api/matches/:id/score`
- `POST /api/matches/demo` (ADMIN only)
- `POST /api/matches/:id/balls` (ADMIN only)

### Prediction APIs
- `POST /api/matches/:id/predictions`
- Leaderboard endpoint

### Chat APIs
- `GET /api/matches/:id/chat`
- `POST /api/matches/:id/chat`

### AI API
- `POST /api/matches/:id/ask`

### Simulator API
- `POST /api/matches/:id/simulate` (ADMIN only)

## 7. Real-Time Data Flow

1. The simulator generates a new ball.
2. The backend stores the ball in PostgreSQL.
3. The WebSocket hub broadcasts the ball to connected clients.
4. The frontend updates the live scoreboard and ball feed.
5. Prediction scoring runs when an over is completed.
6. AI commentary is generated asynchronously for selected deliveries.

## 8. Security

- Passwords are hashed using bcrypt.
- JWT authentication protects private endpoints.
- Role-based access control restricts ADMIN operations.
- Chat moderation helps prevent abusive content.
- Chat messages are rate-limited.
- Environment variables store database and API credentials.
- CORS restricts browser access to configured frontend origins.

## 9. Running the Project Locally

### Backend

```bash
cd server
npm install
npm run dev
```

### Frontend

```bash
cd client
npm install
npm run dev
```

### Production Build

Backend:

```bash
cd server
npm run build
```

Frontend:

```bash
cd client
npm run build
```

## 10. Future Improvements

- Redis Pub/Sub for multi-instance WebSocket scaling.
- Distributed rate limiting.
- Progressive Web App support.
- Push notifications for wickets.
- Voice-based AI match assistant.
- Horizontal scaling for large fan traffic.

## 11. Conclusion

Krikbuzz Live combines real-time cricket data, WebSocket communication, secure user authentication, prediction scoring, fan interaction, and AI-powered features into one cricket experience.