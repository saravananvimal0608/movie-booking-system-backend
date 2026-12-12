import express from 'express'
import authMiddleware from '../middleware/auth.js'
import superAdminAndTheatreOwnerMiddleware from '../middleware/superAdminAndTheatreOwnerMiddleware.js';
import upload from '../middleware/upload.js'
import { createTheatre, getSingleTheatre, getTheatres, updateTheatre, deleteTheatre, getTheatresForUsers } from '../controllers/theatreController.js';
import superAdminMiddleware from '../middleware/superAdminMiddleware.js';

const router = express.Router();

// Public — no auth required
router.get('/getAllTheatresUsers', getTheatresForUsers);

router.post('/add', authMiddleware, superAdminAndTheatreOwnerMiddleware, upload.array('images', 5), createTheatre);
router.put('/update/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, upload.array('images', 5), updateTheatre);
router.delete('/delete/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, deleteTheatre);
router.get('/getSingleTheatre/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, getSingleTheatre)
router.get('/getAllTheatre', authMiddleware, superAdminAndTheatreOwnerMiddleware, getTheatres);

// For super admin to get all theatres
router.get('/getSingleTheatreadmin/:id', authMiddleware, superAdminMiddleware, getSingleTheatre)


export default router
