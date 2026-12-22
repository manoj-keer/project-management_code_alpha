import { z } from 'zod';
import { PROJECT_COLORS, PROJECT_STATUSES } from './project-policy.ts';
import { LABEL_COLORS, TASK_PRIORITIES, isValidTaskDateRange, toCalendarDateKey } from './task-policy.ts';

const optionalDateString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine(
    (val) => {
      if (val === null) return true;
      const parsed = Date.parse(val);
      return Number.isFinite(parsed);
    },
    { message: 'Enter a valid date.' },
  );

export const projectCreateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Project name must be at least 2 characters.')
      .max(100, 'Project name must be 100 characters or fewer.'),
    description: z
      .string()
      .trim()
      .max(1000, 'Description must be 1,000 characters or fewer.')
      .optional()
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null)),
    ownerId: z.string().uuid('Select a valid project owner.').optional(),
    memberIds: z.array(z.string().uuid('Invalid member identifier.')).optional().default([]),
    status: z.enum(PROJECT_STATUSES).optional().default('active'),
    color: z.enum(PROJECT_COLORS).optional().default('indigo'),
    startDate: optionalDateString,
    dueDate: optionalDateString,
  })
  .refine(
    (data) => {
      if (!data.startDate || !data.dueDate) return true;
      return Date.parse(data.dueDate) >= Date.parse(data.startDate);
    },
    {
      path: ['dueDate'],
      message: 'Due date cannot be earlier than start date.',
    },
  );

export const projectUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Project name must be at least 2 characters.')
      .max(100, 'Project name must be 100 characters or fewer.')
      .optional(),
    description: z
      .string()
      .trim()
      .max(1000, 'Description must be 1,000 characters or fewer.')
      .optional()
      .nullable()
      .transform((val) => (val === undefined ? undefined : val && val.length > 0 ? val : null)),
    ownerId: z.string().uuid('Select a valid project owner.').optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
    color: z.enum(PROJECT_COLORS).optional(),
    startDate: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((val) => (val === undefined ? undefined : val && val.length > 0 ? val : null))
      .refine(
        (val) => val === undefined || val === null || Number.isFinite(Date.parse(val)),
        { message: 'Enter a valid start date.' },
      ),
    dueDate: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((val) => (val === undefined ? undefined : val && val.length > 0 ? val : null))
      .refine(
        (val) => val === undefined || val === null || Number.isFinite(Date.parse(val)),
        { message: 'Enter a valid due date.' },
      ),
  });

export const addProjectMemberSchema = z.object({
  userId: z.string().uuid('Select a valid team member.'),
});

export const createBoardColumnSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Column name is required.')
    .max(50, 'Column name must be 50 characters or fewer.'),
  isDoneColumn: z.boolean().optional().default(false),
});

export const updateBoardColumnSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Column name is required.')
    .max(50, 'Column name must be 50 characters or fewer.')
    .optional(),
  isDoneColumn: z.boolean().optional(),
});

export const reorderColumnsSchema = z.object({
  columnIds: z.array(z.string().uuid('Invalid column identifier.')).min(1),
});

const optionalTaskDateSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val;
  })
  .refine(
    (val) => {
      if (val === undefined || val === null) return true;
      return toCalendarDateKey(val) !== null;
    },
    { message: 'Enter a valid calendar date.' },
  );

export const createTaskSchema = z
  .object({
    columnId: z.string().uuid('Select a valid board column.'),
    title: z
      .string()
      .trim()
      .min(1, 'Task title is required.')
      .max(200, 'Task title must be 200 characters or fewer.'),
    description: z
      .string()
      .trim()
      .max(5000, 'Description must be 5,000 characters or fewer.')
      .optional()
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null)),
    priority: z.enum(TASK_PRIORITIES).optional().default('medium'),
    assigneeId: z.string().uuid('Invalid assignee identifier.').optional().nullable(),
    assigneeIds: z.array(z.string().uuid('Invalid assignee identifier.')).max(25).optional(),
    labelIds: z.array(z.string().uuid('Invalid label identifier.')).max(25).optional(),
    startDate: optionalTaskDateSchema,
    dueDate: optionalTaskDateSchema,
  })
  .refine(
    (data) => isValidTaskDateRange(data.startDate ?? null, data.dueDate ?? null),
    {
      path: ['dueDate'],
      message: 'Due date cannot be earlier than start date.',
    },
  );

export const updateTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Task title is required.')
    .max(200, 'Task title must be 200 characters or fewer.')
    .optional(),
  description: z
    .string()
    .trim()
    .max(5000, 'Description must be 5,000 characters or fewer.')
    .optional()
    .nullable()
    .transform((val) => (val === undefined ? undefined : val && val.length > 0 ? val : null)),
  priority: z.enum(TASK_PRIORITIES).optional(),
  assigneeId: z.string().uuid('Invalid assignee identifier.').optional().nullable(),
  assigneeIds: z.array(z.string().uuid('Invalid assignee identifier.')).max(25).optional(),
  labelIds: z.array(z.string().uuid('Invalid label identifier.')).max(25).optional(),
  startDate: optionalTaskDateSchema,
  dueDate: optionalTaskDateSchema,
});

export const moveTaskPositionSchema = z.object({
  columnId: z.string().uuid('Select a valid target column.'),
  position: z.number().int('Position must be an integer.').min(0),
});

export const updateTaskStatusSchema = z.object({
  columnId: z.string().uuid('Select a valid target column.'),
});

export const addTaskAssigneeSchema = z.object({
  userId: z.string().uuid('Select a valid project member.'),
});

export const createSubtaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Subtask title is required.')
    .max(200, 'Subtask title must be 200 characters or fewer.'),
});

export const updateSubtaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Subtask title is required.')
      .max(200, 'Subtask title must be 200 characters or fewer.')
      .optional(),
    isCompleted: z.boolean().optional(),
  })
  .refine((data) => data.title !== undefined || data.isCompleted !== undefined, {
    message: 'Provide at least one subtask field to update.',
  });

export const reorderSubtasksSchema = z.object({
  subtaskIds: z.array(z.string().uuid('Invalid subtask identifier.')).min(1),
});

export const createLabelSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Label name is required.')
    .max(40, 'Label name must be 40 characters or fewer.'),
  color: z.enum(LABEL_COLORS).optional().default('indigo'),
});

export const updateLabelSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Label name is required.')
      .max(40, 'Label name must be 40 characters or fewer.')
      .optional(),
    color: z.enum(LABEL_COLORS).optional(),
  })
  .refine((data) => data.name !== undefined || data.color !== undefined, {
    message: 'Provide a label name or color to update.',
  });

export const assignTaskLabelSchema = z.object({
  labelId: z.string().uuid('Select a valid label.'),
});

export const createTaskDependencySchema = z.object({
  targetTaskId: z.string().uuid('Select a valid task.'),
  direction: z.enum(['blocked_by', 'blocks']).default('blocked_by'),
});

