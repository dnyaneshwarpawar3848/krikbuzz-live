# 🏏 Krikbuzz Live – Real-Time Cricket Centre with AI

**Krikbuzz Live** is a real-time cricket match centre that brings live scores, ball-by-ball updates, AI-powered match insights, predictions, leaderboard, and fan interaction together in one platform.

Built using React, Node.js, PostgreSQL, WebSockets, and Google Gemini AI.

## 🚀 Key Features

- **Live Scoreboard:** Follow match scores, wickets, overs, and run rate.
- **Ball-by-Ball Updates:** Receive live delivery updates through WebSockets.
- **Reconnect Support:** Replay missed balls using sequence numbers.
- **AI Commentary:** Generate commentary for selected match events.
- **Ask the Match:** Ask questions about the match and receive AI answers grounded in match data.
- **Match Predictions:** Predict runs scored in an over.
- **Leaderboard:** Earn points and compare prediction performance.
- **Fan Chat:** Chat with other fans with AI-based content moderation.
- **Authentication:** Secure signup and login using JWT.
- **Role-Based Access:** Separate FAN and ADMIN permissions.
- **Ball Simulator:** Automatically generate demo match deliveries.

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, CSS |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Real-time | WebSockets |
| Authentication | JWT, bcrypt |
| AI | Google Gemini API |

## 🏗️ Project Structure

```text
krikbuzz-live/
├── client/              # React frontend
├── server/              # Node.js backend
├── docs/                # Project documentation
├── .github/             # GitHub configuration
├── README.md
├── ARCHITECTURE.md
└── .gitignore
```

## ⚙️ Getting Started

### Prerequisites

- Node.js
- npm
- PostgreSQL
- Google Gemini API key

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd krikbuzz-live
```

Replace `YOUR_GITHUB_REPOSITORY_URL` with your actual GitHub repository URL.

### 2. Setup Backend

```bash
cd server
npm install
```

Create a `.env` file inside the `server` directory:

```env
PORT=5000
DATABASE_URL="postgresql://USERNAME:PASSWORD@localhost:5432/krikbuzz_live"
JWT_SECRET="YOUR_SECURE_SECRET"
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
CLIENT_URL="http://localhost:5173"
```

Replace the placeholder values with your own local configuration. Never commit your `.env` file or expose API keys.

### 3. Setup Database

Create the PostgreSQL database named `krikbuzz_live`, then run:

```bash
npx prisma migrate deploy
npx prisma generate
```

### 4. Start Backend

```bash
npm run dev
```

Backend API runs on:

`http://localhost:5000`

### 5. Setup Frontend

Open another terminal:

```bash
cd client
npm install
npm run dev
```

Open the local frontend URL displayed by Vite, normally:

`http://localhost:5173`

## 🔌 Main API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Backend health |
| GET | `/api/db-health` | Database health |
| POST | `/api/auth/signup` | User registration |
| POST | `/api/auth/login` | User login |
| GET | `/api/matches` | List matches |
| GET | `/api/matches/:id/balls` | Ball history |
| GET | `/api/matches/:id/score` | Live score |
| POST | `/api/matches/:id/predictions` | Submit prediction |
| GET | `/api/matches/:id/chat` | Get chat history |
| POST | `/api/matches/:id/chat` | Send chat message |
| POST | `/api/matches/:id/ask` | Ask the Match |
| POST | `/api/matches/:id/simulate` | Start simulator (ADMIN) |

## 🔄 Real-Time Communication

The application uses WebSockets for live match updates.

WebSocket endpoint:

```text
/ws?matchId=demo&since=0
```

The sequence number helps clients receive missed ball updates after reconnecting.

## 🎯 Prediction Scoring

| Prediction Result | Points |
|---|---:|
| Exact bucket | 10 |
| Adjacent bucket | 3 |
| Incorrect bucket | 0 |

Prediction buckets:

- `0-5`
- `6-10`
- `11+`

Predictions are limited to one per user per over and are locked when the over starts.

## 🔐 Security

- Password hashing using bcrypt.
- JWT-based authentication.
- Server-side role-based authorization.
- AI-based chat moderation.
- Chat rate limiting.
- Environment-based secret management.
- Configurable CORS.

## 🧪 Build and Verification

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

## 📌 Project Documentation

See [ARCHITECTURE.md](ARCHITECTURE.md) for the system architecture, backend modules, database design, and data flow.

## 🚀 Future Enhancements

- Redis Pub/Sub for multi-instance WebSocket scaling.
- Distributed rate limiting.
- Progressive Web App support.
- Wicket push notifications.
- Voice-based AI assistant.
- Horizontal scaling for large audiences.

## 👨‍💻 Project

**Project Name:** Krikbuzz Live  
**Category:** Full Stack Development + Artificial Intelligence  
**Type:** Real-Time Cricket Web Application

---

*Built for cricket fans. Powered by real-time data and AI.*