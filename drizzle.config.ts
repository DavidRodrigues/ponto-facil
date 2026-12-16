import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// A URL do banco sempre vem da variável de ambiente DATABASE_URL
// (localmente carregada do .env; no Render, injetada pelo serviço Postgres).
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required (see .env.example)");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
