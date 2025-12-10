import { verifyToken } from '../utils/jwt.js';
import { getOne } from '../config/database.js';


export const protect = async (req, res, next) => {
  try {
    // Get token from cookie
    const token = req.cookies.token;

   
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized to access this route',
      });
    }

   
    const decoded = verifyToken(token);

    if (!decoded) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired token',
      });
    }

   
    const user = await getOne(
      'SELECT id, username, email, full_name, role, is_active FROM users WHERE id = $1',
      [decoded.id]
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

   
    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: 'User account is deactivated',
      });
    }

   
    req.user = user;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error in authentication',
    });
  }
};


export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Role '${req.user.role}' is not authorized to access this route`,
      });
    }
    next();
  };
};