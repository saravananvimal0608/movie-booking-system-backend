import express from 'express'
import authMiddleware from '../middleware/auth.js';
import { createScreen, getScreensByTheatreId, updateScreen, deleteScreen } from '../controllers/screenController.js';
import superAdminMiddleware from '../middleware/superAdminMiddleware.js';
import superAdminAndTheatreOwnerMiddleware from '../middleware/superAdminAndTheatreOwnerMiddleware.js';


const router = express.Router();

router.post('/addscreen', authMiddleware, superAdminAndTheatreOwnerMiddleware, createScreen);
router.put('/update/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, updateScreen);
router.delete('/delete/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, deleteScreen);
router.get('/getScreensByTheatreId/:id', authMiddleware, superAdminAndTheatreOwnerMiddleware, getScreensByTheatreId);

// For super admin to get screens by theatre id
router.get('/getScreensByTheatreIdForAdmin/:id', authMiddleware, superAdminMiddleware, getScreensByTheatreId);

export default router;
