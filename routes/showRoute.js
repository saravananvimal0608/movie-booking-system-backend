import express from 'express'
import authMiddleware from '../middleware/auth.js'
import superAdminAndTheatreOwnerMiddleware from '../middleware/superAdminAndTheatreOwnerMiddleware.js'
import { createShow, getAllShows, getShowById, updateShow, deleteShow, deleteManyShows, getAllShowsUsers, getAllShowsByMovieName } from '../controllers/showController.js'

const router = express.Router()

router.get('/getAllShowsByMovieName', getAllShowsByMovieName)
router.post('/add', authMiddleware, superAdminAndTheatreOwnerMiddleware, createShow)
router.get('/all', authMiddleware, superAdminAndTheatreOwnerMiddleware, getAllShows)
router.get('/allUsersShows',getAllShowsUsers)

router.get('/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, getShowById)
router.put('/update/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, updateShow)
router.delete('/delete/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, deleteShow)
router.delete('/deleteMany', authMiddleware, superAdminAndTheatreOwnerMiddleware, deleteManyShows)



export default router
