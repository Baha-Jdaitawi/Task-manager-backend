import { getOne, getMany, insertOne, updateOne, deleteOne } from '../config/database.js';

// Create a new project
export const createProject = async (req, res, next) => {
  try {
    const { workspace_id, name, description, color, icon, start_date, end_date } = req.body;

    // Only require project name
    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Please provide project name',
      });
    }

    // Check workspace membership only if workspace_id is provided
    if (workspace_id) {
      const membership = await getOne(
        'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
        [workspace_id, req.user.id]
      );

      if (!membership) {
        return res.status(403).json({
          success: false,
          message: 'You are not a member of this workspace',
        });
      }

      if (!['admin', 'manager'].includes(membership.role)) {
        return res.status(403).json({
          success: false,
          message: 'Only admins and managers can create projects',
        });
      }
    }

    // Create project
    const project = await insertOne(
      `INSERT INTO projects (workspace_id, name, description, color, icon, owner_id, start_date, end_date) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
       RETURNING *`,
      [workspace_id || null, name, description || null, color || '#3B82F6', icon || null, req.user.id, start_date || null, end_date || null]
    );

    // Add creator as project owner
    await insertOne(
      `INSERT INTO project_members (project_id, user_id, role) 
       VALUES ($1, $2, $3)`,
      [project.id, req.user.id, 'owner']
    );

    res.status(201).json({
      success: true,
      project,
    });
  } catch (error) {
    next(error);
  }
};

// Get all projects
export const getProjects = async (req, res, next) => {
  try {
    const { workspace_id } = req.query;

    let query;
    let params;

    if (workspace_id) {
      // Check workspace membership
      const membership = await getOne(
        'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
        [workspace_id, req.user.id]
      );

      if (!membership) {
        return res.status(403).json({
          success: false,
          message: 'You are not a member of this workspace',
        });
      }

      // Get workspace projects
      query = `SELECT p.*, u.full_name as owner_name, pm.role as my_role,
       (SELECT COUNT(*) FROM tasks WHERE project_id = p.id) as task_count,
       (SELECT COUNT(*) FROM tasks WHERE project_id = p.id AND status = 'completed') as completed_count
       FROM projects p
       LEFT JOIN users u ON p.owner_id = u.id
       LEFT JOIN project_members pm ON p.id = pm.project_id AND pm.user_id = $2
       WHERE p.workspace_id = $1 AND p.status = 'active'
       ORDER BY p.created_at DESC`;
      params = [workspace_id, req.user.id];
    } else {
      // Get user's own projects (no workspace)
      query = `SELECT p.*, u.full_name as owner_name, pm.role as my_role,
       (SELECT COUNT(*) FROM tasks WHERE project_id = p.id) as task_count,
       (SELECT COUNT(*) FROM tasks WHERE project_id = p.id AND status = 'completed') as completed_count
       FROM projects p
       LEFT JOIN users u ON p.owner_id = u.id
       LEFT JOIN project_members pm ON p.id = pm.project_id AND pm.user_id = $1
       WHERE p.owner_id = $1 AND p.status = 'active'
       ORDER BY p.created_at DESC`;
      params = [req.user.id];
    }

    const projects = await getMany(query, params);

    res.status(200).json({
      success: true,
      count: projects.length,
      projects,
    });
  } catch (error) {
    next(error);
  }
};

// Get single project
export const getProject = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Get project
    const project = await getOne(
      `SELECT p.*, u.full_name as owner_name, u.email as owner_email
       FROM projects p
       LEFT JOIN users u ON p.owner_id = u.id
       WHERE p.id = $1`,
      [id]
    );

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found',
      });
    }

    // Check access - owner OR workspace member OR project member
    if (project.owner_id !== req.user.id) {
      if (project.workspace_id) {
        const workspaceMembership = await getOne(
          'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
          [project.workspace_id, req.user.id]
        );

        const projectMembership = await getOne(
          'SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2',
          [id, req.user.id]
        );

        if (!workspaceMembership && !projectMembership) {
          return res.status(403).json({
            success: false,
            message: 'You do not have access to this project',
          });
        }
      } else {
        // No workspace, check project membership
        const projectMembership = await getOne(
          'SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2',
          [id, req.user.id]
        );

        if (!projectMembership) {
          return res.status(403).json({
            success: false,
            message: 'You do not have access to this project',
          });
        }
      }
    }

    // Get members
    const members = await getMany(
      `SELECT u.id, u.username, u.email, u.full_name, u.avatar_url, pm.role, pm.joined_at
       FROM project_members pm
       INNER JOIN users u ON pm.user_id = u.id
       WHERE pm.project_id = $1
       ORDER BY pm.joined_at ASC`,
      [id]
    );

    // Get stats
    const stats = await getOne(
      `SELECT 
        COUNT(*) as total_tasks,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_tasks,
        COUNT(CASE WHEN status = 'in_progress' THEN 1 END) as in_progress_tasks,
        COUNT(CASE WHEN status = 'todo' THEN 1 END) as todo_tasks
       FROM tasks WHERE project_id = $1`,
      [id]
    );

    const projectMembership = await getOne(
      'SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    res.status(200).json({
      success: true,
      project: {
        ...project,
        my_role: projectMembership?.role || null,
        members,
        stats,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Update project
export const updateProject = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, description, color, icon, status, start_date, end_date } = req.body;

    // Check permission
    const membership = await getOne(
      'SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    if (!membership || membership.role === 'viewer') {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to update this project',
      });
    }

    // Build update query
    let updateFields = [];
    let values = [];
    let paramCount = 1;

    if (name) {
      updateFields.push(`name = $${paramCount++}`);
      values.push(name);
    }
    if (description !== undefined) {
      updateFields.push(`description = $${paramCount++}`);
      values.push(description);
    }
    if (color) {
      updateFields.push(`color = $${paramCount++}`);
      values.push(color);
    }
    if (icon !== undefined) {
      updateFields.push(`icon = $${paramCount++}`);
      values.push(icon);
    }
    if (status) {
      updateFields.push(`status = $${paramCount++}`);
      values.push(status);
    }
    if (start_date !== undefined) {
      updateFields.push(`start_date = $${paramCount++}`);
      values.push(start_date);
    }
    if (end_date !== undefined) {
      updateFields.push(`end_date = $${paramCount++}`);
      values.push(end_date);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No fields to update',
      });
    }

    updateFields.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(id);

    const project = await updateOne(
      `UPDATE projects 
       SET ${updateFields.join(', ')} 
       WHERE id = $${paramCount} 
       RETURNING *`,
      values
    );

    res.status(200).json({
      success: true,
      project,
    });
  } catch (error) {
    next(error);
  }
};

