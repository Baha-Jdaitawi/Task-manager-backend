import express from 'express';
import {
  createProject,
  getProjects,
  getProject,
  updateProject,
  deleteProject,
  addProjectMember,
  removeProjectMember,
  updateProjectMemberRole,
} from '../controllers/projectController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();


router.use(protect);


router.post('/', createProject);
router.get('/', getProjects);
router.get('/:id', getProject);
router.put('/:id', updateProject);
router.delete('/:id', deleteProject);


router.post('/:id/members', addProjectMember);
router.delete('/:id/members/:userId', removeProjectMember);
router.put('/:id/members/:userId', updateProjectMemberRole);

export default router;