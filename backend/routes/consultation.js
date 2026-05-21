const express = require("express");
const router = express.Router();
const multer = require("multer");
const fs = require("fs");
const Consultation = require("../models/Consultation");
const auth = require("../middleware/auth");

// Ensure upload directory exists
if (!fs.existsSync("uploads/")) {
  fs.mkdirSync("uploads/");
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => { cb(null, "uploads/"); },
  filename: (req, file, cb) => { cb(null, `${Date.now()}-${file.originalname}`); }
});
const upload = multer({ storage: storage });

// --- A. SMART FETCH: Busy Slots (Strict Date + Doctor Match) ---
router.get("/busy-slots", async (req, res) => {
  try {
    const { practitioner, date } = req.query; 
    if (!practitioner || !date) return res.json([]);

    // 1. Doctor Name Cleaning (Prefix hatana taaki match miss na ho)
    const baseName = practitioner.replace(/^Dr\.\s+/i, ""); 
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // 2. Strict Query
    const busyBookings = await Consultation.find({
      // Doctor match handle karna (with/without Dr. prefix)
      $or: [
        { practitioner: practitioner },
        { practitioner: new RegExp(baseName, 'i') }
      ],
      date: date, // EXACT DATE MATCH (No more cross-date leaks)
      $or: [
        { status: { $in: ["Confirmed", "Completed"] } }, 
        { status: "Reserved", createdAt: { $gte: twentyFourHoursAgo } } 
      ]
    }).select("time");

    // Duplicate times remove karke array bhejna
    const busyTimes = [...new Set(busyBookings.map(b => b.time.trim()))];
    res.json(busyTimes);
  } catch (err) {
    console.error("Busy slots error:", err);
    res.status(500).json([]);
  }
});

// --- B. Book a Consultation (With Pre-Booking Check) ---
router.post("/", auth, upload.single("report"), async (req, res) => {
  try {
    const { date, time, practitioner } = req.body;
    const baseName = practitioner.replace(/^Dr\.\s+/i, "");
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // Double check: Slot khali hai ya nahi booking se pehle
    const existingSlot = await Consultation.findOne({
      $or: [
        { practitioner: practitioner },
        { practitioner: new RegExp(baseName, 'i') }
      ],
      date,
      time,
      $or: [
        { status: { $in: ["Confirmed", "Completed"] } },
        { status: "Reserved", createdAt: { $gte: twentyFourHoursAgo } }
      ]
    });

    if (existingSlot) {
      return res.status(400).json({ message: "This slot is already booked for this date." });
    }

    const newBooking = new Consultation({
      ...req.body,
      userId: req.userId || req.user?.id,
      reportFile: req.file ? req.file.path : null,
      status: "Reserved",
      createdAt: new Date()
    });

    await newBooking.save();
    res.status(201).json({ message: "Slot reserved successfully!", booking: newBooking });
  } catch (err) {
    console.error("Booking error:", err);
    res.status(500).json({ message: "Server error during booking" });
  }
});

// --- C. Doctor Dashboard Requests ---
router.get("/doctor-requests", auth, async (req, res) => {
  try {
    const doctorName = req.query.name; 
    if (!doctorName) return res.status(400).json({ message: "Doctor name required" });

    const baseName = doctorName.replace(/^Dr\.\s+/i, ""); 

    const requests = await Consultation.find({
      $or: [
        { practitioner: doctorName },
        { practitioner: new RegExp(baseName, 'i') }
      ]
    }).sort({ createdAt: -1 });

    res.json(requests);
  } catch (err) {
    res.status(500).json({ message: "Error fetching requests" });
  }
});

// --- D. My Bookings (For Patient) ---
router.get("/my-bookings", auth, async (req, res) => {
  try {
    const bookings = await Consultation.find({ userId: req.userId || req.user?.id }).sort({ createdAt: -1 });
    res.json(bookings);
  } catch (err) { res.status(500).json({ message: "Error" }); }
});

// --- E. Update Status ---
router.put("/update-status/:id", auth, async (req, res) => {
  try {
    const updated = await Consultation.findByIdAndUpdate(
      req.params.id, 
      { status: req.body.status }, 
      { new: true }
    );
    res.json(updated);
  } catch (err) { res.status(500).send(err); }
});

// --- F. Update Prescription & Complete ---
router.put("/update-prescription/:id", auth, async (req, res) => {
  try {
    const { medicines, lifestyle, notes, status } = req.body;
    const updated = await Consultation.findByIdAndUpdate(
      req.params.id,
      { medicines, lifestyle, notes, status: status || "Completed" },
      { new: true }
    );
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: "Error saving prescription" });
  }
});

module.exports = router;