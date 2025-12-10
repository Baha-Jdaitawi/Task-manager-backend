import express from 'express';
import {
  uploadAttachment,
  getAttachments,
  getAttachment,
  deleteAttachment,
} from '../controllers/attachmentController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();


router.use(protect);


router.post('/', uploadAttachment);
router.get('/', getAttachments);
router.get('/:id', getAttachment);
router.delete('/:id', deleteAttachment);

export default router;