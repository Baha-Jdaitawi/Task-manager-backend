export const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

 
  console.error('Error:', err);


  if (err.code === '23505') {
    const field = err.detail?.match(/\(([^)]+)\)/)?.[1] || 'field';
    error.message = `${field} already exists`;
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }


  if (err.code === '23503') {
    error.message = 'Referenced resource not found';
    return res.status(404).json({
      success: false,
      message: error.message,
    });
  }

 
  if (err.code === '23502') {
    const field = err.column || 'field';
    error.message = `${field} is required`;
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

 
  res.status(err.statusCode || 500).json({
    success: false,
    message: error.message || 'Server Error',
  });
};


export const notFound = (req, res, next) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
};