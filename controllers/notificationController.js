import { getOne, getMany, insertOne, updateOne, deleteOne } from '../config/database.js';


export const createNotification = async (req, res, next) => {
  try {
    const { user_id, workspace_id, type, title, message, entity_type, entity_id, link } = req.body;

   
    if (!user_id || !type || !title) {
      return res.status(400).json({
        success: false,
        message: 'Please provide user_id, type, and title',
      });
    }

   
    const notification = await insertOne(
      `INSERT INTO notifications (user_id, workspace_id, type, title, message, entity_type, entity_id, link) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
       RETURNING *`,
      [user_id, workspace_id || null, type, title, message || null, entity_type || null, entity_id || null, link || null]
    );

    res.status(201).json({
      success: true,
      notification,
    });
  } catch (error) {
    next(error);
  }
};


export const getMyNotifications = async (req, res, next) => {
  try {
    const { is_read, workspace_id, limit = 50 } = req.query;

    let query = `
      SELECT * FROM notifications 
      WHERE user_id = $1
    `;

    const params = [req.user.id];
    let paramCount = 2;

    if (is_read !== undefined) {
      query += ` AND is_read = $${paramCount++}`;
      params.push(is_read === 'true');
    }

    if (workspace_id) {
      query += ` AND workspace_id = $${paramCount++}`;
      params.push(workspace_id);
    }

    query += ` ORDER BY created_at DESC LIMIT $${paramCount}`;
    params.push(parseInt(limit));

    const notifications = await getMany(query, params);

   
    const unreadCount = await getOne(
      'SELECT COUNT(*) as count FROM notifications WHERE user_id = $1 AND is_read = false',
      [req.user.id]
    );

    res.status(200).json({
      success: true,
      count: notifications.length,
      unread_count: parseInt(unreadCount.count),
      notifications,
    });
  } catch (error) {
    next(error);
  }
};


export const getNotification = async (req, res, next) => {
  try {
    const { id } = req.params;

    const notification = await getOne(
      'SELECT * FROM notifications WHERE id = $1',
      [id]
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found',
      });
    }

    
    if (notification.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this notification',
      });
    }

    res.status(200).json({
      success: true,
      notification,
    });
  } catch (error) {
    next(error);
  }
};


export const markAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;

    
    const notification = await getOne(
      'SELECT user_id FROM notifications WHERE id = $1',
      [id]
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found',
      });
    }

    
    if (notification.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this notification',
      });
    }

   
    const updatedNotification = await updateOne(
      `UPDATE notifications 
       SET is_read = true, read_at = CURRENT_TIMESTAMP 
       WHERE id = $1 
       RETURNING *`,
      [id]
    );

    res.status(200).json({
      success: true,
      notification: updatedNotification,
    });
  } catch (error) {
    next(error);
  }
};


export const markAllAsRead = async (req, res, next) => {
  try {
    await updateOne(
      `UPDATE notifications 
       SET is_read = true, read_at = CURRENT_TIMESTAMP 
       WHERE user_id = $1 AND is_read = false 
       RETURNING *`,
      [req.user.id]
    );

    res.status(200).json({
      success: true,
      message: 'All notifications marked as read',
    });
  } catch (error) {
    next(error);
  }
};


export const deleteNotification = async (req, res, next) => {
  try {
    const { id } = req.params;

    
    const notification = await getOne(
      'SELECT user_id FROM notifications WHERE id = $1',
      [id]
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found',
      });
    }

   
    if (notification.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this notification',
      });
    }

  
    await deleteOne('DELETE FROM notifications WHERE id = $1', [id]);

    res.status(200).json({
      success: true,
      message: 'Notification deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};


export const clearReadNotifications = async (req, res, next) => {
  try {
    await deleteOne(
      'DELETE FROM notifications WHERE user_id = $1 AND is_read = true',
      [req.user.id]
    );

    res.status(200).json({
      success: true,
      message: 'All read notifications cleared',
    });
  } catch (error) {
    next(error);
  }
};


export const getUnreadCount = async (req, res, next) => {
  try {
    const result = await getOne(
      'SELECT COUNT(*) as count FROM notifications WHERE user_id = $1 AND is_read = false',
      [req.user.id]
    );

    res.status(200).json({
      success: true,
      unread_count: parseInt(result.count),
    });
  } catch (error) {
    next(error);
  }
};