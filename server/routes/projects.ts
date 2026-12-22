import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { MAX_ATTACHMENT_BYTES } from '../lib/attachment-policy.ts';
import { AppError } from '../lib/errors.ts';
import {
  addProjectMemberSchema,
  addTaskAssigneeSchema,
  assignTaskLabelSchema,
  createBoardColumnSchema,
  createLabelSchema,
  createSubtaskSchema,
  createTaskDependencySchema,
  createTaskSchema,
  moveTaskPositionSchema,
  projectCreateSchema,
  projectUpdateSchema,
  reorderColumnsSchema,
  reorderSubtasksSchema,
  updateBoardColumnSchema,
  updateLabelSchema,
  updateSubtaskSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
} from '../lib/project-validation.ts';
import { uuidParamSchema } from '../lib/validation.ts';
import {
  requireAuth,
  requireSameOrigin,
  requireWorkspaceMember,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';
import {
  addProjectMember,
  createBoardColumn,
  createProject,
  createTask,
  deleteBoardColumn,
  deleteProject,
  deleteTask,
  getProjectBoard,
  getProjectDetails,
  listProjectMembers,
  listProjectsForWorkspace,
  listProjectTasks,
  moveTaskPosition,
  removeProjectMember,
  reorderBoardColumns,
  updateBoardColumn,
  updateProject,
  updateTask,
  updateTaskStatus,
} from '../services/projectService.ts';
import {
  addTaskAssignee,
  addTaskDependency,
  assignLabelToTask,
  createProjectLabel,
  createSubtask,
  createTaskAttachment,
  deleteProjectLabel,
  deleteSubtask,
  deleteTaskAttachment,
  getAuthorizedAttachmentDownload,
  getTaskDetails,
  listProjectLabels,
  listTaskAttachments,
  listTaskDependencies,
  removeLabelFromTask,
  removeTaskAssignee,
  removeTaskDependency,
  reorderSubtasks,
  updateProjectLabel,
  updateSubtask,
} from '../services/taskService.ts';

export const workspaceProjectsRouter = Router();
export const projectsRouter = Router();
export const columnsRouter = Router();
export const tasksRouter = Router();
export const subtasksRouter = Router();
export const labelsRouter = Router();
export const attachmentsRouter = Router();

const uploadSingleAttachment = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_ATTACHMENT_BYTES,
    files: 1,
  },
}).single('file');

function handleAttachmentUpload(req: Request, res: Response, next: NextFunction) {
  uploadSingleAttachment(req, res, (err) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      next(new AppError(413, 'Attachments must be 10 MB or smaller.', 'FILE_TOO_LARGE'));
      return;
    }
    next(new AppError(400, 'Could not process the uploaded file.', 'UPLOAD_ERROR'));
  });
}

// Mounted at /api/workspaces
workspaceProjectsRouter.get(
  '/:workspaceId/projects',
  requireAuth,
  requireWorkspaceMember(),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projects = await listProjectsForWorkspace(
        req.workspaceMembership!.workspaceId,
        req.user!.id,
        req.workspaceMembership!.role,
      );
      res.json({ projects });
    } catch (error) {
      next(error);
    }
  },
);

workspaceProjectsRouter.post(
  '/:workspaceId/projects',
  requireSameOrigin,
  requireAuth,
  requireWorkspaceMember(),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = projectCreateSchema.parse(req.body);
      const project = await createProject({
        workspaceId: req.workspaceMembership!.workspaceId,
        actorUserId: req.user!.id,
        workspaceRole: req.workspaceMembership!.role,
        name: parsed.name,
        description: parsed.description,
        ownerId: parsed.ownerId,
        memberIds: parsed.memberIds,
        status: parsed.status,
        color: parsed.color,
        startDate: parsed.startDate,
        dueDate: parsed.dueDate,
      });
      res.status(201).json({ project });
    } catch (error) {
      next(error);
    }
  },
);

// Mounted at /api/projects
projectsRouter.get('/:projectId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const projectId = uuidParamSchema.parse(req.params['projectId']);
    const project = await getProjectDetails(projectId, req.user!.id);
    res.json({ project });
  } catch (error) {
    next(error);
  }
});

projectsRouter.patch(
  '/:projectId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const parsed = projectUpdateSchema.parse(req.body);
      const project = await updateProject({
        projectId,
        actorUserId: req.user!.id,
        ...parsed,
      });
      res.json({ project });
    } catch (error) {
      next(error);
    }
  },
);

