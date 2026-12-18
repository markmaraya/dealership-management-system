const mongoose = require("mongoose");

const GalleryImageSchema = new mongoose.Schema(
  {
    _id: String,
    imageUrl: { type: String, trim: true },
    uploaded: { type: Date, default: Date.now },
    unitCode: { type: String, trim: true, uppercase: true },
  },
  { _id: false },
);

const UnitsSchema = new mongoose.Schema(
  {
    id: String,
    unitCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    makeAndModel: { type: String, trim: true },
    bodyType: { type: String, trim: true },
    chasisCode: { type: String, trim: true },
    status: { type: String, trim: true },
    expenses: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Expenses",
      },
    ],
    imageFile: GalleryImageSchema,
  },
  { collection: "units" },
);

UnitsSchema.index(
  { unitCode: 1 },
  {
    unique: true,
    collation: { locale: "en", strength: 2 },
  },
);

module.exports = mongoose.model("Units", UnitsSchema);
