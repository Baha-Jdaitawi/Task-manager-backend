import {
  generateSubtasks,
  suggestPriority,
  suggestTags,
  estimateCompletionTime,
  summarizeTask,
  parseNaturalLanguageTask,
} from '../utils/aiService.js';
import { getOne, getMany, insertOne } from '../config/database.js';

// AI Generate Subtasks
export const aiGenerateSubtasks = async (req, res, next) => {
  try {
    const { task_id, title, description } = req.body;

    if (!title) {
      return res.status(400).json({
        success: false,
        message: 'Please provide task title',
      });
    }

    // Generate subtasks using AI
    const result = await generateSubtasks(title, description);

    if (!result.success) {
      return res.status(500).json({
        success: false,
        message: result.error,
      });
    }

    // Save suggestion to database if task_id provided
    if (task_id) {
      await insertOne(
        `INSERT INTO ai_suggestions (task_id, user_id, suggestion_type, suggestion_data, ai_model) 
         VALUES ($1, $2, $3, $4, $5)`,
        [
          task_id,
          req.user.id,
          'subtasks',
          JSON.stringify({ subtasks: result.subtasks }),
          'gemini-2.5-flash',
        ]
      );
    }

    res.status(200).json({
      success: true,
      subtasks: result.subtasks,
    });
  } catch (error) {
    next(error);
  }
};

