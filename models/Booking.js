const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema({

    slotId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Slot",
        required: true
    },

    name: String,

    phone: String,

    email: String, // ✅ NEW EMAIL FIELD

    aadhaar: String,

    entryTime: String,

    exitTime: String,

    paymentStatus: String,

    paymentAmount: {
        type: Number,
        default: 10
    },

    paymentMethod: {
        type: String,
        default: "Online"
    },

    bookingTime: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model("Booking", bookingSchema);