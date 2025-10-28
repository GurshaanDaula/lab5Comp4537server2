
const http = require("http");
const url = require("url");
const fs = require("fs");
const mysql = require("mysql2");
const dotenv = require("dotenv");
dotenv.config();

// === MySQL Connection ===
const db = mysql.createConnection({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: {
    // comment out next line if using rejectUnauthorized:false for testing
    ca: fs.readFileSync(__dirname + "/ca.pem")
  }
});

// Connect to DB
db.connect(err => {
  if (err) console.error("❌ DB connection error:", err.message);
  else console.log("✅ Connected to Aiven MySQL");
});

// === Helper: Ensure patient table exists ===
function ensurePatientTable() {
  return new Promise((resolve, reject) => {
    const sql = `
      CREATE TABLE IF NOT EXISTS patient (
        patient_id INT AUTO_INCREMENT PRIMARY KEY,
        first_name VARCHAR(100),
        last_name VARCHAR(100),
        age INT,
        gender VARCHAR(20),
        diagnosis VARCHAR(255)
      );
    `;
    db.query(sql, err => (err ? reject(err) : resolve()));
  });
}

// === HTTP Server ===
const server = http.createServer(async (req, res) => {
  // --- CORS headers ---
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  // --- Handle OPTIONS preflight ---
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const parsed = url.parse(req.url, true);
  const path = parsed.pathname;

  try {
    // === SELECT route ===
    if (req.method === "GET" && path.startsWith("/api/v1/sql/")) {
      const query = decodeURIComponent(path.replace("/api/v1/sql/", ""));
      console.log("➡️ GET Query:", query);
      await ensurePatientTable();

      db.query(query, (err, results) => {
        if (err) {
          res.writeHead(400, { "Content-Type": "application/json" });
          return res.end(JSON.stringify({ error: err.message }));
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(results));
      });

    // === INSERT route ===
    } else if (req.method === "POST" && path === "/api/v1/sql") {
      let body = "";
      req.on("data", chunk => (body += chunk));
      req.on("end", async () => {
        try {
          const { query } = JSON.parse(body);
          console.log("➡️ POST Query:", query);
          await ensurePatientTable();

          db.query(query, (err, result) => {
            if (err) {
              res.writeHead(400, { "Content-Type": "application/json" });
              return res.end(JSON.stringify({ error: err.message }));
            }
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ message: "✅ Insert OK", result }));
          });
        } catch (err) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Invalid JSON body", detail: err.message }));
        }
      });

    // === Default route ===
    } else {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Endpoint not found" }));
    }

  } catch (err) {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: err.message }));
  }
});

// === Listen (Render uses process.env.PORT) ===
const PORT = process.env.PORT || 4000;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`🌐 Server2 running on port ${PORT}`);
});
