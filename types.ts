export type Status = 'To Do' | 'In Progress' | 'Review' | 'Blocker' | 'Hold' | "Won't Complete" | 'Done';
export type Priority = 'Critical' | 'High' | 'Medium' | 'Low';
export type SortOption = 'Default' | 'Priority' | 'Due Date' | 'Created Date';

export interface Subtask {
  id: string;
  title: string;
  isCompleted: boolean;
}

export interface Blocker {
  id: string;
  reason: string;
  createdDate: string;
  resolved: boolean;
  resolvedDate?: string;
}

export interface Task {
  id:string;
  title: string;
  description?: string;
  status: Status;
  priority: Priority;
  dueDate: string;
  tags?: string[];
  assignedTo?: string;
  timeEstimate?: number; // in hours
  createdDate: string;
  lastModified: string;
  subtasks?: Subtask[];
  // New fields for time awareness and gamification
  statusChangeDate: string;
  actualTimeSpent?: number; // in seconds
  completionDate?: string;
  xpAwarded?: boolean;
  scheduledStartDateTime?: string; // ISO String for calendar view
  // New fields for task dependencies
  dependencies?: string[]; // Array of task IDs this task depends on
  isBlockedByDependencies?: boolean; // True if any dependency is not 'Done'
  // Enhanced blocker tracking
  blockers?: Blocker[];
}

export interface ColumnLayout {
  id: Status;
  x: number;
  y: number;
  zIndex: number;
}

export interface GamificationData {
  xp: number;
  level: number;
  streak: {
    current: number;
    longest: number;
    lastCompletionDate: string | null;
  };
}

export interface Settings {
    dailyBudget: number;
    timezone: string;
    pomodoroFocus: number;
    pomodoroShortBreak: number;
    pomodoroLongBreak: number;
    showPomodoroTimer: boolean;
    googleSheetId?: string;
}


// --- GOOGLE API & IDENTITY SERVICES TYPES ---
// These are minimal type definitions for the libraries loaded via CDN
declare global {
  const gapi: any;
  const google: any;

  interface Window {
      // gapiLoadPromise, gisLoadPromise, etc. removed as script loading is now handled dynamically.
  }
}