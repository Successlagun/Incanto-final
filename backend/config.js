import dotenv from "dotenv";

dotenv.config();

const config = {
  // Server
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || "development",
  isDevelopment: process.env.NODE_ENV !== "production",
  isProduction: process.env.NODE_ENV === "production",

  // Client
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:3000",

  // Authentication
  tokenSecret: process.env.AUTH_TOKEN_SECRET || "incanto-dev-secret-change-me",
  tokenTTL: 1000 * 60 * 60 * 24 * 7, // 7 days in milliseconds

  // Dedicated admin account (validated server-side only — never sent to the
  // browser). Override these in production via environment variables.
  admin: {
    id: "admin-root",
    username: process.env.ADMIN_USERNAME || "admin",
    password: process.env.ADMIN_PASSWORD || "Incanto@Admin2026",
    sessionTTL: 1000 * 60 * 60 * 8, // 8 hours
  },

  // Google OAuth
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",

  // Database
  mongodbUri: process.env.MONGODB_URI || "mongodb://localhost:27017/incanto",

  // AI/API Keys
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.0-flash",
  grokApiKey: process.env.GROK_API_KEY || process.env.XAI_API_KEY || "",
  grokModel: process.env.GROK_MODEL || process.env.XAI_MODEL || "grok-2",
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  huggingfaceApiKey: process.env.HUGGINGFACE_API_KEY || "",
  apiKey: process.env.API_KEY || "",

  // Email (Optional)
  smtp: {
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: parseInt(process.env.SMTP_PORT || "587"),
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    senderEmail: process.env.SENDER_EMAIL || "noreply@incanto.com",
  },

  // Rate Limiting
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "900000"), // 15 minutes
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || "100"),
  },

  // Logging
  logLevel: process.env.LOG_LEVEL || "info",
};

export default config;
