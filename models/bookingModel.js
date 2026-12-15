import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema({

    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },

    showId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Show',
        required: true,
        index: true
    },

    seats: [
        {
            seatId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Seat', required: true },
            seatLabel: { type: String, required: true },
            seatType:  { type: String, required: true },
            price:     { type: Number, required: true }
        }
    ],

    totalAmount: {
        type: Number,
        required: true
    },

    paymentStatus: {
        type: String,
        enum: ['PAID'],
        default: 'PAID'
    },

    status: {
        type: String,
        enum: ['CONFIRMED', 'CANCELLED'],
        default: 'CONFIRMED'
    }

}, { timestamps: true });

const Booking = mongoose.model('Booking', bookingSchema);

export default Booking;
