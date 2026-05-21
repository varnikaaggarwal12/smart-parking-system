const mongoose = require("mongoose");

const slotSchema = new mongoose.Schema({
    slotNumber: String,
    zone: String,
    category: {
        type: String,
        enum: ["students", "faculty", "parents", "visitors"],
        default: "students"
    },
    latitude: Number,
    longitude: Number,
    status: {
        type: String,
        default: "available"
    }
});

module.exports = mongoose.model("Slot", slotSchema);