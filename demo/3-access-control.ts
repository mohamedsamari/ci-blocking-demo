import express from "express";
import { db, requireLogin } from "./lib";

const app = express();

// Returns one invoice to the logged-in user.
app.get("/invoices/:id", requireLogin, async (req, res) => {
  const invoice = await db.invoice.findUnique({ where: { id: req.params.id } });
  if (!invoice) return res.status(404).json({ error: "Not found" });
  res.json(invoice);
});

app.listen(3000);
