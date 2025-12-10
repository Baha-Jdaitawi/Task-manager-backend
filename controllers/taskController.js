import { getOne, getMany, insertOne, updateOne, deleteOne } from '../config/database.js';

// Create a new task
export const createTask = async (req, res, next) => {
  try {
    const {
      workspace_id,
      project_id,
      title,
      description,
      priority,
      due_date,
      start_date,
      assigned_to,
      parent_task_id,
      estimated_hours,
    } = req.body;

    // Only require title
    if (!title) {
      return res.status(400).json({
        success: false,
        message: 'Please provide task title',
      });
    }

    // Check workspace membership only if workspace_id is provided
    if (workspace_id) {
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
    }

    // Check project permission if project_id is provided
    if (project_id) {
      const projectMembership = await getOne(
        'SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2',
        [project_id, req.user.id]
      );

      if (!projectMembership || projectMembership.role === 'viewer') {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to create tasks in this project',
        });
      }
    }

    // Create task
    const task = await insertOne(
      `INSERT INTO tasks (
        workspace_id, project_id, title, description, priority, 
        created_by, assigned_to, parent_task_id, due_date, start_date, estimated_hours
      ) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) 
       RETURNING *`,
      [
        workspace_id || null,
        project_id || null,
        title,
        description || null,
        priority || 'medium',
        req.user.id,
        assigned_to || null,
        parent_task_id || null,
        due_date || null,
        start_date || null,
        estimated_hours || null,
      ]
    );

    // Get task with details
    const taskWithDetails = await getOne(
      `SELECT t.*, 
        u1.full_name as creator_name, u1.username as creator_username,
        u2.full_name as assignee_name, u2.username as assignee_username,
        p.name as project_name, p.color as project_color
       FROM tasks t
       LEFT JOIN users u1 ON t.created_by = u1.id
       LEFT JOIN users u2 ON t.assigned_to = u2.id
       LEFT JOIN projects p ON t.project_id = p.id
       WHERE t.id = $1`,
      [task.id]
    );

    res.status(201).json({
      success: true,
      task: taskWithDetails,
    });
  } catch (error) {
    next(error);
  }
};

// Get all tasks
export const getTasks = async (req, res, next) => {
  try {
    const { workspace_id, project_id, status, priority, assigned_to, search } = req.query;

    // Build query - if workspace_id provided, filter by workspace AND check membership
    let query = `
      SELECT t.*, 
        u1.full_name as creator_name, u1.username as creator_username,
        u2.full_name as assignee_name, u2.username as assignee_username,
        p.name as project_name, p.color as project_color,
        (SELECT COUNT(*) FROM tasks WHERE parent_task_id = t.id) as subtask_count
      FROM tasks t
      LEFT JOIN users u1 ON t.created_by = u1.id
      LEFT JOIN users u2 ON t.assigned_to = u2.id
      LEFT JOIN projects p ON t.project_id = p.id
      WHERE t.created_by = $1
    `;

    const params = [req.user.id];
    let paramCount = 2;

    // If workspace_id provided, check membership and filter
    if (workspace_id) {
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

      query += ` AND t.workspace_id = $${paramCount++}`;
      params.push(workspace_id);
    }

    if (project_id) {
      query += ` AND t.project_id = $${paramCount++}`;
      params.push(project_id);
    }

    if (status) {
      query += ` AND t.status = $${paramCount++}`;
      params.push(status);
    }

    if (priority) {
      query += ` AND t.priority = $${paramCount++}`;
      params.push(priority);
    }

    if (assigned_to) {
      query += ` AND t.assigned_to = $${paramCount++}`;
      params.push(assigned_to);
    }

    if (search) {
      query += ` AND (t.title ILIKE $${paramCount} OR t.description ILIKE $${paramCount})`;
      params.push(`%${search}%`);
      paramCount++;
    }

    query += ` ORDER BY t.position ASC, t.created_at DESC`;

    const tasks = await getMany(query, params);

    res.status(200).json({
      success: true,
      count: tasks.length,
      tasks,
    });
  } catch (error) {
    next(error);
  }
};

// Get single task
export const getTask = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Get task
    const task = await getOne(
      `SELECT t.*, 
        u1.full_name as creator_name, u1.username as creator_username, u1.email as creator_email,
        u2.full_name as assignee_name, u2.username as assignee_username, u2.email as assignee_email,
        p.name as project_name, p.color as project_color
       FROM tasks t
       LEFT JOIN users u1 ON t.created_by = u1.id
       LEFT JOIN users u2 ON t.assigned_to = u2.id
       LEFT JOIN projects p ON t.project_id = p.id
       WHERE t.id = $1`,
      [id]
    );

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found',
      });
    }

    // Check access - either creator or workspace member
    if (task.created_by !== req.user.id) {
      if (task.workspace_id) {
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
      } else {
        return res.status(403).json({
          success: false,
          message: 'You do not have access to this task',
        });
      }
    }

    // Get subtasks
    const subtasks = await getMany(
      `SELECT t.*, 
        u1.full_name as creator_name,
        u2.full_name as assignee_name
       FROM tasks t
       LEFT JOIN users u1 ON t.created_by = u1.id
       LEFT JOIN users u2 ON t.assigned_to = u2.id
       WHERE t.parent_task_id = $1
       ORDER BY t.position ASC, t.created_at DESC`,
      [id]
    );

    // Get tags
    const tags = await getMany(
      `SELECT tg.* FROM tags tg
       INNER JOIN task_tags tt ON tg.id = tt.tag_id
       WHERE tt.task_id = $1`,
      [id]
    );

    // Get counts
    const commentCount = await getOne(
      'SELECT COUNT(*) as count FROM comments WHERE task_id = $1',
      [id]
    );

    const attachmentCount = await getOne(
      'SELECT COUNT(*) as count FROM attachments WHERE task_id = $1',
      [id]
    );

    res.status(200).json({
      success: true,
      task: {
        ...task,
        subtasks,
        tags,
        comment_count: parseInt(commentCount.count),
        attachment_count: parseInt(attachmentCount.count),
      },
    });
  } catch (error) {
    next(error);
  }
};

