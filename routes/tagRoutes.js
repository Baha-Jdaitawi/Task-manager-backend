import express from 'express';
import {
  createTag,
  getTags,
  getTag,
  updateTag,
  deleteTag,
  addTagToTask,
  removeTagFromTask,
} from '../controllers/tagController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();


router.use(protect);


router.post('/', createTag);
router.get('/', getTags);
router.get('/:id', getTag);
router.put('/:id', updateTag);
router.delete('/:id', deleteTag);


router.post('/task/:taskId', addTagToTask);
router.delete('/task/:taskId/:tagId', removeTagFromTask);

export default router;