const express = require("express");
const cors = require("cors");
const app = express();

app.use(cors()); // Allow the terminal to fetch from any origin
app.use(express.json());

// Store latest prices in memory
let priceData = {
  mnq: { price: 29845, high: 29845, low: 29845, open: 29845, volume: 0, time: Date.now() },
  mes: { price: 7543,  high: 7543,  low: 7543,  open: 7543,  volume: 0, time: Date.now() },
  lastUpdate: Date.now(),
  source: "default",
};

// ─── TradingView Webhook endpoint ─────────────────────────────────────────────
// TradingView sends JSON here on every bar close
app.post("/webhook", (req, res) => {
  try {
    const body = req.body;
    console.log("Webhook received:", JSON.stringify(body));

    // TradingView webhook format:
    // { ticker: "MNQ1!", close: 29845.50, high: 29853, low: 29841.50, open: 29842.75, volume: 1234, time: "..." }
    const ticker  = (body.ticker || body.symbol || "").toUpperCase();
    const price   = parseFloat(body.close || body.price || body.c || 0);
    const high    = parseFloat(body.high  || body.h || price);
    const low     = parseFloat(body.low   || body.l || price);
    const open    = parseFloat(body.open  || body.o || price);
    const volume  = parseFloat(body.volume || body.v || 0);

    if (!price || price < 1000) {
      return res.status(400).json({ error: "Invalid price" });
    }

    const isMNQ = ticker.includes("MNQ") || ticker.includes("NQ");
    const isMES = ticker.includes("MES") || ticker.includes("ES");

    if (isMNQ) {
      priceData.mnq = { price, high, low, open, volume, time: Date.now() };
      priceData.source = "tradingview";
      priceData.lastUpdate = Date.now();
      console.log(`✓ MNQ updated: ${price}`);
    } else if (isMES) {
      priceData.mes = { price, high, low, open, volume, time: Date.now() };
      priceData.source = "tradingview";
      priceData.lastUpdate = Date.now();
      console.log(`✓ MES updated: ${price}`);
    } else {
      // Unknown ticker — try to guess from price range
      if (price > 20000) {
        priceData.mnq = { price, high, low, open, volume, time: Date.now() };
        priceData.lastUpdate = Date.now();
        console.log(`✓ MNQ (guessed) updated: ${price}`);
      } else if (price > 4000) {
        priceData.mes = { price, high, low, open, volume, time: Date.now() };
        priceData.lastUpdate = Date.now();
        console.log(`✓ MES (guessed) updated: ${price}`);
      }
    }

    res.json({ ok: true, mnq: priceData.mnq.price, mes: priceData.mes.price });
  } catch (err) {
    console.error("Webhook error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ─── Price feed endpoint (terminal polls this) ────────────────────────────────
app.get("/price", (req, res) => {
  const age = Date.now() - priceData.lastUpdate;
  res.json({
    mnq:  priceData.mnq.price,
    mes:  priceData.mes.price,
    mnqH: priceData.mnq.high,
    mnqL: priceData.mnq.low,
    mnqO: priceData.mnq.open,
    mesH: priceData.mes.high,
    mesL: priceData.mes.low,
    mesO: priceData.mes.open,
    lastUpdate: priceData.lastUpdate,
    ageSeconds: Math.floor(age / 1000),
    source: priceData.source,
    live: age < 60000, // true if updated within 60 seconds
  });
});

// ─── Health check ─────────────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    status: "online",
    mnq: priceData.mnq.price,
    mes: priceData.mes.price,
    lastUpdate: new Date(priceData.lastUpdate).toISOString(),
    source: priceData.source,
  });
});

// ─── Manual price update (for testing) ────────────────────────────────────────
app.post("/manual", (req, res) => {
  const { mnq, mes } = req.body;
  if (mnq && mnq > 20000) {
    priceData.mnq = { ...priceData.mnq, price: mnq, time: Date.now() };
  }
  if (mes && mes > 4000) {
    priceData.mes = { ...priceData.mes, price: mes, time: Date.now() };
  }
  priceData.lastUpdate = Date.now();
  priceData.source = "manual";
  res.json({ ok: true, mnq: priceData.mnq.price, mes: priceData.mes.price });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n✓ ICT Price Server running on port ${PORT}`);
  console.log(`  POST /webhook  — TradingView sends data here`);
  console.log(`  GET  /price    — Terminal fetches from here`);
  console.log(`  GET  /         — Health check\n`);
});
