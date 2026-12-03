
const superAdminAndTheatreOwnerMiddleware = (req, res, next) => {
    const { role } = req.user;

    const allowedRoles = ['SUPER_ADMIN', 'TheatreOwner'];

    if (!allowedRoles.includes(role)) {
        return res.status(403).json({
            message: "Only Admin and Theatre Owner can create theatre",
            success: false
        });
    }

    next();
};

export default superAdminAndTheatreOwnerMiddleware;
