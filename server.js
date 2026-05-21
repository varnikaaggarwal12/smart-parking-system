const express = require("express");
const mongoose = require("mongoose");
const bodyParser = require("body-parser");
const { engine } = require("express-handlebars");
const Razorpay = require("razorpay");
const crypto = require("crypto");
const nodemailer = require("nodemailer");

const Slot = require("./models/Slot");
const Booking = require("./models/Booking");

const app = express();

/* DB */
mongoose.connect("mongodb://127.0.0.1:27017/parking");

/* EMAIL TRANSPORTER */

const transporter = nodemailer.createTransport({

    host: "smtp.gmail.com",

    port: 587,

    secure: false,

    auth: {

        user: "varnikaaggarwal12@gmail.com",
        pass: "xlxy mpjl ohoq dmyt"
    }
});
/* SEED SLOTS */
// async function seedSlots() {

//     const count = await Slot.countDocuments();

//     if (count > 0) {
//         console.log("✅ Slots already exist");
//         return;
//     }

//     const slots = [
//         {
//             slotNumber: "A1",
//             zone: "A",
//             category: "students",
//             latitude: 30.6428,
//             longitude: 76.8008,
//             status: "available"
//         },
//         {
//             slotNumber: "A2",
//             zone: "A",
//             category: "students",
//             latitude: 30.6430,
//             longitude: 76.8010,
//             status: "available"
//         },
//         {
//             slotNumber: "B1",
//             zone: "B",
//             category: "students",
//             latitude: 30.6432,
//             longitude: 76.8012,
//             status: "available"
//         },
//         {
//             slotNumber: "B2",
//             zone: "B",
//             category: "students",
//             latitude: 30.6434,
//             longitude: 76.8014,
//             status: "available"
//         }
//     ];

//     await Slot.insertMany(slots);

//     console.log("🚗 Slots created successfully!");
// }

// seedSlots();

/* Razorpay */
const razorpay = new Razorpay({
   key_id: "rzp_test_SjFnL6yoWyBlRD",
    key_secret: "NsUj2PqCGZgBuxNqJJZd7v5V"
});

/* VIEW ENGINE */
app.engine("hbs", engine({
    extname: "hbs",
    defaultLayout: "layout",
    runtimeOptions: {
        allowProtoPropertiesByDefault: true,
        allowProtoMethodsByDefault: true
    }
}));

app.set("view engine", "hbs");

/* MIDDLEWARE */
app.use(bodyParser.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static("public"));

/* AADHAAR VALIDATION */
function isValidAadhaar(aadhaar) {

    if (!/^\d{12}$/.test(aadhaar)) return false;

    const d = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],
    [3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],
    [6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],
    [9,8,7,6,5,4,3,2,1,0]];

    const p = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],
    [8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],
    [2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];

    let c = 0;

    let reversed = aadhaar.split('').reverse().map(Number);

    for (let i = 0; i < reversed.length; i++) {
        c = d[c][p[i % 8][reversed[i]]];
    }

    return c === 0;
}

/* HOME */
app.get("/", async (req, res) => {

    let bookings = await Booking.find().lean();
    const slots = await Slot.find().lean();
    
    // ✅ REMOVE EXPIRED BOOKINGS
    const now = new Date();
    for (let booking of bookings) {
        const [hours, minutes] = booking.exitTime.split(':');
        const exitDateTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0);
        
        if (exitDateTime < now) {
            // Delete expired booking and update slot status
            await Booking.deleteOne({ _id: booking._id });
            await Slot.findByIdAndUpdate(booking.slotId, { status: "available" });
        }
    }
    
    // Fetch fresh bookings after cleanup
    bookings = await Booking.find().lean();

    const finalSlots = slots.map(slot => {

        const booking = bookings.find(
            b => b.slotId.toString() === slot._id.toString()
        );

        return {
            ...slot,
            status: booking ? "booked" : "available",
            exitTime: booking ? booking.exitTime : null
        };
    });

    res.render("index", {
        slots: finalSlots
    });
});

/* BOOK PAGE */
app.post("/book", async (req, res) => {

    const {
        slotId,
        entry,
        exit,
        name,
        phone,
        aadhaar,
        email
    } = req.body;

    if (!isValidAadhaar(aadhaar)) {
        return res.send("❌ Invalid Aadhaar Number");
    }

    const slot = await Slot.findById(slotId).lean();

    if (!slot) {
        return res.send("❌ Invalid Slot");
    }

    res.render("checkout", {

        slot,
        slotNumber: slot.slotNumber,

        entry,
        exit,

        name,
        phone,
        aadhaar,
        email
    });
});

/* CREATE ORDER */
app.post("/create-order", async (req, res) => {

    try {

        const order = await razorpay.orders.create({

            amount: 1000,
            currency: "INR",
            receipt: "order_" + Date.now()
        });

        res.json(order);

    } catch (err) {

        console.log(err);

        res.status(500).send("Error creating order");
    }
});

/* VERIFY PAYMENT */
app.post("/verify-payment", async (req, res) => {

    try {

        const {

            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,

            slotId,
            entry,
            exit,

            name,
            phone,
            aadhaar,
            email

        } = req.body;

        const generated_signature = crypto
            .createHmac("sha256", razorpay.key_secret)
            .update(razorpay_order_id + "|" + razorpay_payment_id)
            .digest("hex");

        if (generated_signature !== razorpay_signature) {

            return res.json({
                success: false
            });
        }

        const slot = await Slot.findById(slotId);

        if (!slot) {

            return res.json({
                success: false
            });
        }

        /* SAVE BOOKING */

        await Booking.create({

            slotId,

            name,
            phone,
            aadhaar,
            email,

            entryTime: entry,
            exitTime: exit,

            paymentStatus: "Paid",

            paymentMethod: "Razorpay"
        });

        /* UPDATE SLOT */

        slot.status = "booked";

        await slot.save();

        /* SEND EMAIL */

        await transporter.sendMail({

            from: "YOUR_GMAIL@gmail.com",

            to: email,

            subject: "🚗 Smart Parking Booking Confirmation",

            html: `

            <div style="font-family:Arial;padding:20px">

                <h2 style="color:#4f46e5">
                    Payment Successful ✅
                </h2>

                <p>Hello <b>${name}</b>,</p>

                <p>Your slot has been booked successfully.</p>

                <hr>

                <p><b>Slot:</b> ${slot.slotNumber}</p>

                <p><b>Entry Time:</b> ${entry}</p>

                <p><b>Exit Time:</b> ${exit}</p>

                <p><b>Amount Paid:</b> ₹10</p>

                <p><b>Status:</b> Paid</p>

                <br>

                <p>
                    Thank you for using Smart Parking 🚗
                </p>

            </div>
            `
        });

        res.json({
            success: true
        });

    } catch (err) {

        console.log("VERIFY ERROR:", err);

        res.json({
            success: false
        });
    }
});

/* SERVER */

app.listen(3000, () => {

    console.log("🚀 Server running on port 3000");
});