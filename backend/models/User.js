const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: { 
    type: String, 
    required: true,
    trim: true 
  },
  email: { 
    type: String, 
    required: true, 
    unique: true,
    lowercase: true 
  },
  password: { 
    type: String, 
    required: true 
  },
  role: { 
    type: String, 
    enum: ["user", "doctor"], 
    default: "user" 
  }, // <--- Yahan comma miss tha, ab fixed hai.
  
  // --- Permanent Factors (Freezed after Signup) ---
  dob: { 
    type: String, 
    required: true // Format: YYYY-MM-DD
  },
  bloodGroup: { 
    type: String, 
    required: true,
    enum: ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"] 
  },
  gender: { 
    type: String, 
    required: true,
    enum: ["Male", "Female", "Other"]
  },
  
  // --- Doctor Specific ---
  licenseNumber: { 
    type: String,
    required: function() { return this.role === 'doctor'; } // Sirf doctors ke liye mandatory
  }
}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);