import { getOne, getMany, insertOne } from '../config/database.js';

export const createActivityLog = async (req, res, next) => {
  try {
    const { workspace_id, entity_type, entity_id, action, details } = req.body;

   
    if (!workspace_id || !entity_type || !entity_id || !action) {
      return res.status(400).json({
        success: false,
        message: 'Please provide workspace_id, entity_type, entity_id, and action',
      });
    }

    
    const log = await insertOne(
      `INSERT INTO activity_logs (workspace_id, user_id, entity_type, entity_id, action, details, ip_address, user_agent) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
       RETURNING *`,
      [
        workspace_id,
        req.user.id,
        entity_type,
        entity_id,
        action,
        details ? JSON.stringify(details) : null,
        req.ip || null,
        req.headers['user-agent'] || null,
      ]
    );

    res.status(201).json({
      success: true,
      log,
    });
  } catch (error) {
    next(error);
  }
};


export const getActivityLogs = async (req, res, next) => {
  try {
    const { workspace_id, entity_type, entity_id, action, limit = 100 } = req.query;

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

   
    let query = `
      SELECT al.*, u.full_name, u.username, u.avatar_url
      FROM activity_logs al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE al.workspace_id = $1
    `;

    const params = [workspace_id];
    let paramCount = 2;

    if (entity_type) {
      query += ` AND al.entity_type = $${paramCount++}`;
      params.push(entity_type);
    }

    if (entity_id) {
      query += ` AND al.entity_id = $${paramCount++}`;
      params.push(entity_id);
    }

    if (action) {
      query += ` AND al.action = $${paramCount++}`;
      params.push(action);
    }

    query += ` ORDER BY al.created_at DESC LIMIT $${paramCount}`;
    params.push(parseInt(limit));

    const logs = await getMany(query, params);

    res.status(200).json({
      success: true,
      count: logs.length,
      logs,
    });
  } catch (error) {
    next(error);
  }
};


export const getEntityActivityLogs = async (req, res, next) => {
  try {
    const { entityType, entityId } = req.params;
    const { limit = 50 } = req.query;

    
    let workspaceQuery = '';
    
    if (entityType === 'task') {
      workspaceQuery = 'SELECT workspace_id FROM tasks WHERE id = $1';
    } else if (entityType === 'project') {
      workspaceQuery = 'SELECT workspace_id FROM projects WHERE id = $1';
    } else if (entityType === 'workspace') {
      workspaceQuery = 'SELECT id as workspace_id FROM workspaces WHERE id = $1';
    } else {
      return res.status(400).json({
        success: false,
        message: 'Invalid entity type',
      });
    }

    const entity = await getOne(workspaceQuery, [entityId]);

    if (!entity) {
      return res.status(404).json({
        success: false,
        message: 'Entity not found',
      });
    }

   
    const workspaceMembership = await getOne(
      'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
      [entity.workspace_id, req.user.id]
    );

    if (!workspaceMembership) {
      return res.status(403).json({
        success: false,
        message: 'You do not have access to this entity',
      });
    }

  
    const logs = await getMany(
      `SELECT al.*, u.full_name, u.username, u.avatar_url
       FROM activity_logs al
       LEFT JOIN users u ON al.user_id = u.id
       WHERE al.entity_type = $1 AND al.entity_id = $2
       ORDER BY al.created_at DESC
       LIMIT $3`,
      [entityType, entityId, parseInt(limit)]
    );

    res.status(200).json({
      success: true,
      count: logs.length,
      logs,
    });
  } catch (error) {
    next(error);
  }
};


export const getMyActivity = async (req, res, next) => {
  try {
    const { workspace_id, limit = 100 } = req.query;

    let query = `
      SELECT al.*, u.full_name, u.username, u.avatar_url
      FROM activity_logs al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE al.user_id = $1
    `;

    const params = [req.user.id];
    let paramCount = 2;

    if (workspace_id) {
      query += ` AND al.workspace_id = $${paramCount++}`;
      params.push(workspace_id);
    }

    query += ` ORDER BY al.created_at DESC LIMIT $${paramCount}`;
    params.push(parseInt(limit));

    const logs = await getMany(query, params);

    res.status(200).json({
      success: true,
      count: logs.length,
      logs,
    });
  } catch (error) {
    next(error);
  }
};