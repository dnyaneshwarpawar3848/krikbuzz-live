
import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  Trophy,
  MessageCircle,
  Sparkles,
  RefreshCw,
  Wifi,
  WifiOff,
  CircleDot,
} from "lucide-react";
import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const MATCH_ID = "demo";

type Score = {
  matchId: string;
  match: string;
  innings: number;
  score: string;
  totalRuns: number;
  totalWickets: number;
  overs: string;
  legalBalls: number;
  runRate: number;
};

type Ball = {
  id: string;
  seq: number;
  overNumber: number;
  ballInOver: number;
  batsmanRuns: number;
  extras: number;
  totalRuns: number;
  wickets: number;
  legalDelivery: boolean;
  createdAt: string;
};

type Commentary = {
  id: string;
  matchId: string;
  ballId: string;
  text: string;
  createdAt: string;
};

type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

type LeaderboardEntry = {
  rank: number;
  name: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
};

type ChatMessage = {
  id: string;
  text: string;
  createdAt: string;
  user: {
    name: string;
  };
};


type PredictionBucket =
  | "ZERO_TO_FIVE"
  | "SIX_TO_TEN"
  | "ELEVEN_PLUS";

function App() {
  // Authentication
  const [token, setToken] = useState(
    () => sessionStorage.getItem("krikbuzz_token") || ""
  );

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    const saved = sessionStorage.getItem("krikbuzz_user");
    return saved ? (JSON.parse(saved) as AuthUser) : null;
  });

  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  // Live match
  const [score, setScore] = useState<Score | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [commentaries, setCommentaries] = useState<Commentary[]>([]);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Predictions
  const [selectedBucket, setSelectedBucket] =
    useState<PredictionBucket | "">("");
  const [predictionMessage, setPredictionMessage] = useState("");
  const [predictionBusy, setPredictionBusy] = useState(false);

  // Leaderboard
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardError, setLeaderboardError] = useState("");

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatText, setChatText] = useState("");
  const [chatMessage, setChatMessage] = useState("");
  const [chatBusy, setChatBusy] = useState(false);

    // Ask the Match AI
  const [askQuestion, setAskQuestion] = useState("");
  const [askAnswer, setAskAnswer] = useState("");
  const [askBasedOn, setAskBasedOn] = useState<Record<string, unknown> | null>(null);
  const [askMessage, setAskMessage] = useState("");
  const [askBusy, setAskBusy] = useState(false);

  // Load live score
  async function loadScore() {
    try {
      const response = await fetch(
        `${API_URL}/api/matches/${MATCH_ID}/score`
      );

      if (!response.ok) {
        throw new Error("Could not load live score");
      }

      const data: Score = await response.json();
      setScore(data);
      setError("");
    } catch {
      setError("Backend connection failed. Please check your server.");
    } finally {
      setLoading(false);
    }
  }

  // Load leaderboard
  async function loadLeaderboard() {
    try {
      const response = await fetch(
        `${API_URL}/api/matches/${MATCH_ID}/leaderboard`
      );

      if (!response.ok) {
        throw new Error("Could not load leaderboard");
      }

      const data = await response.json();
      setLeaderboard(data.leaderboard || []);
      setLeaderboardError("");
    } catch {
      setLeaderboardError("Leaderboard unavailable. Please try again.");
    }
  }

  // Load recent chat messages (the GET endpoint requires login)
  async function loadChatMessages() {
    if (!token) {
      setChatMessages([]);
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/api/matches/${MATCH_ID}/chat`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Could not load chat messages");
      }

      setChatMessages(data.messages || []);
      setChatMessage("");
    } catch (error) {
      console.error("Chat loading error:", error);
      setChatMessage(
        error instanceof Error ? error.message : "Could not load chat messages"
      );
    }
  }

  // Send a chat message
  async function handleSendChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!token || !currentUser) {
      setChatMessage("Please login to use Fan Chat.");
      return;
    }

    const text = chatText.trim();
    if (!text) {
      setChatMessage("Please enter a message.");
      return;
    }

    setChatBusy(true);
    setChatMessage("");

    try {
      const response = await fetch(
        `${API_URL}/api/matches/${MATCH_ID}/chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ text }),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to send message");
      }

      setChatText("");
      if (data.data) {
        setChatMessages((previous) =>
          [...previous.filter((item) => item.id !== data.data.id), data.data].slice(-50)
        );
      }
      setChatMessage("Message sent successfully.");
    } catch (error) {
      setChatMessage(
        error instanceof Error ? error.message : "Could not send message"
      );
    } finally {
      setChatBusy(false);
    }
  }

    // Ask the Match AI
  async function handleAskMatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!token || !currentUser) {
      setAskMessage("Please login to ask questions.");
      return;
    }

    if (currentUser.role !== "FAN") {
      setAskMessage("Only fan accounts can ask questions.");
      return;
    }

    const question = askQuestion.trim();

    if (!question) {
      setAskMessage("Please enter your question.");
      return;
    }

    setAskBusy(true);
    setAskMessage("");
    setAskAnswer("");
    setAskBasedOn(null);

    try {
      const response = await fetch(
        `${API_URL}/api/matches/${MATCH_ID}/ask`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ question }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not get an AI answer");
      }

      setAskAnswer(data.answer || "No answer was returned.");
      setAskBasedOn(data.basedOn || null);
      setAskMessage("Answer generated from match data.");
    } catch (error) {
      setAskMessage(
        error instanceof Error
          ? error.message
          : "AI service is temporarily unavailable."
      );
    } finally {
      setAskBusy(false);
    }
  }

  // Load chat history after login; clear chat after logout.
  useEffect(() => {
    if (token) {
      void loadChatMessages();
    } else {
      setChatMessages([]);
      setChatText("");
    }
  }, [token]);

  // Score refresh every 5 seconds
  useEffect(() => {
    void loadScore();

    const interval = window.setInterval(() => {
      void loadScore();
    }, 5000);

    return () => window.clearInterval(interval);
  }, []);

  // Leaderboard refresh every 10 seconds
  useEffect(() => {
    void loadLeaderboard();

    const interval = window.setInterval(() => {
      void loadLeaderboard();
    }, 10000);

    return () => window.clearInterval(interval);
  }, []);

  // WebSocket connection
  useEffect(() => {
    const wsProtocol = API_URL.startsWith("https") ? "wss" : "ws";
    const wsHost = API_URL.replace(/^https?:\/\//, "");

    const socket = new WebSocket(
      `${wsProtocol}://${wsHost}/ws?matchId=${MATCH_ID}&since=0`
    );

    socket.onopen = () => setConnected(true);
    socket.onclose = () => setConnected(false);
    socket.onerror = () => setConnected(false);

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);

        if (message.type === "ball") {
          const ball: Ball = message.data;

          setBalls((previous) =>
            [...previous.filter((item) => item.seq !== ball.seq), ball]
              .sort((a, b) => b.seq - a.seq)
              .slice(0, 12)
          );
        }

        if (message.type === "commentary") {
          const commentary: Commentary = message.data;

          setCommentaries((previous) =>
            [commentary, ...previous]
              .filter(
                (item, index, array) =>
                  array.findIndex((entry) => entry.id === item.id) === index
              )
              .slice(0, 8)
          );
        }

        if (message.type === "chat") {
          const chat: ChatMessage = message.data;
          setChatMessages((previous) =>
            [...previous.filter((item) => item.id !== chat.id), chat].slice(-50)
          );
        }
      } catch {
        console.error("Invalid WebSocket message");
      }
    };

    return () => socket.close();
  }, []);

  // Login and Signup
  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setAuthBusy(true);
    setAuthMessage("");

    try {
      const endpoint =
        authMode === "signup" ? "/api/auth/signup" : "/api/auth/login";

      const body =
        authMode === "signup"
          ? {
            name: authName,
            email: authEmail,
            password: authPassword,
          }
          : {
            email: authEmail,
            password: authPassword,
          };

      const response = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || data.error || "Authentication failed"
        );
      }

      if (!data.token || !data.user) {
        throw new Error("Invalid response from server");
      }

      sessionStorage.setItem("krikbuzz_token", data.token);
      sessionStorage.setItem("krikbuzz_user", JSON.stringify(data.user));

      setToken(data.token);
      setCurrentUser(data.user);
      setAuthOpen(false);
      setAuthPassword("");
      setAuthMessage("");

    } catch (error) {
      setAuthMessage(
        error instanceof Error ? error.message : "Something went wrong"
      );
    } finally {
      setAuthBusy(false);
    }
  }

  // Logout
  function handleLogout() {
    sessionStorage.removeItem("krikbuzz_token");
    sessionStorage.removeItem("krikbuzz_user");

    setToken("");
    setCurrentUser(null);
    setSelectedBucket("");
    setAuthMessage("");
    setPredictionMessage("");
    setChatMessages([]);
    setChatText("");
    setChatMessage("");
  }

  // Calculate next over
  const nextOverIndex = Math.max(
    1,
    balls.length > 0
      ? balls[0].overNumber + 1
      : Math.floor((score?.legalBalls ?? 0) / 6)
  );

  // Submit prediction
  async function handlePredictionSubmit() {
    if (!token || !currentUser) {
      setPredictionMessage("Please login first to submit a prediction.");
      return;
    }

    if (currentUser.role !== "FAN") {
      setPredictionMessage("Only fan accounts can submit predictions.");
      return;
    }

    if (!selectedBucket) {
      setPredictionMessage("Please select a runs prediction.");
      return;
    }

    setPredictionBusy(true);
    setPredictionMessage("");

    try {
      const response = await fetch(
        `${API_URL}/api/matches/${MATCH_ID}/predictions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            innings: score?.innings ?? 1,
            over: nextOverIndex,
            bucket: selectedBucket,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Prediction submission failed");
      }

      setPredictionMessage(
        `Prediction submitted successfully for Over ${nextOverIndex + 1}!`
      );

      setSelectedBucket("");
      await loadLeaderboard();

    } catch (error) {
      setPredictionMessage(
        error instanceof Error ? error.message : "Something went wrong"
      );
    } finally {
      setPredictionBusy(false);
    }
  }

  const latestCommentary = commentaries[0];

  return (
    <div className="app-shell">

      {/* HEADER */}
      <header className="topbar">
        <a className="brand" href="/">
          <span className="brand-icon">K</span>
          <span>KRIKBUZZ <strong>LIVE</strong></span>
        </a>

        <nav className="nav-links">
          <a className="active" href="#live">Live Matches</a>
          <a href="#commentary">Commentary</a>
          <a href="#features">Fan Zone</a>
        </nav>

        <div className="connection">
          {connected ? (
            <>
              <Wifi size={16} />
              <span>Connected</span>
            </>
          ) : (
            <>
              <WifiOff size={16} />
              <span>Connecting</span>
            </>
          )}
        </div>

        <div className="auth-actions">
          {token && currentUser ? (
            <>
              <span className="user-greeting">
                Hi, {currentUser.name}
              </span>

              <button className="auth-button" onClick={handleLogout}>
                Logout
              </button>
            </>
          ) : (
            <button
              className="auth-button"
              onClick={() => {
                setAuthMode("login");
                setAuthMessage("");
                setAuthOpen(true);
              }}
            >
              Login / Signup
            </button>
          )}
        </div>
      </header>

      {/* LOGIN / SIGNUP POPUP */}
      {authOpen && (
        <div className="auth-overlay">
          <div className="auth-modal">
            <button
              className="auth-close"
              onClick={() => setAuthOpen(false)}
              type="button"
            >
              ×
            </button>

            <h2>
              {authMode === "login" ? "Welcome Back!" : "Create Account"}
            </h2>

            <p>Join the Krikbuzz Live cricket community.</p>

            <div className="auth-tabs">
              <button
                type="button"
                className={authMode === "login" ? "selected" : ""}
                onClick={() => {
                  setAuthMode("login");
                  setAuthMessage("");
                }}
              >
                Login
              </button>

              <button
                type="button"
                className={authMode === "signup" ? "selected" : ""}
                onClick={() => {
                  setAuthMode("signup");
                  setAuthMessage("");
                }}
              >
                Signup
              </button>
            </div>

            <form onSubmit={handleAuthSubmit}>
              {authMode === "signup" && (
                <input
                  type="text"
                  placeholder="Your Name"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  required
                />
              )}

              <input
                type="email"
                placeholder="Email Address"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                required
              />

              <input
                type="password"
                placeholder="Password (minimum 8 characters)"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                minLength={8}
                required
              />

              {authMessage && (
                <p className="auth-message">{authMessage}</p>
              )}

              <button
                type="submit"
                className="auth-submit"
                disabled={authBusy}
              >
                {authBusy
                  ? "Please wait..."
                  : authMode === "login"
                    ? "Login"
                    : "Create Account"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="main-content">

        {/* WELCOME */}
        <section className="welcome">
          <div>
            <p className="eyebrow">YOUR HOME FOR LIVE CRICKET</p>
            <h1>Every ball. Every moment.</h1>
            <p className="welcome-text">
              Follow the game as it happens with live scores and AI insights.
            </p>
          </div>

          <div className="welcome-icon">🏏</div>
        </section>

        {error && <div className="error-banner">{error}</div>}

        {/* LIVE MATCH */}
        <section id="live" className="match-section">
          <div className="section-heading">
            <div>
              <p className="eyebrow">LIVE NOW</p>
              <h2>Featured Match</h2>
            </div>

            <span className="live-pill">
              <span className="live-dot" /> LIVE
            </span>
          </div>

          <div className="score-card">
            <div className="match-meta">
              <span>INTERNATIONAL CRICKET</span>
              <span>1st Innings</span>
            </div>

            <h2 className="match-title">
              {score?.match || "India vs Australia - Live Demo"}
            </h2>

            <div className="teams">
              <div className="team">
                <div className="team-flag">🇮🇳</div>
                <h3>INDIA</h3>
                <p>Home Team</p>
              </div>

              <div className="score-display">
                {loading ? (
                  <div className="loading-text">Loading...</div>
                ) : (
                  <>
                    <div className="main-score">
                      {score?.score || "0/0"}
                    </div>
                    <div className="overs">
                      {score?.overs || "0.0"} Overs
                    </div>
                  </>
                )}
              </div>

              <div className="team">
                <div className="team-flag">🇦🇺</div>
                <h3>AUSTRALIA</h3>
                <p>Away Team</p>
              </div>
            </div>

            <div className="score-stats">
              <div>
                <span>RUNS</span>
                <strong>{score?.totalRuns ?? "--"}</strong>
              </div>

              <div>
                <span>WICKETS</span>
                <strong>{score?.totalWickets ?? "--"}</strong>
              </div>

              <div>
                <span>OVERS</span>
                <strong>{score?.overs ?? "--"}</strong>
              </div>

              <div>
                <span>RUN RATE</span>
                <strong>
                  {score ? score.runRate.toFixed(2) : "--"}
                </strong>
              </div>
            </div>

            <div className="match-footer">
              <span>Match ID: {MATCH_ID}</span>
              <span>
                <CircleDot size={13} /> Live data from server
              </span>
            </div>
          </div>
        </section>

        {/* BALL FEED AND AI COMMENTARY */}
        <div className="content-grid">
          <section className="panel" id="commentary">
            <div className="panel-heading">
              <div className="heading-icon purple">
                <Activity size={19} />
              </div>

              <div>
                <h2>Ball-by-Ball Feed</h2>
                <p>Real-time match updates</p>
              </div>

              <span className="small-live">LIVE</span>
            </div>

            {balls.length === 0 ? (
              <div className="empty-state">
                Waiting for live ball updates...
              </div>
            ) : (
              <div className="ball-list">
                {balls.map((ball) => (
                  <div className="ball-row" key={ball.id}>
                    <span className="ball-over">
                      {ball.overNumber}.{ball.ballInOver}
                    </span>

                    <span
                      className={`run-badge ${ball.wickets
                          ? "wicket"
                          : ball.totalRuns === 4
                            ? "four"
                            : ball.totalRuns === 6
                              ? "six"
                              : ""
                        }`}
                    >
                      {ball.wickets
                        ? "W"
                        : ball.totalRuns === 0
                          ? "0"
                          : `+${ball.totalRuns}`}
                    </span>

                    <span className="ball-description">
                      {ball.wickets
                        ? "Wicket! A batter is dismissed."
                        : ball.totalRuns === 4
                          ? "FOUR! A boundary."
                          : ball.totalRuns === 6
                            ? "SIX! Maximum runs."
                            : `${ball.totalRuns} run(s) scored.`}
                    </span>

                    <span className="ball-seq">#{ball.seq}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel ai-panel">
            <div className="panel-heading">
              <div className="heading-icon gold">
                <Sparkles size={19} />
              </div>

              <div>
                <h2>AI Commentary</h2>
                <p>Powered by Gemini AI</p>
              </div>
            </div>

            {latestCommentary ? (
              <div className="ai-commentary">
                <span className="ai-label">LATEST INSIGHT</span>
                <p>{latestCommentary.text}</p>
                <span className="commentary-time">
                  {new Date(latestCommentary.createdAt).toLocaleTimeString()}
                </span>
              </div>
            ) : (
              <div className="empty-state ai-empty">
                <Sparkles size={28} />
                <p>
                  Waiting for AI commentary from the next ball...
                </p>
              </div>
            )}

            <div className="ai-note">
              AI commentary is generated from actual ball data.
            </div>
          </section>
        </div>

        {/* FAN ZONE */}
        <section id="features" className="fan-section">
          <div className="section-heading">
            <div>
              <p className="eyebrow">BE PART OF THE GAME</p>
              <h2>Fan Zone</h2>
            </div>
          </div>

          <div className="feature-grid">

            {/* PREDICTIONS */}
            <div className="feature-card prediction-card">
              <Trophy size={25} />

              <h3>Over Predictions</h3>

              <p>
                Predict how many runs will be scored in the next over.
              </p>

              <p className="prediction-over">
                Next Over: {nextOverIndex + 1}
              </p>

              {!token || !currentUser ? (
                <button
                  type="button"
                  className="prediction-submit"
                  onClick={() => {
                    setAuthMode("login");
                    setAuthMessage("");
                    setAuthOpen(true);
                  }}
                >
                  Login to Predict
                </button>
              ) : currentUser.role !== "FAN" ? (
                <p>Fan account required for predictions.</p>
              ) : (
                <>
                  <div className="prediction-options">
                    <button
                      type="button"
                      className={
                        selectedBucket === "ZERO_TO_FIVE" ? "selected" : ""
                      }
                      onClick={() => setSelectedBucket("ZERO_TO_FIVE")}
                    >
                      0–5 Runs
                    </button>

                    <button
                      type="button"
                      className={
                        selectedBucket === "SIX_TO_TEN" ? "selected" : ""
                      }
                      onClick={() => setSelectedBucket("SIX_TO_TEN")}
                    >
                      6–10 Runs
                    </button>

                    <button
                      type="button"
                      className={
                        selectedBucket === "ELEVEN_PLUS" ? "selected" : ""
                      }
                      onClick={() => setSelectedBucket("ELEVEN_PLUS")}
                    >
                      11+ Runs
                    </button>
                  </div>

                  <button
                    type="button"
                    className="prediction-submit"
                    onClick={handlePredictionSubmit}
                    disabled={predictionBusy}
                  >
                    {predictionBusy
                      ? "Submitting..."
                      : "Submit Prediction"}
                  </button>
                </>
              )}

              {predictionMessage && (
                <p className="prediction-message">
                  {predictionMessage}
                </p>
              )}
            </div>

            {/* LEADERBOARD */}
            <div className="feature-card leaderboard-card">
              <Trophy size={25} />

              <h3>Live Leaderboard</h3>

              <p>Top performing cricket fans.</p>

              {leaderboardError ? (
                <p>{leaderboardError}</p>
              ) : leaderboard.length === 0 ? (
                <p>No predictions scored yet.</p>
              ) : (
                <div className="leaderboard-list">
                  {leaderboard.slice(0, 10).map((player) => (
                    <div
                      className="leaderboard-row"
                      key={`${player.rank}-${player.name}`}
                    >
                      <span>#{player.rank}</span>
                      <strong>{player.name}</strong>
                      <span>{player.totalPoints} pts</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                className="prediction-submit"
                onClick={() => void loadLeaderboard()}
              >
                Refresh Leaderboard
              </button>
            </div>

            {/* FAN CHAT */}
            <div className="feature-card fan-chat-card">
              <MessageCircle size={25} />
              <h3>Fan Chat</h3>
              <p>Share your match reactions with other fans.</p>

              {!token || !currentUser ? (
                <button
                  type="button"
                  className="prediction-submit"
                  onClick={() => {
                    setAuthMode("login");
                    setAuthMessage("");
                    setAuthOpen(true);
                  }}
                >
                  Login to Chat
                </button>
              ) : (
                <>
                  <div className="chat-messages" aria-live="polite">
                    {chatMessages.length === 0 ? (
                      <p className="chat-empty">No messages yet. Start the conversation!</p>
                    ) : (
                      chatMessages.map((chat) => (
                        <div className="chat-message-row" key={chat.id}>
                          <div className="chat-message-heading">
                            <strong>{chat.user?.name || "Fan"}</strong>
                            <span>{new Date(chat.createdAt).toLocaleTimeString()}</span>
                          </div>
                          <p>{chat.text}</p>
                        </div>
                      ))
                    )}
                  </div>

                  <form className="chat-form" onSubmit={handleSendChat}>
                    <textarea
                      value={chatText}
                      onChange={(event) => setChatText(event.target.value)}
                      placeholder="Type your match reaction..."
                      maxLength={500}
                      rows={2}
                      aria-label="Chat message"
                    />
                    <div className="chat-form-footer">
                      <span>{chatText.length}/500</span>
                      <button
                        type="submit"
                        className="prediction-submit"
                        disabled={chatBusy || !chatText.trim()}
                      >
                        {chatBusy ? "Sending..." : "Send Message"}
                      </button>
                    </div>
                  </form>
                </>
              )}

              {chatMessage && (
                <p className="chat-status" role="status">{chatMessage}</p>
              )}

              <p className="chat-moderation-note">
                AI moderation enabled · Maximum 5 messages per 10 seconds.
              </p>
            </div>

                        {/* ASK THE MATCH */}
            <div className="feature-card ask-match-card">
              <Sparkles size={25} />

              <h3>Ask the Match</h3>

              <p>
                Ask AI questions about the live match using actual match data.
              </p>

              {!token || !currentUser ? (
                <button
                  type="button"
                  className="prediction-submit"
                  onClick={() => {
                    setAuthMode("login");
                    setAuthMessage("");
                    setAuthOpen(true);
                  }}
                >
                  Login to Ask
                </button>
              ) : currentUser.role !== "FAN" ? (
                <p>Fan account required to ask questions.</p>
              ) : (
                <form className="ask-form" onSubmit={handleAskMatch}>
                  <textarea
                    value={askQuestion}
                    onChange={(event) => setAskQuestion(event.target.value)}
                    placeholder="Example: What is the current run rate?"
                    maxLength={500}
                    rows={3}
                    aria-label="Ask a question about the match"
                  />

                  <div className="ask-form-footer">
                    <span>{askQuestion.length}/500</span>

                    <button
                      type="submit"
                      className="prediction-submit"
                      disabled={askBusy || !askQuestion.trim()}
                    >
                      {askBusy ? "Thinking..." : "Ask AI"}
                    </button>
                  </div>
                </form>
              )}

              {askMessage && (
                <p className="ask-status" role="status">
                  {askMessage}
                </p>
              )}

              {askAnswer && (
                <div className="ask-answer">
                  <span className="ai-label">AI ANSWER</span>
                  <p>{askAnswer}</p>

                  {askBasedOn && (
                    <details className="ask-facts">
                      <summary>View match data used</summary>
                      <pre>{JSON.stringify(askBasedOn, null, 2)}</pre>
                    </details>
                  )}
                </div>
              )}
            </div>

          </div>
        </section>

        <div className="refresh-note">
          <RefreshCw size={14} />
          Score refreshes automatically · WebSocket live updates
        </div>
      </main>

      {/* FOOTER */}
      <footer className="footer">
        <div className="brand footer-brand">
          <span className="brand-icon">K</span>
          <span>KRIKBUZZ <strong>LIVE</strong></span>
        </div>

        <p>Built for cricket fans. Powered by real-time data and AI.</p>
        <span>© 2026 Krikbuzz Live</span>
      </footer>
    </div>
  );
}

export default App;
