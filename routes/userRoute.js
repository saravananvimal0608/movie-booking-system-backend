import express from 'express'
import { getUsers, getTheatreOwners, registerUser, verifyOtp, loginSendOtp, loginVerifyOtp, registerUserSuperAdmin, updateUser, deleteUser } from '../controllers/userController.js';
import authMiddleware from '../middleware/auth.js';
import superAdminMiddleware from '../middleware/superAdminMiddleware.js';

const router = express.Router();

router.get('/', getUsers)
router.get('/theatreOwners', authMiddleware, superAdminMiddleware, getTheatreOwners)
router.post('/register', registerUser)
router.post('/verify-otp', verifyOtp)
router.post('/login', loginSendOtp)
router.post('/login/verify-otp', loginVerifyOtp)

router.post('/registerUserSuperAdmin', authMiddleware, superAdminMiddleware, registerUserSuperAdmin)
router.put('/update/:id', authMiddleware, superAdminMiddleware, updateUser)
router.delete('/delete/:id', authMiddleware, superAdminMiddleware, deleteUser)
export default router