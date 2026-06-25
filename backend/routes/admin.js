import { Router } from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import config from "../config.js";
import { createError } from "../middleware/errorHandler.js";

const router = Router();
const TOKEN_SECRET = config.tokenSecret;
const ADMIN = config.admin;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const USERS_FILE = path.join(__dirname, "../data/users.json");

const base64UrlJson = (value) => JSON.parse(Buffer.from(value, "base64url").toString("utf8"));

const verifyToken = (token) => {
  try {
    if (!token || !token.includes(".")) return null;
    const [body, signature] = token.split(".");
    const expected = crypto
      .createHmac("sha256", TOKEN_SECRET)
      .update(body)
      .digest("base64url");
    const signatureBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);
    if (
      signatureBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
    ) {
      return null;
    }
    const payload = base64UrlJson(body);
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch (_err) {
    return null;
  }
};

// Sign a token scoped specifically to the dedicated admin session.
const signAdminToken = () => {
  const payload = { sub: ADMIN.id, role: "admin", exp: Date.now() + ADMIN.sessionTTL };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");
  return `${body}.${signature}`;
};

// Constant-time string comparison that doesn't leak length via early return.
const safeEqual = (a, b) => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  const max = Math.max(bufA.length, bufB.length, 1);
  const padA = Buffer.alloc(max);
  const padB = Buffer.alloc(max);
  bufA.copy(padA);
  bufB.copy(padB);
  return crypto.timingSafeEqual(padA, padB) && bufA.length === bufB.length;
};

const readUsers = () => {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(USERS_FILE, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_err) {
    return [];
  }
};

const redactUser = (user) => ({
  id: user.id,
  username: user.username || "",
  email: user.email || "",
  verified: Boolean(user.verified),
  provider: user.provider || "password",
  role: user.role || "customer",
  createdAt: user.createdAt || null,
  personalInfo: user.personalInfo || {},
  preferences: user.preferences || {},
  counts: {
    favorites: Array.isArray(user.favorites) ? user.favorites.length : 0,
    cart: Array.isArray(user.cart) ? user.cart.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0) : 0,
    orders: Array.isArray(user.orders) ? user.orders.length : 0,
    recentlyViewed: Array.isArray(user.recentlyViewed) ? user.recentlyViewed.length : 0,
  },
});

// Admin access is granted ONLY through the dedicated admin session token issued
// by POST /admin/login. Regular user accounts can never reach admin data.
const requireAdmin = (req, _res, next) => {
  const rawHeader = req.get("Authorization") || "";
  const token = rawHeader.startsWith("Bearer ") ? rawHeader.slice(7) : null;
  const payload = verifyToken(token);
  if (!payload || payload.role !== "admin" || payload.sub !== ADMIN.id) {
    return next(createError("Admin authentication required.", 401));
  }
  req.adminUser = { id: ADMIN.id, username: ADMIN.username, email: "admin@incanto.local", role: "admin" };
  req.allUsers = readUsers();
  next();
};

// POST /api/v1/admin/login — exchange the fixed admin credentials for a session token.
router.post("/login", (req, res, next) => {
  const username = String(req.body?.username || "");
  const password = String(req.body?.password || "");
  // Evaluate both comparisons regardless to keep timing uniform.
  const userOk = safeEqual(username, ADMIN.username);
  const passOk = safeEqual(password, ADMIN.password);
  if (!userOk || !passOk) {
    return next(createError("Invalid admin username or password.", 401));
  }
  const token = signAdminToken();
  res.json({
    success: true,
    data: {
      token,
      tokenType: "Bearer",
      expiresIn: ADMIN.sessionTTL / 1000,
      admin: { username: ADMIN.username, role: "admin" },
    },
  });
});

// GET /api/v1/admin/me — validate an existing admin session token.
router.get("/me", requireAdmin, (req, res) => {
  res.json({ success: true, data: { admin: { username: req.adminUser.username, role: "admin" } } });
});

