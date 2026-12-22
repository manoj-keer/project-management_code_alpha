import { Router } from 'express';
import {
  analyticsQuerySchema,
  calendarQuerySchema,
  createMilestoneSchema,
  createSavedViewSchema,
  globalSearchQuerySchema,
  myTasksQuerySchema,
  projectTaskListQuerySchema,
  updateMilestoneSchema,
  updateSavedViewSchema,
  workloadQuerySchema,
} from '../lib/productivity-validation.ts';
import { uuidParamSchema } from '../lib/validation.ts';
import { requireAuth, requireSameOrigin, type AuthenticatedRequest } from '../middleware/auth.ts';
import {
  createProjectMilestone,
  createSavedView,
  deleteProjectMilestone,
  deleteSavedView,
  getCalendarTasks,
  getMyTasks,
  getProjectTaskList,
  getProjectTimeline,
  getTeamWorkload,
  getWorkspaceAnalytics,
  globalWorkspaceSearch,
  listSavedViews,
  updateProjectMilestone,
  updateSavedView,
} from '../services/productivityService.ts';

export const productivityRouter = Router();
export const projectProductivityRouter = Router();
export const milestonesRouter = Router();

// Mounted at /api
productivityRouter.get('/my-tasks', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = myTasksQuerySchema.parse(req.query);
    const data = await getMyTasks(req.user!.id, parsed);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

productivityRouter.get('/calendar', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = calendarQuerySchema.parse(req.query);
    const data = await getCalendarTasks(req.user!.id, parsed);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

productivityRouter.get('/search', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = globalSearchQuerySchema.parse(req.query);
    const results = await globalWorkspaceSearch(req.user!.id, parsed.workspaceId, parsed.q);
    res.json(results);
  } catch (error) {
    next(error);
  }
});

productivityRouter.get('/analytics', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = analyticsQuerySchema.parse(req.query);
    const data = await getWorkspaceAnalytics(req.user!.id, parsed);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

productivityRouter.get('/workload', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = workloadQuerySchema.parse(req.query);
    const data = await getTeamWorkload(req.user!.id, parsed);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

productivityRouter.get('/saved-views', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const workspaceId = uuidParamSchema.parse(req.query['workspaceId']);
    const views = await listSavedViews(req.user!.id, workspaceId);
    res.json({ views });
  } catch (error) {
    next(error);
  }
});

productivityRouter.post(
  '/saved-views',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = createSavedViewSchema.parse(req.body);
      const view = await createSavedView(req.user!.id, parsed);
      res.status(201).json({ view });
    } catch (error) {
      next(error);
    }
  },
);

productivityRouter.patch(
  '/saved-views/:viewId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const viewId = uuidParamSchema.parse(req.params['viewId']);
      const parsed = updateSavedViewSchema.parse(req.body);
      const view = await updateSavedView(viewId, req.user!.id, parsed);
      res.json({ view });
    } catch (error) {
      next(error);
    }
  },
);

productivityRouter.delete(
  '/saved-views/:viewId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const viewId = uuidParamSchema.parse(req.params['viewId']);
      await deleteSavedView(viewId, req.user!.id);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  },
);

// Mounted at /api/projects
projectProductivityRouter.get(
  '/:projectId/tasks/list',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const parsed = projectTaskListQuerySchema.parse(req.query);
      const data = await getProjectTaskList(projectId, req.user!.id, parsed);
      res.json(data);
    } catch (error) {
      next(error);
    }
  },
);

projectProductivityRouter.get(
  '/:projectId/timeline',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const data = await getProjectTimeline(projectId, req.user!.id);
      res.json(data);
    } catch (error) {
      next(error);
    }
  },
);

projectProductivityRouter.post(
  '/:projectId/milestones',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const projectId = uuidParamSchema.parse(req.params['projectId']);
      const parsed = createMilestoneSchema.parse(req.body);
      const milestone = await createProjectMilestone(projectId, req.user!.id, parsed);
      res.status(201).json({ milestone });
    } catch (error) {
      next(error);
    }
  },
);

// Mounted at /api/milestones
milestonesRouter.patch(
  '/:milestoneId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const milestoneId = uuidParamSchema.parse(req.params['milestoneId']);
      const parsed = updateMilestoneSchema.parse(req.body);
      const milestone = await updateProjectMilestone(milestoneId, req.user!.id, parsed);
      res.json({ milestone });
    } catch (error) {
      next(error);
    }
  },
);

milestonesRouter.delete(
  '/:milestoneId',
  requireSameOrigin,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const milestoneId = uuidParamSchema.parse(req.params['milestoneId']);
      await deleteProjectMilestone(milestoneId, req.user!.id);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  },
);