// Delete project
export const deleteProject = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check permission
    const membership = await getOne(
      'SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    if (!membership || membership.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: 'Only project owner can delete the project',
      });
    }

    // Delete project
    await deleteOne('DELETE FROM projects WHERE id = $1', [id]);

    res.status(200).json({
      success: true,
      message: 'Project deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

// Add project member
export const addProjectMember = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { user_id, role } = req.body;

    // Check permission
    const requesterMembership = await getOne(
      'SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    if (!requesterMembership || requesterMembership.role === 'viewer') {
      return res.status(403).json({
        success: false,
        message: 'Only owners and editors can add members',
      });
    }

    // Get project
    const project = await getOne('SELECT workspace_id FROM projects WHERE id = $1', [id]);

    // If project has workspace, check user is workspace member
    if (project.workspace_id) {
      const workspaceMember = await getOne(
        'SELECT id FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
        [project.workspace_id, user_id]
      );

      if (!workspaceMember) {
        return res.status(400).json({
          success: false,
          message: 'User must be a workspace member first',
        });
      }
    }

    // Check if already a member
    const existingMember = await getOne(
      'SELECT id FROM project_members WHERE project_id = $1 AND user_id = $2',
      [id, user_id]
    );

    if (existingMember) {
      return res.status(400).json({
        success: false,
        message: 'User is already a project member',
      });
    }

    // Add member
    const member = await insertOne(
      `INSERT INTO project_members (project_id, user_id, role) 
       VALUES ($1, $2, $3) 
       RETURNING *`,
      [id, user_id, role || 'member']
    );

    // Get user details
    const user = await getOne(
      'SELECT username, email, full_name FROM users WHERE id = $1',
      [user_id]
    );

    res.status(201).json({
      success: true,
      member: {
        ...member,
        ...user,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Remove project member
export const removeProjectMember = async (req, res, next) => {
  try {
    const { id, userId } = req.params;

    // Check permission
    const requesterMembership = await getOne(
      'SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    if (!requesterMembership || requesterMembership.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: 'Only project owner can remove members',
      });
    }

    // Check target isn't owner
    const targetMembership = await getOne(
      'SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2',
      [id, userId]
    );

    if (targetMembership?.role === 'owner') {
      return res.status(400).json({
        success: false,
        message: 'Cannot remove project owner',
      });
    }

    // Remove member
    const deleted = await deleteOne(
      'DELETE FROM project_members WHERE project_id = $1 AND user_id = $2',
      [id, userId]
    );

    if (deleted === 0) {
      return res.status(404).json({
        success: false,
        message: 'Member not found',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Member removed successfully',
    });
  } catch (error) {
    next(error);
  }
};

// Update project member role
export const updateProjectMemberRole = async (req, res, next) => {
  try {
    const { id, userId } = req.params;
    const { role } = req.body;

    // Check permission
    const requesterMembership = await getOne(
      'SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    if (!requesterMembership || requesterMembership.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: 'Only project owner can update member roles',
      });
    }

    // Update role
    const member = await updateOne(
      `UPDATE project_members 
       SET role = $1 
       WHERE project_id = $2 AND user_id = $3 
       RETURNING *`,
      [role, id, userId]
    );

    if (!member) {
      return res.status(404).json({
        success: false,
        message: 'Member not found',
      });
    }

    res.status(200).json({
      success: true,
      member,
    });
  } catch (error) {
    next(error);
  }
};