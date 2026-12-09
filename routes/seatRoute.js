import express from 'express'
import authMiddleware from '../middleware/auth.js'
import { createSeats, getSeatsByScreenId, updateSeat, deleteSeat, deleteSeatsByScreenId, deleteMultipleSeats } from '../controllers/seatController.js'
import superAdminAndTheatreOwnerMiddleware from '../middleware/superAdminAndTheatreOwnerMiddleware.js'

const router = express.Router()

router.post('/create', authMiddleware, superAdminAndTheatreOwnerMiddleware, createSeats)
router.get('/screen/:screenId', authMiddleware, getSeatsByScreenId)
router.put('/update/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, updateSeat)
router.delete('/delete/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, deleteSeat)
router.delete('/deleteMany', authMiddleware, superAdminAndTheatreOwnerMiddleware, deleteMultipleSeats)
router.delete('/deleteAll/:screenId', authMiddleware, superAdminAndTheatreOwnerMiddleware, deleteSeatsByScreenId)

export default router
