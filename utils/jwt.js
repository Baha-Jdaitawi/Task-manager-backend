import jwt from 'jsonwebtoken';

// Generate JWT token
export const generateToken = (payload) => {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE,
  });
};

// Verify JWT token
export const verifyToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return null;
  }
};

// Send token in HTTP-only cookie
export const sendTokenResponse = (user, statusCode, res) => {
 
  const token = generateToken({
    id: user.id,
    email: user.email,
    role: user.role,
  });

 
  const options = {
    expires: new Date(
      Date.now() + process.env.COOKIE_EXPIRE * 24 * 60 * 60 * 1000
    ),
    httpOnly: true, 
    secure: process.env.NODE_ENV === 'production', 
    sameSite: 'strict', 
  };

 
  const { password_hash, ...userWithoutPassword } = user;

  res.status(statusCode).cookie('token', token, options).json({
    success: true,
    user: userWithoutPassword,
  });
};