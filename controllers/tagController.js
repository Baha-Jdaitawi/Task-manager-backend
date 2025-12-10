import { getOne, getMany, insertOne, updateOne, deleteOne } from '../config/database.js';


export const createTag = async (req, res, next) => {
  try {
    const { workspace_id, name, color } = req.body;

   
    if (!workspace_id || !name) {
      return res.status(400).json({
        success: false,
        message: 'Please provide workspace_id and tag name',
      });
    }

   
    const workspaceMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [workspace_id, req.user.id]
    );

    if (!workspaceMembership) {
      return res.status(403).json({
        success: false,
        message: 'You are not a member of this workspace',
      });
    }

   
    const existingTag = await getOne(
      'SELECT id FROM tags WHERE workspace_id = $1 AND name = $2',
      [workspace_id, name]
    );

    if (existingTag) {
      return res.status(400).json({
        success: false,
        message: 'Tag with this name already exists in this workspace',
      });
    }

    
    const tag = await insertOne(
      `INSERT INTO tags (workspace_id, name, color, created_by) 
       VALUES ($1, $2, $3, $4) 
       RETURNING *`,
      [workspace_id, name, color || '#6B7280', req.user.id]
    );

    res.status(201).json({
      success: true,
      tag,
    });
  } catch (error) {
    next(error);
  }
};


export const getTags = async (req, res, next) => {
  try {
    const { workspace_id } = req.query;

    if (!workspace_id) {
      return res.status(400).json({
        success: false,
        message: 'Please provide workspace_id',
      });
    }

   
    const workspaceMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [workspace_id, req.user.id]
    );

    if (!workspaceMembership) {
      return res.status(403).json({
        success: false,
        message: 'You are not a member of this workspace',
      });
    }

   
    const tags = await getMany(
      `SELECT t.*, u.full_name as creator_name,
        (SELECT COUNT(*) FROM task_tags WHERE tag_id = t.id) as usage_count
       FROM tags t
       LEFT JOIN users u ON t.created_by = u.id
       WHERE t.workspace_id = $1
       ORDER BY t.name ASC`,
      [workspace_id]
    );

    res.status(200).json({
      success: true,
      count: tags.length,
      tags,
    });
  } catch (error) {
    next(error);
  }
};


export const getTag = async (req, res, next) => {
  try {
    const { id } = req.params;

    const tag = await getOne(
      `SELECT t.*, u.full_name as creator_name
       FROM tags t
       LEFT JOIN users u ON t.created_by = u.id
       WHERE t.id = $1`,
      [id]
    );

    if (!tag) {
      return res.status(404).json({
        success: false,
        message: 'Tag not found',
      });
    }

   
    const workspaceMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [tag.workspace_id, req.user.id]
    );

    if (!workspaceMembership) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this tag',
      });
    }

    res.status(200).json({
      success: true,
      tag,
    });
  } catch (error) {
    next(error);
  }
};


export const updateTag = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, color } = req.body;

   
    const tag = await getOne('SELECT workspace_id FROM tags WHERE id = $1', [id]);

    if (!tag) {
      return res.status(404).json({
        success: false,
        message: 'Tag not found',
      });
    }

  
    const workspaceMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [tag.workspace_id, req.user.id]
    );

    if (!workspaceMembership) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to update this tag',
      });
    }

   
    let updateFields = [];
    let values = [];
    let paramCount = 1;

    if (name) {
      
      const existingTag = await getOne(
        'SELECT id FROM tags WHERE workspace_id = $1 AND name = $2 AND id != $3',
        [tag.workspace_id, name, id]
      );

      if (existingTag) {
        return res.status(400).json({
          success: false,
          message: 'Tag with this name already exists',
        });
      }

      updateFields.push(`name = $${paramCount++}`);
      values.push(name);
    }

    if (color) {
      updateFields.push(`color = $${paramCount++}`);
      values.push(color);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No fields to update',
      });
    }

    values.push(id);

    const updatedTag = await updateOne(
      `UPDATE tags 
       SET ${updateFields.join(', ')} 
       WHERE id = $${paramCount} 
       RETURNING *`,
      values
    );

    res.status(200).json({
      success: true,
      tag: updatedTag,
    });
  } catch (error) {
    next(error);
  }
};


export const deleteTag = async (req, res, next) => {
  try {
    const { id } = req.params;

    
    const tag = await getOne('SELECT workspace_id FROM tags WHERE id = $1', [id]);

    if (!tag) {
      return res.status(404).json({
        success: false,
        message: 'Tag not found',
      });
    }

   
    const workspaceMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [tag.workspace_id, req.user.id]
    );

    if (!workspaceMembership || !['admin', 'manager'].includes(workspaceMembership.role)) {
      return res.status(403).json({
        success: false,
        message: 'Only admins and managers can delete tags',
      });
    }

   
    await deleteOne('DELETE FROM tags WHERE id = $1', [id]);

    res.status(200).json({
      success: true,
      message: 'Tag deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};


export const addTagToTask = async (req, res, next) => {
  try {
    const { taskId } = req.params;
    const { tag_id } = req.body;

    if (!tag_id) {
      return res.status(400).json({
        success: false,
        message: 'Please provide tag_id',
      });
    }


    const task = await getOne('SELECT workspace_id FROM tasks WHERE id = $1', [taskId]);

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

    
    const tag = await getOne(
      'SELECT id FROM tags WHERE id = $1 AND workspace_id = $2',
      [tag_id, task.workspace_id]
    );

    if (!tag) {
      return res.status(404).json({
        success: false,
        message: 'Tag not found in this workspace',
      });
    }

   
    const existingTaskTag = await getOne(
      'SELECT id FROM task_tags WHERE task_id = $1 AND tag_id = $2',
      [taskId, tag_id]
    );

    if (existingTaskTag) {
      return res.status(400).json({
        success: false,
        message: 'Task already has this tag',
      });
    }

 
    await insertOne(
      'INSERT INTO task_tags (task_id, tag_id) VALUES ($1, $2)',
      [taskId, tag_id]
    );

    res.status(201).json({
      success: true,
      message: 'Tag added to task successfully',
    });
  } catch (error) {
    next(error);
  }
};


export const removeTagFromTask = async (req, res, next) => {
  try {
    const { taskId, tagId } = req.params;

    
    const task = await getOne('SELECT workspace_id FROM tasks WHERE id = $1', [taskId]);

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

   
    const deleted = await deleteOne(
      'DELETE FROM task_tags WHERE task_id = $1 AND tag_id = $2',
      [taskId, tagId]
    );

    if (deleted === 0) {
      return res.status(404).json({
        success: false,
        message: 'Tag not found on this task',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Tag removed from task successfully',
    });
  } catch (error) {
    next(error);
  }
};