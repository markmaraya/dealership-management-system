const express = require("express");
const router = express.Router();
const Units = require("../models/Units.js");
const Expenses = require("../models/Expenses.js");

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeUnitCode(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase();
}

function isDuplicateKeyError(err) {
  return Boolean(
    err &&
    (err.code === 11000 ||
      (err.cause && err.cause.code === 11000) ||
      (typeof err.message === "string" && err.message.includes("E11000"))),
  );
}

// list data
router.get("/", async function (req, res, next) {
  try {
    const units = await Units.find().exec();
    return res.json(units);
  } catch (err) {
    return next(err);
  }
});

// get data by unitCode
router.get("/unitCode/:unitCode", async function (req, res, next) {
  try {
    const normalized = String(req.params.unitCode ?? "").trim();
    if (!normalized) {
      return res.json([]);
    }

    const units = await Units.find({
      unitCode: new RegExp(`^${escapeRegex(normalized)}$`, "i"),
    }).exec();

    return res.json(units);
  } catch (err) {
    return next(err);
  }
});

// get data by id
router.get("/:id", async function (req, res, next) {
  try {
    const unit = await Units.findById(req.params.id).exec();
    if (!unit) {
      return res.status(404).json({ message: "Unit not found" });
    }
    return res.json(unit);
  } catch (err) {
    return next(err);
  }
});

// post data
router.post("/", async function (req, res, next) {
  try {
    const payload = { ...req.body };
    if (typeof payload.unitCode === "string") {
      payload.unitCode = normalizeUnitCode(payload.unitCode);
    }

    const created = await Units.create(payload);
    return res.status(201).json(created);
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return res.status(409).json({ message: "Unit code already exists" });
    }
    console.error(err);
    return next(err);
  }
});

// put data
router.put("/:id", async function (req, res, next) {
  try {
    const payload = { ...req.body };
    const unitId = req.params.id;

    if (typeof payload.unitCode === "string") {
      const normalizedCode = normalizeUnitCode(payload.unitCode);
      payload.unitCode = normalizedCode;

      if (normalizedCode) {
        const duplicate = await Units.findOne({
          _id: { $ne: unitId },
          unitCode: new RegExp(`^${escapeRegex(normalizedCode)}$`, "i"),
        })
          .select("_id")
          .lean()
          .exec();

        if (duplicate) {
          return res.status(409).json({ message: "Unit code already exists" });
        }
      }
    }

    const updated = await Units.findByIdAndUpdate(unitId, payload, {
      new: true,
      runValidators: true,
    }).exec();

    if (!updated) {
      return res.status(404).json({ message: "Unit not found" });
    }

    return res.json(updated);
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return res.status(409).json({ message: "Unit code already exists" });
    }
    console.error(err);
    return next(err);
  }
});

// delete data by id
router.delete("/:id", async function (req, res, next) {
  try {
    const deleted = await Units.findByIdAndDelete(req.params.id).exec();
    if (!deleted) {
      return res.status(404).json({ message: "Unit not found" });
    }
    return res.json(deleted);
  } catch (err) {
    return next(err);
  }
});

// Expenses

router.get("/expenses/:unitCode", async function (req, res, next) {
  try {
    const expenses = await Expenses.find({
      unitCode: req.params.unitCode,
    }).exec();
    return res.json(expenses);
  } catch (err) {
    return next(err);
  }
});

router.get("/expenses/id/:id", async function (req, res, next) {
  try {
    const expense = await Expenses.findById(req.params.id).exec();
    if (!expense) {
      return res.status(404).json({ message: "Expense not found" });
    }
    return res.json(expense);
  } catch (err) {
    return next(err);
  }
});

router.post("/expenses", async function (req, res, next) {
  try {
    const created = await Expenses.create(req.body);
    return res.status(201).json(created);
  } catch (err) {
    console.error(err);
    return next(err);
  }
});

router.put("/expenses/:id", async function (req, res, next) {
  try {
    const updated = await Expenses.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    }).exec();
    if (!updated) {
      return res.status(404).json({ message: "Expense not found" });
    }
    return res.json(updated);
  } catch (err) {
    console.error(err);
    return next(err);
  }
});

router.delete("/expenses/:id", async function (req, res, next) {
  try {
    const deleted = await Expenses.findByIdAndDelete(req.params.id).exec();
    if (!deleted) {
      return res.status(404).json({ message: "Expense not found" });
    }
    return res.json(deleted);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
