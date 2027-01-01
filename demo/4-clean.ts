import express from "express";
import { db, requireLogin } from "./lib";

const app = express();

// Returns one invoice, only if it belongs to the logged-in user.
app.get("/invoices/:id", requireLogin, async (req, res) => {
  const invoice = await db.invoice.findFirst({
    where: { id: req.params.id, ownerId: req.user.id },
  });
  if (!invoice) return res.status(404).json({ error: "Not found" });
  res.json({ id: invoice.id, total: invoice.total });
});

app.listen(3000);
