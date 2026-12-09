import express from 'express'
import authMiddleware from '../middleware/auth.js'
import superAdminAndTheatreOwnerMiddleware from '../middleware/superAdminAndTheatreOwnerMiddleware.js'
import upload from '../middleware/upload.js'
import { addMovie, getAllMovies, updateMovie, deleteMovie, getMovieByTheatreId } from '../controllers/movieController.js'

const router = express.Router()

router.post('/add', authMiddleware, superAdminAndTheatreOwnerMiddleware, upload.fields([{ name: 'poster', maxCount: 1 }, { name: 'banner', maxCount: 1 }]), addMovie)
router.get('/all', authMiddleware, superAdminAndTheatreOwnerMiddleware, getAllMovies)
router.get('/:id', getMovieByTheatreId)
router.put('/update/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, upload.fields([{ name: 'poster', maxCount: 1 }, { name: 'banner', maxCount: 1 }]), updateMovie)
router.delete('/delete/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, deleteMovie)


// super admin 

export default router
