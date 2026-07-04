import "dotenv/config";
import express from "express";
import cors from "cors";
import { compileRouter } from "./routes/compile";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: "50mb" }));

app.use("/compile", compileRouter);

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.listen(PORT, () => {
  console.log(`[d2c-bridge] Server running on http://localhost:${PORT}`);
  console.log(`[d2c-bridge] AI Provider: ${process.env.AI_PROVIDER || "not set"}`);
});