// Update task
export const updateTask = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      title,
      description,
      status,
      priority,
      assigned_to,
      due_date,
      start_date,
      estimated_hours,
      actual_hours,
      position,
    } = req.body;

    // Get task
    const task = await getOne('SELECT * FROM tasks WHERE id = $1', [id]);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found',
      });
    }

    // Check permission - creator or workspace member
    if (task.created_by !== req.user.id) {
      if (task.workspace_id) {
        const workspaceMembership = await getOne(
          'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
          [task.workspace_id, req.user.id]
        );

        if (!workspaceMembership) {
          return res.status(403).json({
            success: false,
            message: 'You do not have permission to update this task',
          });
        }
      } else {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to update this task',
        });
      }
    }

    // Build update query
    const updateFields = [];
    let values = [];
    let paramCount = 1;

    if (title) {
      updateFields.push(`title = $${paramCount++}`);
      values.push(title);
    }
    if (description !== undefined) {
      updateFields.push(`description = $${paramCount++}`);
      values.push(description);
    }
    if (status) {
      updateFields.push(`status = $${paramCount++}`);
      values.push(status);
      
      // Mark as completed if status is completed
      if (status === 'completed') {
        updateFields.push(`completed_at = CURRENT_TIMESTAMP`);
      }
    }
    if (priority) {
      updateFields.push(`priority = $${paramCount++}`);
      values.push(priority);
    }
    if (assigned_to !== undefined) {
      updateFields.push(`assigned_to = $${paramCount++}`);
      values.push(assigned_to);
    }
    if (due_date !== undefined) {
      updateFields.push(`due_date = $${paramCount++}`);
      values.push(due_date);
    }
    if (start_date !== undefined) {
      updateFields.push(`start_date = $${paramCount++}`);
      values.push(start_date);
    }
    if (estimated_hours !== undefined) {
      updateFields.push(`estimated_hours = $${paramCount++}`);
      values.push(estimated_hours);
    }
    if (actual_hours !== undefined) {
      updateFields.push(`actual_hours = $${paramCount++}`);
      values.push(actual_hours);
    }
    if (position !== undefined) {
      updateFields.push(`position = $${paramCount++}`);
      values.push(position);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No fields to update',
      });
    }

    updateFields.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(id);

    const updatedTask = await updateOne(
      `UPDATE tasks 
       SET ${updateFields.join(', ')} 
       WHERE id = $${paramCount} 
       RETURNING *`,
      values
    );

    // Get task with details
    const taskWithDetails = await getOne(
      `SELECT t.*, 
        u1.full_name as creator_name, u1.username as creator_username,
        u2.full_name as assignee_name, u2.username as assignee_username,
        p.name as project_name, p.color as project_color
       FROM tasks t
       LEFT JOIN users u1 ON t.created_by = u1.id
       LEFT JOIN users u2 ON t.assigned_to = u2.id
       LEFT JOIN projects p ON t.project_id = p.id
       WHERE t.id = $1`,
      [id]
    );

    res.status(200).json({
      success: true,
      task: taskWithDetails,
    });
  } catch (error) {
    next(error);
  }
};

// Delete task
export const deleteTask = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Get task
    const task = await getOne('SELECT * FROM tasks WHERE id = $1', [id]);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found',
      });
    }

    // Check permission - only creator can delete (or workspace admin/manager)
    if (task.created_by !== req.user.id) {
      if (task.workspace_id) {
        const workspaceMembership = await getOne(
          'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
          [task.workspace_id, req.user.id]
        );

        if (!workspaceMembership || !['admin', 'manager'].includes(workspaceMembership.role)) {
          return res.status(403).json({
            success: false,
            message: 'Only task creator, admins, or managers can delete tasks',
          });
        }
      } else {
        return res.status(403).json({
          success: false,
          message: 'You do not have permission to delete this task',
        });
      }
    }

    // Delete task
    await deleteOne('DELETE FROM tasks WHERE id = $1', [id]);

    res.status(200).json({
      success: true,
      message: 'Task deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

// Get my tasks
export const getMyTasks = async (req, res, next) => {
  try {
    const { workspace_id, status } = req.query;

    let query = `
      SELECT t.*, 
        u1.full_name as creator_name,
        p.name as project_name, p.color as project_color,
        w.name as workspace_name
      FROM tasks t
      LEFT JOIN users u1 ON t.created_by = u1.id
      LEFT JOIN projects p ON t.project_id = p.id
      LEFT JOIN workspaces w ON t.workspace_id = w.id
      WHERE t.assigned_to = $1
    `;

    const params = [req.user.id];
    let paramCount = 2;

    if (workspace_id) {
      query += ` AND t.workspace_id = $${paramCount++}`;
      params.push(workspace_id);
    }

    if (status) {
      query += ` AND t.status = $${paramCount++}`;
      params.push(status);
    }

    query += ` ORDER BY t.due_date ASC NULLS LAST, t.priority DESC, t.created_at DESC`;

    const tasks = await getMany(query, params);

    res.status(200).json({
      success: true,
      count: tasks.length,
      tasks,
    });
  } catch (error) {
    next(error);
  }
};