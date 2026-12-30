import mongoose from "mongoose";

// Attendance model for any staff (Employee/Intern)
const attendanceSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        refPath: 'userModel'
    },
    userModel: {
        type: String,
        required: true,
        enum: ['employee', 'intern']
    },
    userName: {
        type: String,
        required: false,
    },
    userEmail: {
        type: String,
        required: false,
    },
    date: {
        type: String,
        required: true,
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
    updatedAt: {
        type: Date,
        default: Date.now,
    },
    status: {
        type: String,
        required: false,
        default: "absent",
        enum: ["present", "absent", "leave"],
    },
    timeIn: {
        type: Date,
        required: false,
    }
});

attendanceSchema.index({ userId: 1, date: 1 }, { unique: true });

const Attendance = mongoose.model("attendance", attendanceSchema);

let indexesEnsured = false;

export const ensureAttendanceIndexes = async () => {
    if (indexesEnsured) return;
    try {
        const indexes = await Attendance.collection.indexes();
        const hasStaleIndex = indexes.some((idx) => idx.name === "employeeId_1_date_1");
        if (hasStaleIndex) {
            await Attendance.collection.dropIndex("employeeId_1_date_1");
            console.log("[Attendance] Dropped stale index employeeId_1_date_1");
        }
        await Attendance.createIndexes();
        indexesEnsured = true;
    } catch (err) {
        if (err?.code === 27 || err?.codeName === "IndexNotFound") {
            indexesEnsured = true;
        } else {
            console.warn("[Attendance Index Warning]:", err.message);
        }
    }
};

export default Attendance;