// AI Suggest Priority
export const aiSuggestPriority = async (req, res, next) => {
  try {
    const { task_id, title, description, due_date } = req.body;

    if (!title) {
      return res.status(400).json({
        success: false,
        message: 'Please provide task title',
      });
    }

    // Suggest priority using AI
    const result = await suggestPriority(title, description, due_date);

    if (!result.success) {
      return res.status(500).json({
        success: false,
        message: result.error,
      });
    }

    // Save suggestion to database if task_id provided
    if (task_id) {
      await insertOne(
        `INSERT INTO ai_suggestions (task_id, user_id, suggestion_type, suggestion_data, confidence_score, ai_model) 
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          task_id,
          req.user.id,
          'priority',
          JSON.stringify({
            priority: result.priority,
            reason: result.reason,
          }),
          result.confidence,
          'gemini-2.5-flash',
        ]
      );

      // Update task with suggested priority
      await insertOne(
        'UPDATE tasks SET ai_suggested_priority = $1 WHERE id = $2',
        [result.priority, task_id]
      );
    }

    res.status(200).json({
      success: true,
      priority: result.priority,
      reason: result.reason,
      confidence: result.confidence,
    });
  } catch (error) {
    next(error);
  }
};

// AI Suggest Tags
export const aiSuggestTags = async (req, res, next) => {
  try {
    const { task_id, workspace_id, title, description } = req.body;

    if (!title) {
      return res.status(400).json({
        success: false,
        message: 'Please provide task title',
      });
    }

    // Get existing workspace tags if workspace_id provided
    let existingTags = [];
    if (workspace_id) {
      const tags = await getMany(
        'SELECT name FROM tags WHERE workspace_id = $1',
        [workspace_id]
      );
      existingTags = tags.map(t => t.name);
    }

    // Suggest tags using AI
    const result = await suggestTags(title, description, existingTags);

    if (!result.success) {
      return res.status(500).json({
        success: false,
        message: result.error,
      });
    }

    // Save suggestion to database if task_id provided
    if (task_id) {
      await insertOne(
        `INSERT INTO ai_suggestions (task_id, user_id, suggestion_type, suggestion_data, ai_model) 
         VALUES ($1, $2, $3, $4, $5)`,
        [
          task_id,
          req.user.id,
          'tags',
          JSON.stringify({ tags: result.tags }),
          'gemini-2.5-flash',
        ]
      );
    }

    res.status(200).json({
      success: true,
      tags: result.tags,
    });
  } catch (error) {
    next(error);
  }
};

// AI Estimate Time
export const aiEstimateTime = async (req, res, next) => {
  try {
    const { task_id, title, description, subtask_count } = req.body;

    if (!title) {
      return res.status(400).json({
        success: false,
        message: 'Please provide task title',
      });
    }

    // Estimate time using AI
    const result = await estimateCompletionTime(title, description, subtask_count || 0);

    if (!result.success) {
      return res.status(500).json({
        success: false,
        message: result.error,
      });
    }

    // Save suggestion to database if task_id provided
    if (task_id) {
      await insertOne(
        `INSERT INTO ai_suggestions (task_id, user_id, suggestion_type, suggestion_data, ai_model) 
         VALUES ($1, $2, $3, $4, $5)`,
        [
          task_id,
          req.user.id,
          'time_estimate',
          JSON.stringify({
            estimated_hours: result.estimated_hours,
            reason: result.reason,
          }),
          'gemini-2.5-flash',
        ]
      );
    }

    res.status(200).json({
      success: true,
      estimated_hours: result.estimated_hours,
      reason: result.reason,
    });
  } catch (error) {
    next(error);
  }
};

// AI Summarize Task
export const aiSummarizeTask = async (req, res, next) => {
  try {
    const { task_id } = req.body;

    if (!task_id) {
      return res.status(400).json({
        success: false,
        message: 'Please provide task_id',
      });
    }

    // Get task
    const task = await getOne(
      'SELECT title, description, workspace_id, created_by FROM tasks WHERE id = $1',
      [task_id]
    );

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found',
      });
    }

    // Check access - allow if creator OR workspace member
    if (task.created_by !== req.user.id) {
      if (task.workspace_id) {
        const membership = await getOne(
          'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
          [task.workspace_id, req.user.id]
        );

        if (!membership) {
          return res.status(403).json({
            success: false,
            message: 'You do not have access to this task',
          });
        }
      } else {
        // Task has no workspace and user is not creator
        return res.status(403).json({
          success: false,
          message: 'You do not have access to this task',
        });
      }
    }

    // Get recent comments
    const comments = await getMany(
      'SELECT content FROM comments WHERE task_id = $1 ORDER BY created_at DESC LIMIT 5',
      [task_id]
    );

    // Generate summary
    const result = await summarizeTask(task.title, task.description, comments);

    if (!result.success) {
      return res.status(500).json({
        success: false,
        message: result.error,
      });
    }

    res.status(200).json({
      success: true,
      summary: result.summary,
    });
  } catch (error) {
    next(error);
  }
};

// AI Parse Natural Language
export const aiParseTask = async (req, res, next) => {
  try {
    const { input } = req.body;

    if (!input) {
      return res.status(400).json({
        success: false,
        message: 'Please provide natural language input',
      });
    }

    // Parse natural language using AI
    const result = await parseNaturalLanguageTask(input);

    if (!result.success) {
      return res.status(500).json({
        success: false,
        message: result.error,
      });
    }

    res.status(200).json({
      success: true,
      parsed: {
        title: result.title,
        priority: result.priority,
        due_date: result.due_date,
        tags: result.tags,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Get Task AI Suggestions
export const getTaskSuggestions = async (req, res, next) => {
  try {
    const { taskId } = req.params;

    // Get task
    const task = await getOne(
      'SELECT workspace_id, created_by FROM tasks WHERE id = $1',
      [taskId]
    );

    if (!task) {
      return res.status(404).json({
        success: false,
        message: 'Task not found',
      });
    }

    // Check access - allow if creator OR workspace member
    if (task.created_by !== req.user.id) {
      if (task.workspace_id) {
        const membership = await getOne(
          'SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2',
          [task.workspace_id, req.user.id]
        );

        if (!membership) {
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

    // Get suggestions
    const suggestions = await getMany(
      `SELECT * FROM ai_suggestions 
       WHERE task_id = $1 
       ORDER BY created_at DESC`,
      [taskId]
    );

    res.status(200).json({
      success: true,
      count: suggestions.length,
      suggestions,
    });
  } catch (error) {
    next(error);
  }
};

// Accept AI Suggestion
export const acceptSuggestion = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Get suggestion
    const suggestion = await getOne(
      'SELECT * FROM ai_suggestions WHERE id = $1',
      [id]
    );

    if (!suggestion) {
      return res.status(404).json({
        success: false,
        message: 'Suggestion not found',
      });
    }

    // Mark as accepted
    await insertOne(
      `UPDATE ai_suggestions 
       SET is_accepted = true, accepted_at = CURRENT_TIMESTAMP 
       WHERE id = $1`,
      [id]
    );

    res.status(200).json({
      success: true,
      message: 'Suggestion accepted',
    });
  } catch (error) {
    next(error);
  }
};