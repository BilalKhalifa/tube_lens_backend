const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');

const analyzeRoutes = require('./routes/analyze.routes');
const compareRoutes = require('./routes/compare.routes');

const app = express();

connectDB();

app.use(cors({
  origin: "*",
  methods: ["GET", "POST"],
  credentials: true
}));

app.use(express.json());

app.use('/api/analyze', analyzeRoutes);
app.use('/api/compare', compareRoutes);


app.get('/', (req, res) => {
  res.send('YT Analyzer Backend Running');
});

module.exports = app;
