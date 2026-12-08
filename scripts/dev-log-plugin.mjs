import fs from "node:fs";
import path from "node:path";

/**
 * Vite 开发态日志落盘中间件：
 * - POST /__dev-log : 将前端结构化日志追加写入 `.logs/studio-dev.log`（NDJSON）
 * - DELETE /__dev-log : 清空 `.logs/studio-dev.log`
 * - GET /__dev-log?tail=200 : 读取最近 N 条日志（方便页面或外部工具查询）
 */
export function studioDevLogPlugin() {
  const logDir = path.resolve(process.cwd(), ".logs");
  const logFile = path.join(logDir, "studio-dev.log");

  const ensureDir = () => {
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
  };

  return {
    name: "studio-dev-log",
    configureServer(server) {
      server.middlewares.use("/__dev-log", (req, res, next) => {
        if (req.method === "POST") {
          let raw = "";
          req.on("data", (chunk) => {
            raw += chunk;
            if (raw.length > 512_000) {
              req.destroy();
            }
          });
          req.on("end", () => {
            try {
              ensureDir();
              const parsed = JSON.parse(raw);
              const items = Array.isArray(parsed) ? parsed : [parsed];
              const lines = `${items.map((item) => JSON.stringify(item)).join("\n")}\n`;
              fs.appendFileSync(logFile, lines, "utf8");
              res.statusCode = 204;
              res.end();
            } catch {
              res.statusCode = 400;
              res.end("invalid log payload");
            }
          });
          return;
        }

        if (req.method === "DELETE") {
          try {
            ensureDir();
            fs.writeFileSync(logFile, "", "utf8");
          } catch {
            // ignore
          }
          res.statusCode = 204;
          res.end();
          return;
        }

        if (req.method === "GET") {
          try {
            const url = new URL(req.url || "/", "http://127.0.0.1");
            const tail = Math.min(1000, Math.max(1, Number(url.searchParams.get("tail")) || 200));
            const content = fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf8") : "";
            const lines = content
              .split("\n")
              .filter(Boolean)
              .slice(-tail)
              .map((line) => {
                try {
                  return JSON.parse(line);
                } catch {
                  return { raw: line };
                }
              });
            res.setHeader("Content-Type", "application/json");
            res.statusCode = 200;
            res.end(JSON.stringify({ file: ".logs/studio-dev.log", count: lines.length, lines }));
          } catch (err) {
            res.statusCode = 500;
            res.end(String(err));
          }
          return;
        }

        next();
      });
    },
  };
}