const toMoney = (value) => Math.round((Number(value) || 0) * 100) / 100;
const normalizeStatus = (status = "") => {
  const value = String(status || "").toLowerCase();
  if (["confirmed", "paid", "success", "successful", "complete", "completed"].includes(value)) return "Success";
  if (["failed", "declined", "cancelled", "canceled"].includes(value)) return "Failed";
  return "Pending";
};

const addBreakdownValue = (target, key, amount) => {
  const label = key || "Unknown";
  if (!target[label]) target[label] = { label, revenue: 0, transactions: 0 };
  target[label].revenue = toMoney(target[label].revenue + (Number(amount) || 0));
  target[label].transactions += 1;
};

const sortBreakdown = (breakdown) =>
  Object.values(breakdown).sort((a, b) => b.revenue - a.revenue || b.transactions - a.transactions);

router.get("/overview", requireAdmin, (req, res) => {
  const users = req.allUsers;
  const orders = users.flatMap((user) =>
    (Array.isArray(user.orders) ? user.orders : []).map((order) => ({
      ...order,
      customer: {
        id: user.id,
        username: user.username || "",
        email: user.email || "",
        phone: user.personalInfo?.phone || "",
        location: user.personalInfo?.location || "",
      },
    }))
  ).sort((a, b) => new Date(b.placedAt || 0) - new Date(a.placedAt || 0));

  const carts = users.flatMap((user) =>
    (Array.isArray(user.cart) ? user.cart : []).map((item) => ({
      ...item,
      customer: user.email || user.username || user.id,
    }))
  );

  const favorites = users.flatMap((user) =>
    (Array.isArray(user.favorites) ? user.favorites : []).map((item) => ({
      ...item,
      customer: user.email || user.username || user.id,
    }))
  );

  const revenue = orders.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
  const itemCount = orders.reduce((sum, order) =>
    sum + (Array.isArray(order.items) ? order.items.reduce((itemSum, item) => itemSum + (Number(item.quantity) || 1), 0) : 0), 0);
  const byPaymentGateway = {};
  const byCategory = {};
  const byUserTier = {};

  orders.forEach((order) => {
    const total = Number(order.total) || 0;
    addBreakdownValue(byPaymentGateway, order.paymentMethod || "Unknown", total);
    const customer = users.find((user) => user.id === order.customer?.id);
    addBreakdownValue(byUserTier, customer?.role || "customer", total);
    (Array.isArray(order.items) ? order.items : []).forEach((item) => {
      const itemRevenue = (Number(item.price) || 0) * (Number(item.quantity) || 1);
      addBreakdownValue(byCategory, item.category || "Gift", itemRevenue || total);
    });
  });

  res.json({
    success: true,
    data: {
      generatedAt: new Date().toISOString(),
      admin: redactUser(req.adminUser),
      metrics: {
        users: users.length,
        verifiedUsers: users.filter((user) => user.verified).length,
        orders: orders.length,
        revenue: toMoney(revenue),
        averageOrderValue: orders.length ? toMoney(revenue / orders.length) : 0,
        itemsSold: itemCount,
        activeCartItems: carts.length,
        savedItems: favorites.length,
      },
      breakdowns: {
        byPaymentGateway: sortBreakdown(byPaymentGateway),
        byCategory: sortBreakdown(byCategory),
        byUserTier: sortBreakdown(byUserTier),
      },
      users: users.map(redactUser),
      orders: orders.slice(0, 100).map((order) => ({
        ...order,
        normalizedStatus: normalizeStatus(order.status),
      })),
      carts: carts.slice(0, 100),
      favorites: favorites.slice(0, 100),
      recentActivity: [
        ...orders.slice(0, 20).map((order) => ({
          type: "order",
          at: order.placedAt,
          title: `${order.customer.email || order.customer.username} placed ${order.id}`,
          detail: `${order.items?.length || 0} item(s), Rs. ${toMoney(order.total).toLocaleString("en-IN")}`,
        })),
        ...users.slice(0, 20).map((user) => ({
          type: "user",
          at: user.createdAt,
          title: `${user.email || user.username} registered`,
          detail: `${user.provider || "password"} account`,
        })),
      ].filter((item) => item.at).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 30),
    },
  });
});

export default router;