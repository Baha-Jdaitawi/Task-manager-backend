import express from 'express';
import {
  createActivityLog,
  getActivityLogs,
  getEntityActivityLogs,
  getMyActivity,
} from '../controllers/activityLogController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);


router.post('/', createActivityLog);
router.get('/', getActivityLogs);
router.get('/my-activity', getMyActivity);
router.get('/entity/:entityType/:entityId', getEntityActivityLogs);

export default router;