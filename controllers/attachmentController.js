import { getOne, getMany, insertOne, deleteOne } from '../config/database.js';


export const uploadAttachment = async (req, res, next) => {
  try {
    const { task_id, file_name, file_path, file_type, file_size, mime_type } = req.body;

   
    if (!task_id || !file_name || !file_path) {
      return res.status(400).json({
        success: false,
        message: 'Please provide task_id, file_name, and file_path',
      });
    }

 
    const task = await getOne('SELECT workspace_id FROM tasks WHERE id = $1', [task_id]);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found',
      });
    }

    const workspaceMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [task.workspace_id, req.user.id]
    );

    if (!workspaceMembership) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this task',
      });
    }

  
    const attachment = await insertOne(
      `INSERT INTO attachments (task_id, uploaded_by, file_name, file_path, file_type, file_size, mime_type) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) 
       RETURNING *`,
      [task_id, req.user.id, file_name, file_path, file_type || null, file_size || null, mime_type || null]
    );

    
    const attachmentWithDetails = await getOne(
      `SELECT a.*, u.full_name, u.username
       FROM attachments a
       LEFT JOIN users u ON a.uploaded_by = u.id
       WHERE a.id = $1`,
      [attachment.id]
    );

    res.status(201).json({
      success: true,
      attachment: attachmentWithDetails,
    });
  } catch (error) {
    next(error);
  }
};


export const getAttachments = async (req, res, next) => {
  try {
    const { task_id } = req.query;

    if (!task_id) {
      return res.status(400).json({
        success: false,
        message: 'Please provide task_id',
      });
    }

   
    const task = await getOne('SELECT workspace_id FROM tasks WHERE id = $1', [task_id]);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found',
      });
    }

    const workspaceMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [task.workspace_id, req.user.id]
    );

    if (!workspaceMembership) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this task',
      });
    }

   
    const attachments = await getMany(
      `SELECT a.*, u.full_name, u.username, u.avatar_url
       FROM attachments a
       LEFT JOIN users u ON a.uploaded_by = u.id
       WHERE a.task_id = $1
       ORDER BY a.created_at DESC`,
      [task_id]
    );

    res.status(200).json({
      success: true,
      count: attachments.length,
      attachments,
    });
  } catch (error) {
    next(error);
  }
};


export const getAttachment = async (req, res, next) => {
  try {
    const { id } = req.params;

    const attachment = await getOne(
      `SELECT a.*, u.full_name, u.username, t.workspace_id
       FROM attachments a
       LEFT JOIN users u ON a.uploaded_by = u.id
       LEFT JOIN tasks t ON a.task_id = t.id
       WHERE a.id = $1`,
      [id]
    );

    if (!attachment) {
      return res.status(404).json({
        success: false,
        message: 'Attachment not found',
      });
    }

  
    const workspaceMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [attachment.workspace_id, req.user.id]
    );

    if (!workspaceMembership) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this attachment',
      });
    }

    res.status(200).json({
      success: true,
      attachment,
    });
  } catch (error) {
    next(error);
  }
};


export const deleteAttachment = async (req, res, next) => {
  try {
    const { id } = req.params;

    
    const attachment = await getOne(
      `SELECT a.*, t.workspace_id 
       FROM attachments a
       LEFT JOIN tasks t ON a.task_id = t.id
       WHERE a.id = $1`,
      [id]
    );

    if (!attachment) {
      return res.status(404).json({
        success: false,
        message: 'Attachment not found',
      });
    }

   
    const workspaceMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [attachment.workspace_id, req.user.id]
    );

    const isUploader = attachment.uploaded_by === req.user.id;
    const isAdminOrManager = workspaceMembership && ['admin', 'manager'].includes(workspaceMembership.role);

    if (!isUploader && !isAdminOrManager) {
      return res.status(403).json({
        success: false,
        message: 'You can only delete your own attachments or be an admin/manager',
      });
    }



   
    await deleteOne('DELETE FROM attachments WHERE id = $1', [id]);

    res.status(200).json({
      success: true,
      message: 'Attachment deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};