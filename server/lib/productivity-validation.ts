import { z } from 'zod';
import { toCalendarDateKey } from './task-policy.ts';

const emptyToUndefined = (val: unknown) => {
  if (val === null || val === undefined) return undefined;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed === '' ? undefined : trimmed;
  }
  return val;
};

const allOrEmptyToUndefined = (val: unknown) => {
  const cleaned = emptyToUndefined(val);
  return cleaned === 'all' ? undefined : cleaned;
};

const dateKeySchema = z
  .string()
  .trim()
  .refine((val) => toCalendarDateKey(val) !== null, {
    message: 'Enter a valid date in YYYY-MM-DD format.',
  });

const optionalDateKeySchema = z
  .preprocess(emptyToUndefined, dateKeySchema.optional())
  .transform((val) => (val ? toCalendarDateKey(val)! : undefined))
  .optional();

const optionalUuidSchema = z
  .preprocess(emptyToUndefined, z.string().uuid().optional())
  .optional();

const optionalAllStringSchema = (max = 80) =>
  z.preprocess(allOrEmptyToUndefined, z.string().trim().max(max).optional()).optional();

const optionalPrioritySchema = z
  .preprocess(allOrEmptyToUndefined, z.enum(['low', 'medium', 'high', 'urgent']).optional())
  .optional();

const optionalSearchSchema = z
  .preprocess(emptyToUndefined, z.string().trim().max(120).optional())
  .optional();

export const myTasksQuerySchema = z.object({
  workspaceId: optionalUuidSchema,
  view: z
    .enum(['assigned', 'created', 'due_today', 'upcoming', 'overdue', 'completed'])
    .default('assigned'),
  projectId: optionalUuidSchema,
  status: optionalAllStringSchema(80),
  priority: optionalPrioritySchema,
  labelName: optionalAllStringSchema(60),
  dueFrom: optionalDateKeySchema,
  dueTo: optionalDateKeySchema,
  search: optionalSearchSchema,
  sortBy: z.enum(['due_date', 'priority', 'created_at', 'updated_at', 'title']).default('due_date'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  today: optionalDateKeySchema,
});

export const calendarQuerySchema = z.object({
  workspaceId: z.string().uuid(),
  startDate: dateKeySchema,
  endDate: dateKeySchema,
  projectId: optionalUuidSchema,
  status: optionalAllStringSchema(80),
  priority: optionalPrioritySchema,
  assigneeId: optionalUuidSchema,
  today: optionalDateKeySchema,
});

export const projectTaskListQuerySchema = z.object({
  search: optionalSearchSchema,
  columnId: optionalUuidSchema,
  priority: optionalPrioritySchema,
  assigneeId: optionalUuidSchema,
  labelId: optionalUuidSchema,
  dueState: z.enum(['all', 'overdue', 'upcoming', 'no_due_date']).default('all'),
  sortBy: z
    .enum(['position', 'task_number', 'title', 'status', 'priority', 'due_date', 'updated_at'])
    .default('position'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  today: optionalDateKeySchema,
});

export const globalSearchQuerySchema = z.object({
  workspaceId: z.string().uuid(),
  q: z.string().trim().min(1, 'Enter a search term.').max(100),
});

export const analyticsQuerySchema = z.object({
  workspaceId: z.string().uuid(),
  range: z.enum(['7d', '30d', '90d', 'custom']).default('30d'),
  startDate: optionalDateKeySchema,
  endDate: optionalDateKeySchema,
  today: optionalDateKeySchema,
});

export const workloadQuerySchema = z.object({
  workspaceId: z.string().uuid(),
  projectId: optionalUuidSchema,
  range: z.enum(['all', '7d', '30d', '90d', 'custom']).default('all'),
  startDate: optionalDateKeySchema,
  endDate: optionalDateKeySchema,
  today: optionalDateKeySchema,
});

export const savedViewConfigSchema = z.object({
  view: z.enum(['assigned', 'created', 'due_today', 'upcoming', 'overdue', 'completed']),
  workspaceScope: z.enum(['all', 'active']).default('all').optional(),
  projectId: z.string().uuid().optional().nullable(),
  status: z.string().trim().max(80).optional().nullable(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().nullable(),
  labelName: z.string().trim().max(60).optional().nullable(),
  dueFrom: optionalDateKeySchema.nullable().optional(),
  dueTo: optionalDateKeySchema.nullable().optional(),
  search: z.string().trim().max(120).optional().nullable(),
  sortBy: z.enum(['due_date', 'priority', 'created_at', 'updated_at', 'title']).default('due_date'),
  sortDir: z.enum(['asc', 'desc']).default('asc'),
});

export const createSavedViewSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().trim().min(1, 'View name is required.').max(60, 'View name must be 60 characters or fewer.'),
  config: savedViewConfigSchema,
});

export const updateSavedViewSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'View name is required.')
    .max(60, 'View name must be 60 characters or fewer.')
    .optional(),
  config: savedViewConfigSchema.optional(),
});

export const createMilestoneSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Milestone title is required.')
    .max(160, 'Milestone title must be 160 characters or fewer.'),
  description: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (typeof v === 'string' && v.trim() ? v.trim() : null)),
  targetDate: dateKeySchema,
});

export const updateMilestoneSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Milestone title is required.')
    .max(160, 'Milestone title must be 160 characters or fewer.')
    .optional(),
  description: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : typeof v === 'string' && v.trim() ? v.trim() : null)),
  targetDate: dateKeySchema.optional(),
  isCompleted: z.boolean().optional(),
});
