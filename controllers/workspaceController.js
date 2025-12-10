import { getOne, getMany, insertOne, updateOne, deleteOne } from '../config/database.js';


export const createWorkspace = async (req, res, next) => {
  try {
    const { name, description, slug } = req.body;

    
    if (!name || !slug) {
      return res.status(400).json({
        success: false,
        message: 'Please provide workspace name and slug',
      });
    }

    
    const existingWorkspace = await getOne(
      'SELECT id FROM workspaces WHERE slug = $1',
      [slug]
    );

    if (existingWorkspace) {
      return res.status(400).json({
        success: false,
        message: 'Workspace with this slug already exists',
      });
    }

  
    const workspace = await insertOne(
      `INSERT INTO workspaces (name, description, slug, owner_id) 
       VALUES ($1, $2, $3, $4) 
       RETURNING *`,
      [name, description || null, slug, req.user.id]
    );

 
    await insertOne(
      `INSERT INTO workspace_members (workspace_id, user_id, role) 
       VALUES ($1, $2, $3)`,
      [workspace.id, req.user.id, 'admin']
    );

    res.status(201).json({
      success: true,
      workspace,
    });
  } catch (error) {
    next(error);
  }
};


export const getMyWorkspaces = async (req, res, next) => {
  try {
    const workspaces = await getMany(
      `SELECT w.*, wm.role as my_role, u.full_name as owner_name
       FROM workspaces w
       INNER JOIN workspace_members wm ON w.id = wm.workspace_id
       LEFT JOIN users u ON w.owner_id = u.id
       WHERE wm.user_id = $1 AND w.is_active = true
       ORDER BY w.created_at DESC`,
      [req.user.id]
    );

    res.status(200).json({
      success: true,
      count: workspaces.length,
      workspaces,
    });
  } catch (error) {
    next(error);
  }
};


export const getWorkspace = async (req, res, next) => {
  try {
    const { id } = req.params;

    
    const membership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: 'You are not a member of this workspace',
      });
    }

   
    const workspace = await getOne(
      `SELECT w.*, u.full_name as owner_name, u.email as owner_email
       FROM workspaces w
       LEFT JOIN users u ON w.owner_id = u.id
       WHERE w.id = $1`,
      [id]
    );

    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: 'Workspace not found',
      });
    }

   
    const members = await getMany(
      `SELECT u.id, u.username, u.email, u.full_name, u.avatar_url, wm.role, wm.joined_at
       FROM workspace_members wm
       INNER JOIN users u ON wm.user_id = u.id
       WHERE wm.workspace_id = $1
       ORDER BY wm.joined_at ASC`,
      [id]
    );

    res.status(200).json({
      success: true,
      workspace: {
        ...workspace,
        my_role: membership.role,
        members,
      },
    });
  } catch (error) {
    next(error);
  }
};


export const updateWorkspace = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, description, is_active, settings } = req.body;

    
    const membership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    if (!membership || membership.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only workspace admins can update workspace settings',
      });
    }

   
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
    if (is_active !== undefined) {
      updateFields.push(`is_active = $${paramCount++}`);
      values.push(is_active);
    }
    if (settings) {
      updateFields.push(`settings = $${paramCount++}`);
      values.push(JSON.stringify(settings));
    }

    if (updateFields.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No fields to update',
      });
    }

    updateFields.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(id);

    const workspace = await updateOne(
      `UPDATE workspaces 
       SET ${updateFields.join(', ')} 
       WHERE id = $${paramCount} 
       RETURNING *`,
      values
    );

    res.status(200).json({
      success: true,
      workspace,
    });
  } catch (error) {
    next(error);
  }
};


export const deleteWorkspace = async (req, res, next) => {
  try {
    const { id } = req.params;

    
    const workspace = await getOne(
      'SELECT owner_id FROM workspaces WHERE id = $1',
      [id]
    );

    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: 'Workspace not found',
      });
    }

    if (workspace.owner_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Only workspace owner can delete the workspace',
      });
    }

    
    await deleteOne('DELETE FROM workspaces WHERE id = $1', [id]);

    res.status(200).json({
      success: true,
      message: 'Workspace deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};


export const addMember = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { user_id, role } = req.body;

  
    const requesterMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    if (!requesterMembership || !['admin', 'manager'].includes(requesterMembership.role)) {
      return res.status(403).json({
        success: false,
        message: 'Only admins and managers can add members',
      });
    }

 
    const user = await getOne('SELECT id, username, email FROM users WHERE id = $1', [user_id]);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

  
    const existingMember = await getOne(
      'SELECT id FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [id, user_id]
    );

    if (existingMember) {
      return res.status(400).json({
        success: false,
        message: 'User is already a member of this workspace',
      });
    }

  
    const member = await insertOne(
      `INSERT INTO workspace_members (workspace_id, user_id, role) 
       VALUES ($1, $2, $3) 
       RETURNING *`,
      [id, user_id, role || 'member']
    );

    res.status(201).json({
      success: true,
      member: {
        ...member,
        username: user.username,
        email: user.email,
      },
    });
  } catch (error) {
    next(error);
  }
};


export const removeMember = async (req, res, next) => {
  try {
    const { id, userId } = req.params;

   
    const requesterMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    if (!requesterMembership || requesterMembership.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only admins can remove members',
      });
    }

   
    const workspace = await getOne('SELECT owner_id FROM workspaces WHERE id = $1', [id]);

    if (workspace.owner_id === parseInt(userId)) {
      return res.status(400).json({
        success: false,
        message: 'Cannot remove workspace owner',
      });
    }

  
    const deleted = await deleteOne(
      'DELETE FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [id, userId]
    );

    if (deleted === 0) {
      return res.status(404).json({
        success: false,
        message: 'Member not found in this workspace',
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


export const updateMemberRole = async (req, res, next) => {
  try {
    const { id, userId } = req.params;
    const { role } = req.body;

  
    const requesterMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [id, req.user.id]
    );

    if (!requesterMembership || requesterMembership.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only admins can update member roles',
      });
    }

  
    const member = await updateOne(
      `UPDATE workspace_members 
       SET role = $1 
       WHERE workspace_id = $2 AND user_id = $3 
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