projectsRouter.delete(
  '/:projectId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      await deleteProject(projectId, req.user!.id);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  },
);

projectsRouter.get(
  '/:projectId/members',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const members = await listProjectMembers(projectId, req.user!.id);
      res.json({ members });
    } catch (error) {
      next(error);
    }
  },
);

projectsRouter.post(
  '/:projectId/members',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const parsed = addProjectMemberSchema.parse(req.body);
      const member = await addProjectMember(projectId, req.user!.id, parsed.userId);
      res.status(201).json({ member });
    } catch (error) {
      next(error);
    }
  },
);

projectsRouter.delete(
  '/:projectId/members/:memberId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const memberId = uuidParamSchema.parse(req.params['memberId']);
      await removeProjectMember(projectId, req.user!.id, memberId);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  },
);

projectsRouter.get(
  '/:projectId/board',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const board = await getProjectBoard(projectId, req.user!.id);
      res.json(board);
    } catch (error) {
      next(error);
    }
  },
);

projectsRouter.patch(
  '/:projectId/board/columns',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const parsed = reorderColumnsSchema.parse(req.body);
      const columns = await reorderBoardColumns(projectId, req.user!.id, parsed.columnIds);
      res.json({ columns });
    } catch (error) {
      next(error);
    }
  },
);

projectsRouter.post(
  '/:projectId/columns',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const parsed = createBoardColumnSchema.parse(req.body);
      const column = await createBoardColumn(projectId, req.user!.id, parsed);
      res.status(201).json({ column });
    } catch (error) {
      next(error);
    }
  },
);

projectsRouter.get(
  '/:projectId/tasks',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const taskList = await listProjectTasks(projectId, req.user!.id);
      res.json({ tasks: taskList });
    } catch (error) {
      next(error);
    }
  },
);

projectsRouter.post(
  '/:projectId/tasks',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const parsed = createTaskSchema.parse(req.body);
      const task = await createTask(projectId, req.user!.id, parsed);
      res.status(201).json({ task });
    } catch (error) {
      next(error);
    }
  },
);

projectsRouter.get(
  '/:projectId/labels',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const projectLabels = await listProjectLabels(projectId, req.user!.id);
      res.json({ labels: projectLabels });
    } catch (error) {
      next(error);
    }
  },
);

projectsRouter.post(
  '/:projectId/labels',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const parsed = createLabelSchema.parse(req.body);
      const label = await createProjectLabel(projectId, req.user!.id, parsed);
      res.status(201).json({ label });
    } catch (error) {
      next(error);
    }
  },
);

// Mounted at /api/columns
columnsRouter.patch(
  '/:columnId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const columnId = uuidParamSchema.parse(req.params['columnId']);
      const parsed = updateBoardColumnSchema.parse(req.body);
      const column = await updateBoardColumn(columnId, req.user!.id, parsed);
      res.json({ column });
    } catch (error) {
      next(error);
    }
  },
);

columnsRouter.delete(
  '/:columnId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const columnId = uuidParamSchema.parse(req.params['columnId']);
      await deleteBoardColumn(columnId, req.user!.id);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  },
);

// Mounted at /api/tasks
tasksRouter.get('/:taskId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const taskId = uuidParamSchema.parse(req.params['taskId']);
    const task = await getTaskDetails(taskId, req.user!.id);
    res.json({ task });
  } catch (error) {
    next(error);
  }
});

