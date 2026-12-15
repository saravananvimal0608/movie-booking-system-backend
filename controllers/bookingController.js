import Booking from '../models/bookingModel.js';
import Seat from '../models/seatModel.js';
import Show from '../models/showModel.js';

export const confirmBooking = async (req, res) => {
    try {
        const userId = req.user.id;
        const { showId, seatIds } = req.body;

        if (!showId || !Array.isArray(seatIds) || !seatIds.length) {
            return res.status(400).json({ success: false, message: 'showId and seatIds are required' });
        }

        const show = await Show.findById(showId);
        if (!show || show.status !== 'ACTIVE') {
            return res.status(404).json({ success: false, message: 'Show not found or inactive' });
        }

        const seats = await Seat.find({ _id: { $in: seatIds }, screenId: show.screenId, isActive: true });
        if (seats.length !== seatIds.length) {
            return res.status(400).json({ success: false, message: 'One or more seats are invalid or inactive' });
        }

        // Prevent double booking
        const alreadyBooked = await Booking.findOne({
            showId,
            'seats.seatId': { $in: seatIds },
            paymentStatus: 'PAID',
            status: 'CONFIRMED'
        });
        if (alreadyBooked) {
            return res.status(409).json({ success: false, message: 'One or more seats are already booked' });
        }

        const totalAmount = seats.reduce((sum, seat) => sum + seat.price, 0);

        const booking = await Booking.create({
            userId,
            showId,
            seats: seats.map(s => ({
                seatId: s._id,
                seatLabel: s.seatLabel,
                seatType: s.seatType,
                price: s.price
            })),
            totalAmount,
            paymentStatus: 'PAID',
            status: 'CONFIRMED'
        });

        // Emit real-time seat update
        const io = req.app.get('io');
        if (io) {
            io.to(showId.toString()).emit('seats-booked', {
                showId,
                bookedSeatIds: booking.seats.map(s => s.seatId)
            });
        }

        return res.status(201).json({ success: true, message: 'Booking confirmed!', data: booking });

    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getBookedSeats = async (req, res) => {
    try {
        const { showId } = req.params;
        const bookings = await Booking.find({
            showId,
            paymentStatus: 'PAID',
            status: 'CONFIRMED'
        }).select('seats.seatId');

        const bookedSeatIds = bookings.flatMap(b => b.seats.map(s => s.seatId));
        return res.status(200).json({ success: true, data: bookedSeatIds });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getBookingById = async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.bookingId)
            .populate({ path: 'showId', populate: { path: 'movieId', select: 'title posterUrl' } });

        if (!booking) {
            return res.status(404).json({ success: false, message: 'Booking not found' });
        }
        if (booking.userId.toString() !== req.user.id) {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }
        return res.status(200).json({ success: true, data: booking });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getMyBookings = async (req, res) => {
    try {
        const userId = req.user.id;
        const bookings = await Booking.find({ userId, paymentStatus: 'PAID' })
            .populate('showId', 'showDate startTime endTime')
            .populate('seats.seatId', 'seatLabel seatType')
            .sort({ createdAt: -1 });

        return res.status(200).json({ success: true, data: bookings });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
