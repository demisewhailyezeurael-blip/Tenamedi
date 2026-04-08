import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("pharmacy.db");

// Initialize DB
db.exec(`
  CREATE TABLE IF NOT EXISTS medicines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE,
    type TEXT,
    strength TEXT,
    mfg TEXT,
    origin TEXT,
    price TEXT,
    dosage TEXT,
    category TEXT
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS stock (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    medicine_name TEXT,
    branch_name TEXT,
    stock_count INTEGER,
    UNIQUE(medicine_name, branch_name)
  )
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/medicines", (req, res) => {
    const rows = db.prepare("SELECT * FROM medicines").all();
    res.json(rows);
  });

  app.post("/api/medicines", (req, res) => {
    const { name, type, strength, mfg, origin, price, dosage, category } = req.body;
    db.prepare(`
      INSERT INTO medicines (name, type, strength, mfg, origin, price, dosage, category)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(name) DO UPDATE SET 
        type = excluded.type,
        strength = excluded.strength,
        mfg = excluded.mfg,
        origin = excluded.origin,
        price = excluded.price,
        dosage = excluded.dosage,
        category = excluded.category
    `).run(name, type, strength, mfg, origin, price, dosage, category);
    res.json({ success: true });
  });

  app.get("/api/stock", (req, res) => {
    const { medicine, branch } = req.query;
    if (medicine && branch) {
      const row = db.prepare("SELECT stock_count FROM stock WHERE medicine_name = ? AND branch_name = ?").get(medicine, branch) as any;
      return res.json({ stock: row ? row.stock_count : 0 });
    }
    const rows = db.prepare("SELECT * FROM stock").all();
    res.json(rows);
  });

  app.post("/api/stock", (req, res) => {
    const { medicine, branch, stock } = req.body;
    db.prepare(`
      INSERT INTO stock (medicine_name, branch_name, stock_count)
      VALUES (?, ?, ?)
      ON CONFLICT(medicine_name, branch_name) DO UPDATE SET stock_count = excluded.stock_count
    `).run(medicine, branch, stock);
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
