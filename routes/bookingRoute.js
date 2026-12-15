import express from 'express';
import authMiddleware from '../middleware/auth.js';
import { confirmBooking, getBookedSeats, getBookingById, getMyBookings } from '../controllers/bookingController.js';

const router = express.Router();

router.post('/confirm', authMiddleware, confirmBooking);
router.get('/booked-seats/:showId', getBookedSeats);
router.get('/my-bookings', authMiddleware, getMyBookings);
router.get('/:bookingId', authMiddleware, getBookingById);

export default router;
