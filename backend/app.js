require("dotenv").config();

const express = require("express");
const path = require("path");
const cookieParser = require("cookie-parser");
const logger = require("morgan");
const mongoose = require("mongoose");
const cors = require("cors");

const mongoUri = process.env.MONGODB_URI || "mongodb://localhost/units-report";

mongoose.connect(mongoUri, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
  useCreateIndex: true,
});

mongoose.connection.on("error", (err) => {
  console.error("MongoDB connection error:", err);
});

mongoose.connection.on("disconnected", () => {
  console.warn("MongoDB disconnected");
});

const indexRouter = require("./routes/index");
const usersRouter = require("./routes/users");
const salesRouter = require("./routes/sales");
const galleryRouter = require("./routes/gallery");

const app = express();

app.use(cors());
app.use(logger("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

app.use("/", indexRouter);
app.use("/users", usersRouter);
app.use("/api", salesRouter);
app.use("/gallery", galleryRouter);

app.use((err, req, res, next) => {
  if (err && err.name === "CastError") {
    return res.status(400).json({ message: "Invalid identifier format" });
  }

  const status = err.status || err.statusCode || 500;
  console.error(err);
  return res.status(status).json({
    message: err.message || "Internal server error",
  });
});

module.exports = app;