tasksRouter.patch(
  '/:taskId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      const parsed = updateTaskSchema.parse(req.body);
      const task = await updateTask(taskId, req.user!.id, parsed);
      res.json({ task });
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.delete(
  '/:taskId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      await deleteTask(taskId, req.user!.id);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.patch(
  '/:taskId/position',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      const parsed = moveTaskPositionSchema.parse(req.body);
      const task = await moveTaskPosition({
        taskId,
        actorUserId: req.user!.id,
        targetColumnId: parsed.columnId,
        targetPosition: parsed.position,
      });
      res.json({ task });
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.patch(
  '/:taskId/status',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      const parsed = updateTaskStatusSchema.parse(req.body);
      const task = await updateTaskStatus(taskId, req.user!.id, parsed.columnId);
      res.json({ task });
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.post(
  '/:taskId/assignees',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      const parsed = addTaskAssigneeSchema.parse(req.body);
      const task = await addTaskAssignee(taskId, req.user!.id, parsed.userId);
      res.status(201).json({ task });
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.delete(
  '/:taskId/assignees/:userId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      const userId = uuidParamSchema.parse(req.params['userId']);
      const task = await removeTaskAssignee(taskId, req.user!.id, userId);
      res.json({ task });
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.post(
  '/:taskId/subtasks',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      const parsed = createSubtaskSchema.parse(req.body);
      const subtask = await createSubtask(taskId, req.user!.id, parsed.title);
      res.status(201).json({ subtask });
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.patch(
  '/:taskId/subtasks/reorder',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      const parsed = reorderSubtasksSchema.parse(req.body);
      const reordered = await reorderSubtasks(taskId, req.user!.id, parsed.subtaskIds);
      res.json({ subtasks: reordered });
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.post(
  '/:taskId/labels',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      const parsed = assignTaskLabelSchema.parse(req.body);
      const task = await assignLabelToTask(taskId, req.user!.id, parsed.labelId);
      res.status(201).json({ task });
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.delete(
  '/:taskId/labels/:labelId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      const labelId = uuidParamSchema.parse(req.params['labelId']);
      const task = await removeLabelFromTask(taskId, req.user!.id, labelId);
      res.json({ task });
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.get(
  '/:taskId/attachments',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      const data = await listTaskAttachments(taskId, req.user!.id);
      res.json(data);
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.post(
  '/:taskId/attachments',
  requireSameOrigin,
  requireAuth,
  handleAttachmentUpload,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      if (!req.file) {
        throw new AppError(400, 'Please choose a file to attach.', 'MISSING_FILE');
      }
      const attachment = await createTaskAttachment(taskId, req.user!.id, {
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        buffer: req.file.buffer,
      });
      res.status(201).json({ attachment });
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.get(
  '/:taskId/dependencies',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      const dependencies = await listTaskDependencies(taskId, req.user!.id);
      res.json(dependencies);
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.post(
  '/:taskId/dependencies',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      const parsed = createTaskDependencySchema.parse(req.body);
      const dependencies = await addTaskDependency(taskId, req.user!.id, parsed);
      res.status(201).json(dependencies);
    } catch (error) {
      next(error);
    }
  },
);

tasksRouter.delete(
  '/:taskId/dependencies/:dependencyId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const taskId = uuidParamSchema.parse(req.params['taskId']);
      const dependencyId = uuidParamSchema.parse(req.params['dependencyId']);
      await removeTaskDependency(taskId, req.user!.id, dependencyId);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  },
);

// Mounted at /api/subtasks
subtasksRouter.patch(
  '/:subtaskId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const subtaskId = uuidParamSchema.parse(req.params['subtaskId']);
      const parsed = updateSubtaskSchema.parse(req.body);
      const subtask = await updateSubtask(subtaskId, req.user!.id, parsed);
      res.json({ subtask });
    } catch (error) {
      next(error);
    }
  },
);

subtasksRouter.delete(
  '/:subtaskId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const subtaskId = uuidParamSchema.parse(req.params['subtaskId']);
      await deleteSubtask(subtaskId, req.user!.id);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  },
);

// Mounted at /api/labels
labelsRouter.patch(
  '/:labelId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const labelId = uuidParamSchema.parse(req.params['labelId']);
      const parsed = updateLabelSchema.parse(req.body);
      const label = await updateProjectLabel(labelId, req.user!.id, parsed);
      res.json({ label });
    } catch (error) {
      next(error);
    }
  },
);

labelsRouter.delete(
  '/:labelId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const labelId = uuidParamSchema.parse(req.params['labelId']);
      await deleteProjectLabel(labelId, req.user!.id);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  },
);

// Mounted at /api/attachments
attachmentsRouter.get(
  '/:attachmentId/download',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const attachmentId = uuidParamSchema.parse(req.params['attachmentId']);
      const result = await getAuthorizedAttachmentDownload(attachmentId, req.user!.id);
      res.redirect(result.deliveryUrl);
    } catch (error) {
      next(error);
    }
  },
);

attachmentsRouter.delete(
  '/:attachmentId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const attachmentId = uuidParamSchema.parse(req.params['attachmentId']);
      await deleteTaskAttachment(attachmentId, req.user!.id);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  },
);

