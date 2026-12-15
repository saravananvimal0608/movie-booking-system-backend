import express from 'express'
import authMiddleware from '../middleware/auth.js'
import superAdminAndTheatreOwnerMiddleware from '../middleware/superAdminAndTheatreOwnerMiddleware.js'
import upload from '../middleware/upload.js'
import { addMovie, getAllMovies, updateMovie, deleteMovie, deleteManyMovies, getMovieByTheatreId, getAllMoviesForUsers, getMovieById } from '../controllers/movieController.js'

const router = express.Router()

// Public — no auth required
router.get('/allUsers', getAllMoviesForUsers)
router.get('/detail/:id', getMovieById)
router.post('/add', authMiddleware, superAdminAndTheatreOwnerMiddleware, upload.fields([{ name: 'poster', maxCount: 1 }, { name: 'banner', maxCount: 1 }, { name: 'castImages', maxCount: 20 }]), addMovie)
router.get('/all', authMiddleware, superAdminAndTheatreOwnerMiddleware, getAllMovies)
router.get('/:id', getMovieByTheatreId)
router.put('/update/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, upload.fields([{ name: 'poster', maxCount: 1 }, { name: 'banner', maxCount: 1 }, { name: 'castImages', maxCount: 20 }]), updateMovie)
router.delete('/delete/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, deleteMovie)
router.delete('/deleteMany', authMiddleware, superAdminAndTheatreOwnerMiddleware, deleteManyMovies)


// super admin 

export default router
