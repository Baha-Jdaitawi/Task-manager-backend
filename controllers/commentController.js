import { getOne, getMany, insertOne, updateOne, deleteOne } from '../config/database.js';


export const createComment = async (req, res, next) => {
  try {
    const { task_id, content, parent_comment_id } = req.body;


    if (!task_id || !content) {
      return res.status(400).json({
        success: false,
        message: 'Please provide task_id and comment content',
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

  
    if (parent_comment_id) {
      const parentComment = await getOne(
        'SELECT id FROM comments WHERE id = $1 AND task_id = $2',
        [parent_comment_id, task_id]
      );

      if (!parentComment) {
        return res.status(404).json({
          success: false,
          message: 'Parent comment not found',
        });
      }
    }

   
    const comment = await insertOne(
      `INSERT INTO comments (task_id, user_id, content, parent_comment_id) 
       VALUES ($1, $2, $3, $4) 
       RETURNING *`,
      [task_id, req.user.id, content, parent_comment_id || null]
    );

  
    const commentWithDetails = await getOne(
      `SELECT c.*, u.full_name, u.username, u.avatar_url
       FROM comments c
       LEFT JOIN users u ON c.user_id = u.id
       WHERE c.id = $1`,
      [comment.id]
    );

    res.status(201).json({
      success: true,
      comment: commentWithDetails,
    });
  } catch (error) {
    next(error);
  }
};



export const getComments = async (req, res, next) => {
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


    const comments = await getMany(
      `SELECT c.*, u.full_name, u.username, u.avatar_url,
        (SELECT COUNT(*) FROM comments WHERE parent_comment_id = c.id) as reply_count
       FROM comments c
       LEFT JOIN users u ON c.user_id = u.id
       WHERE c.task_id = $1
       ORDER BY c.created_at ASC`,
      [task_id]
    );

  
    const parentComments = comments.filter(c => !c.parent_comment_id);
    const threadedComments = parentComments.map(parent => ({
      ...parent,
      replies: comments.filter(c => c.parent_comment_id === parent.id),
    }));

    res.status(200).json({
      success: true,
      count: comments.length,
      comments: threadedComments,
    });
  } catch (error) {
    next(error);
  }
};


export const getComment = async (req, res, next) => {
  try {
    const { id } = req.params;

    const comment = await getOne(
      `SELECT c.*, u.full_name, u.username, u.avatar_url,
        t.workspace_id
       FROM comments c
       LEFT JOIN users u ON c.user_id = u.id
       LEFT JOIN tasks t ON c.task_id = t.id
       WHERE c.id = $1`,
      [id]
    );

    if (!comment) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found',
      });
    }

   
    const workspaceMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [comment.workspace_id, req.user.id]
    );

    if (!workspaceMembership) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this comment',
      });
    }


    const replies = await getMany(
      `SELECT c.*, u.full_name, u.username, u.avatar_url
       FROM comments c
       LEFT JOIN users u ON c.user_id = u.id
       WHERE c.parent_comment_id = $1
       ORDER BY c.created_at ASC`,
      [id]
    );

    res.status(200).json({
      success: true,
      comment: {
        ...comment,
        replies,
      },
    });
  } catch (error) {
    next(error);
  }
};


export const updateComment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { content } = req.body;

    if (!content) {
      return res.status(400).json({
        success: false,
        message: 'Please provide comment content',
      });
    }

   
    const comment = await getOne('SELECT * FROM comments WHERE id = $1', [id]);

    if (!comment) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found',
      });
    }

   
    if (comment.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'You can only edit your own comments',
      });
    }

    
    const updatedComment = await updateOne(
      `UPDATE comments 
       SET content = $1, is_edited = true, edited_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 
       RETURNING *`,
      [content, id]
    );

    
    const commentWithDetails = await getOne(
      `SELECT c.*, u.full_name, u.username, u.avatar_url
       FROM comments c
       LEFT JOIN users u ON c.user_id = u.id
       WHERE c.id = $1`,
      [id]
    );

    res.status(200).json({
      success: true,
      comment: commentWithDetails,
    });
  } catch (error) {
    next(error);
  }
};


export const deleteComment = async (req, res, next) => {
  try {
    const { id } = req.params;

   
    const comment = await getOne(
      `SELECT c.*, t.workspace_id 
       FROM comments c
       LEFT JOIN tasks t ON c.task_id = t.id
       WHERE c.id = $1`,
      [id]
    );

    if (!comment) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found',
      });
    }

  
    const workspaceMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [comment.workspace_id, req.user.id]
    );

    const isAuthor = comment.user_id === req.user.id;
    const isAdminOrManager = workspaceMembership && ['admin', 'manager'].includes(workspaceMembership.role);

    if (!isAuthor && !isAdminOrManager) {
      return res.status(403).json({
        success: false,
        message: 'You can only delete your own comments or be an admin/manager',
      });
    }

    
    await deleteOne('DELETE FROM comments WHERE id = $1', [id]);

    res.status(200).json({
      success: true,
      message: 'Comment deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};