import express from 'express';
import {
  aiGenerateSubtasks,
  aiSuggestPriority,
  aiSuggestTags,
  aiEstimateTime,
  aiSummarizeTask,
  aiParseTask,
  getTaskSuggestions,
  acceptSuggestion,
} from '../controllers/aiController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

// All routes are protected
router.use(protect);

// AI feature routes
router.post('/generate-subtasks', aiGenerateSubtasks);
router.post('/suggest-priority', aiSuggestPriority);
router.post('/suggest-tags', aiSuggestTags);
router.post('/estimate-time', aiEstimateTime);
router.post('/summarize-task', aiSummarizeTask);
router.post('/parse-task', aiParseTask);


router.get('/suggestions/:taskId', getTaskSuggestions);
router.put('/suggestions/:id/accept', acceptSuggestion);

export default router;