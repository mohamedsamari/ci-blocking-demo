import express from "express";

const app = express();

app.get("/calc", (req, res) => {
  const result = eval(String(req.query.expr));
  res.send(String(result));
});

app.listen(3000);
